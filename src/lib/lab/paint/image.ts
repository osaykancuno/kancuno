// K PAINT: the image of a paint, as a K1N0's image shows it. KLabPaintArt.imageFor gives the rows of a
// small PNG on-chain; this file makes the very same rows (contracts/test/paintart.test.cjs checks the two
// against each other) and compresses them into the PNG's IDAT chunk, which KLabPaint keeps with the paint,
// so the metadata never has to redraw it. The contract adds the K1N0's colours and wraps it into the PNG.
import { IMAGE_FACES, IMAGE_H, IMAGE_W } from './image-faces'

const FACES = Uint8Array.from(IMAGE_FACES.match(/../g) ?? [], h => parseInt(h, 16))
const ROW = IMAGE_W + 1 // a filter byte (0: none), then a palette index per pixel

/** The PNG's IDAT chunk of a paint's runs (KLabPaint's format, at IMAGE_D px): what KLabPaint keeps */
export async function paintImage(runs: Uint8Array): Promise<Uint8Array> {
  const data = await deflate(paintRows(runs))
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length)
  chunk.set([73, 68, 65, 84], 4) // IDAT
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))
  return chunk
}

/** zlib (RFC 1950), the PNG's compression, as the browser does it */
async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

let table: Uint32Array | null = null
function crc32(b: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      table[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** The PNG's rows, as KLabPaintArt.imageFor gives them: the runs, face after face; on a face the image
 *  shows, source pixel t lands at (x + t % w, y + t / w), each row after its filter byte */
export function paintRows(runs: Uint8Array): Uint8Array {
  const r = new Uint8Array(ROW * IMAGE_H) // top row first
  let j = 0, len = 0, slot = 0
  // a long run's v: 1-3 bytes of 7 bits, lowest first, the top bit set when another follows
  const varint = () => {
    let v = 0
    for (let k = 0; k < 3 && j < runs.length; k++) {
      const c = runs[j++]
      v |= (c & 127) << (7 * k)
      if (!(c & 128)) break
    }
    return v
  }
  for (let f = 0; f < 30; f++) {
    const o = f * 7
    const shown = FACES[o] === 1
    const x = (FACES[o + 1] << 8) | FACES[o + 2], y = (FACES[o + 3] << 8) | FACES[o + 4]
    const w = FACES[o + 5], n = w * FACES[o + 6]
    for (let src = 0; src < n; ) {
      if (len === 0) {
        if (j >= runs.length) return r
        const b = runs[j++]
        len = (b & 31) + 1
        if (len === 32) len = 32 + varint()
        slot = b >> 5 > 3 ? 0 : b >> 5 // slots 4-7: colours of a later renderer (merged K1N0), ink here
      }
      const take = Math.min(len, n - src)
      if (slot && shown) for (let t = src; t < src + take; t++) r[(y + Math.floor(t / w)) * ROW + 1 + x + (t % w)] = slot
      src += take
      len -= take
    }
  }
  return r
}
