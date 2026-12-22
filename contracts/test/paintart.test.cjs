// KLabPaintArt (update 6): K PAINT in the K1N0 image, a small PNG. The rows of a paint (imageFor) must be
// exactly the paint laid out on the 18 faces the image shows; the site's painting tool (src/lib/lab/paint/
// image.ts) must make the same rows and compress them into the IDAT chunk KLabPaint keeps; and the PNG the
// contract wraps around it must be whole and valid (signature, header, palette and their CRCs, the rows).
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { expect } = require('chai')
const { ethers } = require('hardhat')

const SOL = fs.readFileSync(path.join(__dirname, '..', 'src', 'KLabPaintArt.sol'), 'utf8')
const num = name => Number(SOL.match(new RegExp(`constant ${name} = (\\d+);`))[1])
const TW = num('TW'), TH = num('TH'), D = num('D')
const RECTS = Buffer.from(SOL.match(/bytes private constant RECTS = hex"([0-9a-f]+)"/)[1], 'hex')
const PAL = Buffer.from(SOL.match(/bytes private constant PAL = hex"([0-9a-f]+)"/)[1], 'hex')
// the site's encoder, as the site runs it (TypeScript, transpiled here)
const ts = require('typescript')
const load = (file, mods = {}) => {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const m = { exports: {} }
  new Function('require', 'module', 'exports', js)(n => mods[n], m, m.exports)
  return m.exports
}
const SITE = path.join(__dirname, '..', '..', 'src', 'lib', 'lab', 'paint')
const { paintImage, paintRows } = load(path.join(SITE, 'image.ts'), { './image-faces': load(path.join(SITE, 'image-faces.ts')) })
const face = f => {
  const o = f * 7
  return { shown: RECTS[o] === 1, x: RECTS.readUInt16BE(o + 1), y: RECTS.readUInt16BE(o + 3), w: RECTS[o + 5], h: RECTS[o + 6] }
}

// the format of KLabPaint: slot << 5 | n (n + 1 px), n = 31 then v in 1-3 bytes of 7 bits, lowest first (32 + v px)
const run = (slot, n) => {
  const out = []
  while (n > 0) {
    const k = Math.min(32 + (1 << 21) - 1, n)
    if (k <= 31) out.push(slot << 5 | (k - 1))
    else {
      out.push(slot << 5 | 31)
      let v = k - 32
      for (let i = 0; i < 2 && v >= 128; i++, v >>>= 7) out.push((v & 127) | 128)
      out.push(v)
    }
    n -= k
  }
  return out
}
const enc = runs => Buffer.from(runs.flatMap(([s, n]) => run(s, n)))

// what the raster must be: each run, face after face; pixel t of a shown face at (x + t % w, y + t / w)
const reference = bytes => {
  const r = new Uint8Array((TW + 1) * TH) // each row after its filter byte (0)
  let j = 0, len = 0, slot = 0
  for (let f = 0; f < 30; f++) {
    const { shown, x, y, w, h } = face(f)
    for (let src = 0; src < w * h; ) {
      if (len === 0) {
        if (j >= bytes.length) return r
        const b = bytes[j++]
        len = (b & 31) + 1
        if (len === 32) {
          let v = 0
          for (let k = 0; k < 3 && j < bytes.length; k++) { const c = bytes[j++]; v |= (c & 127) << (7 * k); if (!(c & 128)) break }
          len = 32 + v
        }
        slot = b >> 5 > 3 ? 0 : b >> 5
      }
      const take = Math.min(len, w * h - src)
      if (shown && slot) for (let t = src; t < src + take; t++) r[(y + Math.floor(t / w)) * (TW + 1) + 1 + x + (t % w)] = slot
      src += take
      len -= take
    }
  }
  return r
}

// a PNG reader, strict: the signature, then IHDR, PLTE, IDAT, IEND, each chunk's CRC right
const readPng = png => {
  expect(png.subarray(0, 8).toString('hex')).to.equal('89504e470d0a1a0a')
  const chunks = []
  for (let i = 8; i < png.length; ) {
    const n = png.readUInt32BE(i), type = png.toString('latin1', i + 4, i + 8), body = png.subarray(i + 8, i + 8 + n)
    expect(png.readUInt32BE(i + 8 + n), type + ' CRC').to.equal(zlib.crc32(png.subarray(i + 4, i + 8 + n)))
    chunks.push({ type, body, raw: png.subarray(i, i + 12 + n) })
    i += 12 + n
  }
  expect(chunks.map(c => c.type)).to.deep.equal(['IHDR', 'PLTE', 'IDAT', 'IEND'])
  const h = chunks[0].body
  expect([h.readUInt32BE(0), h.readUInt32BE(4), h[8], h[9], h[10], h[11], h[12]]).to.deep.equal([TW, TH, 8, 3, 0, 0, 0])
  return { palette: chunks[1].body, idat: chunks[2].raw, rows: zlib.inflateSync(chunks[2].body) }
}

