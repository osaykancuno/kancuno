// K PAINT: the image of a paint, exactly as KLabPaintArt.imageFor makes it on-chain (keep the two the
// same: contracts/test/paintart.test.cjs checks this file against the contract). A K1N0's image shows 18
// faces of its black base, laid out in one small BMP; its pixels, run-length encoded (BI_RLE8), are kept
// on-chain with the paint, so the metadata never has to redraw them.
import { IMAGE_FACES, IMAGE_H, IMAGE_W } from './image-faces'

const FACES = Uint8Array.from(IMAGE_FACES.match(/../g) ?? [], h => parseInt(h, 16))

/** The image of a paint's runs (KLabPaint's format, at IMAGE_D px): the BMP's pixels in RLE8 */
export function paintImage(runs: Uint8Array): Uint8Array {
  return encode(raster(runs))
}

/** The runs, face after face; on a face the image shows, source pixel t lands at (x + t % w, y + t / w) */
function raster(runs: Uint8Array): Uint8Array {
  const r = new Uint8Array(IMAGE_W * IMAGE_H) // top row first, one palette index per pixel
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
        slot = b >> 5 > 4 ? 0 : b >> 5
      }
      const take = Math.min(len, n - src)
      if (slot && shown) for (let t = src; t < src + take; t++) r[(y + Math.floor(t / w)) * IMAGE_W + x + (t % w)] = slot
      src += take
      len -= take
    }
  }
  return r
}

/** RLE8, rows bottom-up: runs of 3+ pixels as a count and an index, stretches of shorter runs in
 *  absolute mode (0, n, the n indexes, padded to even), 0 0 at each row's end, 0 1 at the end */
function encode(r: Uint8Array): Uint8Array {
  const out: number[] = []
  const runEnd = (i: number, lim: number) => {
    let k = i + 1
    while (k < lim && r[k] === r[i]) k++
    return k
  }
  for (let y = IMAGE_H - 1; y >= 0; y--) {
    let i = y * IMAGE_W
    const e = i + IMAGE_W
    while (i < e) {
      const lim = Math.min(i + 255, e)
      let k = runEnd(i, lim)
      if (k - i >= 3) {
        out.push(k - i, r[i])
        i = k
        continue
      }
      const s = i
      i = k
      while (i < lim) {
        k = runEnd(i, lim)
        if (k - i >= 3) break
        i = k
      }
      const n = i - s
      if (n < 3) {
        for (let p = s; p < i; p = k) {
          k = runEnd(p, i)
          out.push(k - p, r[p])
        }
      } else {
        out.push(0, n)
        for (let p = s; p < i; p++) out.push(r[p])
        if (n & 1) out.push(0)
      }
    }
    out.push(0, 0)
  }
  out.push(0, 1)
  return Uint8Array.from(out)
}