describe('KLabPaintArt · the paint in the image (PNG)', function () {
  this.timeout(180000)
  let pa
  const pngOf = async (image, colours = '0x05060708') => {
    const out = Buffer.from((await pa.defs(image, colours)).slice(2), 'hex').toString('latin1')
    const b64 = out.match(/href="data:image\/png;base64,([^"]+)"/)[1]
    return Buffer.from(b64, 'base64')
  }
  const check = async (label, bytes) => {
    const rows = await pa.imageFor(bytes), want = reference(bytes)
    expect(rows, `${label}: the contract's rows`).to.equal('0x' + Buffer.from(want).toString('hex'))
    expect('0x' + Buffer.from(paintRows(Uint8Array.from(bytes))).toString('hex'), `${label}: the site's rows`).to.equal(rows)
    const idat = Buffer.from(await paintImage(Uint8Array.from(bytes)))
    const png = readPng(await pngOf('0x' + idat.toString('hex')))
    expect(png.idat.equals(idat), `${label}: the kept IDAT inside the PNG`).to.equal(true)
    expect('0x' + png.rows.toString('hex'), `${label}: the PNG's rows`).to.equal(rows)
    return idat.length
  }
  const rnd = i => Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1)

  before(async () => {
    pa = await (await ethers.getContractFactory('KLabPaintArt')).deploy()
  })

  it('lays every kind of paint exactly on its faces', async () => {
    const all = []
    for (let f = 0; f < 30; f++) all.push(face(f).w * face(f).h)
    const total = all.reduce((a, b) => a + b, 0)
    for (let f = 0; f < 30; f++) expect((await pa.faceSize(f, D)).map(Number)).to.deep.equal([face(f).w, face(f).h]) // one size table
    await check('nothing', Buffer.alloc(0))
    await check('one pixel', enc([[1, 1]]))
    await check('one slot everywhere', enc([[2, total]]))
    await check('every slot in long runs', enc(Array.from({ length: 200 }, (_, i) => [i % 5, 1 + Math.floor(rnd(i) * 400)])))
    await check('noise', Buffer.from(Array.from({ length: 16000 }, (_, i) => Math.floor(rnd(i) * 5) << 5)))
    await check('alternating', Buffer.from(Array.from({ length: 16000 }, (_, i) => (1 + (i & 1)) << 5)))
    await check('runs of two and three', enc(Array.from({ length: 6000 }, (_, i) => [1 + (i % 4), 2 + (i % 2)])))
    await check('runs of 30 to 300 px', enc(Array.from({ length: 1500 }, (_, i) => [i % 5, 30 + (i * 37) % 270])))
    await check('long runs: one, two and three bytes of length', enc([[1, 100], [2, 159], [3, 160], [4, 5000], [1, 16415], [2, 16416], [3, 12000]]))
    await check('whole faces of one slot', enc(all.map((n, f) => [1 + (f % 4), n])))
    await check('rows of every width', enc(Array.from({ length: 3000 }, (_, i) => [(i * 3) % 5, 1 + (i % 9)])))
  })

  it('ignores what is not paint: bytes past the 30 faces, slots past 3, a cut long run', async () => {
    await check('past the faces', enc([[3, 50000], [1, 500]]))
    await check('slots 4-7 are ink', Buffer.from(Array.from({ length: 3000 }, (_, i) => ((i % 8) << 5) | (i % 31))))
    await check('a long run cut short', Buffer.from([0x3f]))
  })

  it('gives the four slots the K1N0 ink and block colours, never its background', async () => {
    const idat = Buffer.from(await paintImage(Uint8Array.from(enc([[1, 10]]))))
    const { palette } = readPng(await pngOf('0x' + idat.toString('hex'), '0x0b02090f'))
    const pal = i => PAL.subarray(i * 3, i * 3 + 3).toString('hex')
    expect(palette.length).to.equal(12)
    expect([0, 1, 2, 3].map(i => palette.subarray(i * 3, i * 3 + 3).toString('hex'))).to.deep.equal([pal(1), pal(2), pal(9), pal(15)])
  })

  it('stays light: the image of the heaviest paints', async () => {
    const sizes = []
    for (const [label, bytes] of [['a real paint', Buffer.from(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/paint-sample.json'), 'utf8')).paint.slice(4), 'hex')],
      ['noise', Buffer.from(Array.from({ length: 16000 }, (_, i) => Math.floor(rnd(i) * 5) << 5))],
      ['alternating', Buffer.from(Array.from({ length: 16000 }, (_, i) => (1 + (i & 1)) << 5))]]) sizes.push(label + ' ' + (await check(label, bytes)) + ' bytes')
    console.log('      ' + sizes.join(' · '))
  })
})
