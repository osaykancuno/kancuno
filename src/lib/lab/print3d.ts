// K Editor, 3D print: the figure as solids a printer can build, in millimetres. Same blocks, places and rounded edges as
// the clay K1N0 (layout3d.ts); only underneath they all go down flat to the bed, so nothing hangs and no support is
// needed. The blocks run into each other, as they do on screen: one piece. No three.js, no browser: numbers in, file out.
import { BAR_ANGLE, BAR_SIZE, BAR_Y, CUBE_SIZE, FLAT_CENTER, HEAD3D, LEVEL } from './layout3d'
import type { KDesign } from './design'

export interface Solid { name: string; colour: string; points: number[]; faces: number[] } // mm, z up; triangles seen from outside
const ROUND = 6 // steps of a quarter turn

/** a block with its upright edges and its top rounded, standing on z = 0: rings from the bed up, then a lid on each end */
function block(w: number, d: number, h: number, r: number, turn: number, x: number, y: number): { points: number[]; faces: number[] } {
  const points: number[] = [], faces: number[] = [], n = 4 * (ROUND + 1)
  const c = Math.cos(turn), s = Math.sin(turn)
  const ring = (z: number, out: number) => {
    for (let q = 0; q < 4; q++) {
      const cx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r), cy = (q < 2 ? 1 : -1) * (d / 2 - r)
      for (let i = 0; i <= ROUND; i++) {
        const a = ((q + i / ROUND) * Math.PI) / 2, px = cx + Math.cos(a) * out, py = cy + Math.sin(a) * out
        points.push(x + px * c - py * s, y + px * s + py * c, z)
      }
    }
  }
  ring(0, r)
  for (let i = 0; i < ROUND; i++) { const a = ((i / ROUND) * Math.PI) / 2; ring(h - r + r * Math.sin(a), r * Math.cos(a)) }
  const rings = ROUND + 1
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n)
    faces.push(a, b, b + n, a, b + n, a + n)
  }
  const lid = (from: number, z: number, up: boolean) => { // around its middle
    const mid = points.length / 3
    points.push(x, y, z)
    for (let i = 0; i < n; i++) { const a = from + i, b = from + ((i + 1) % n); if (up) faces.push(mid, a, b); else faces.push(mid, b, a) }
  }
  lid(0, 0, false)
  // the last step of the rounding meets the flat top on the four corners of the inner square
  const corner = points.length / 3
  for (let q = 0; q < 4; q++) {
    const px = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r), py = (q < 2 ? 1 : -1) * (d / 2 - r)
    points.push(x + px * c - py * s, y + px * s + py * c, h)
  }
  const top = (rings - 1) * n
  for (let q = 0; q < 4; q++) {
    const at = top + q * (ROUND + 1), next = top + ((q + 1) % 4) * (ROUND + 1)
    for (let i = 0; i < ROUND; i++) faces.push(at + i, at + i + 1, corner + q)
    faces.push(at + ROUND, next, corner + ((q + 1) % 4), at + ROUND, corner + ((q + 1) % 4), corner + q)
  }
  faces.push(corner, corner + 1, corner + 2, corner, corner + 2, corner + 3)
  return { points, faces }
}

const NAMES = ['Back left', 'Back right', 'Middle left', 'Centre', 'Middle right', 'Front left', 'Front right']
/** The nine solids of a design, `long` millimetres from the feet of the X to the top of the head */
export function solidsOf(d: KDesign, long: number): Solid[] {
  const out: Solid[] = []
  if (d.body.visible) [BAR_ANGLE, -BAR_ANGLE].forEach((a, i) => out.push({
    name: `X ${i + 1}`, colour: d.body.fill.a, ...block(BAR_SIZE[0], BAR_SIZE[2], BAR_Y + BAR_SIZE[1] / 2, 0.1, a, 0, -FLAT_CENTER),
  }))
  if (d.head.visible) HEAD3D.forEach((h, i) => out.push({
    name: NAMES[i], colour: d.head.useFill ? d.head.fill.a : d.head.cubes[i],
    ...block(CUBE_SIZE[0], CUBE_SIZE[2], LEVEL[h.level] + CUBE_SIZE[1] / 2, 0.085, 0, h.x, h.y - FLAT_CENTER),
  }))
  // measured as it is, rounded corners included, then brought to its size
  let low = Infinity, high = -Infinity
  for (const s of out) for (let i = 1; i < s.points.length; i += 3) { low = Math.min(low, s.points[i]); high = Math.max(high, s.points[i]) }
  const k = long / (high - low)
  for (const s of out) s.points = s.points.map(v => v * k)
  return out
}

/** One colour: every slicer and every printer reads it */
export function toStl(solids: Solid[]): Uint8Array<ArrayBuffer> {
  const n = solids.reduce((a, s) => a + s.faces.length / 3, 0)
  const buf = new ArrayBuffer(84 + n * 50), v = new DataView(buf)
  new TextEncoder().encodeInto('K1N0 - CC0 - k1n0.art - millimetres', new Uint8Array(buf, 0, 80))
  v.setUint32(80, n, true)
  let at = 84
  for (const { points: p, faces: f } of solids) for (let i = 0; i < f.length; i += 3) {
    const [a, b, c] = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3]
    const u = [0, 1, 2].map(j => p[b + j] - p[a + j]), w = [0, 1, 2].map(j => p[c + j] - p[a + j])
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1
    for (const x of m) { v.setFloat32(at, x / l, true); at += 4 }
    for (const q of [a, b, c]) for (let j = 0; j < 3; j++) { v.setFloat32(at, p[q + j], true); at += 4 }
    at += 2
  }
  return new Uint8Array(buf)
}

/** In colour: one object of nine parts, each with its own, for printers with more than one filament */
export function to3mf(solids: Solid[], title: string): Uint8Array<ArrayBuffer> {
  const safe = (s: string) => s.replace(/[^\w .,'()-]/g, '').slice(0, 60) || 'K1N0'
  const colours = [...new Set(solids.map(s => s.colour.toUpperCase()))]
  const num = (v: number) => String(Math.round(v * 1e4) / 1e4)
  const mesh = (s: Solid) => {
    const p: string[] = [], f: string[] = []
    for (let i = 0; i < s.points.length; i += 3) p.push(`<vertex x="${num(s.points[i])}" y="${num(s.points[i + 1])}" z="${num(s.points[i + 2])}"/>`)
    for (let i = 0; i < s.faces.length; i += 3) f.push(`<triangle v1="${s.faces[i]}" v2="${s.faces[i + 1]}" v3="${s.faces[i + 2]}"/>`)
    return `<mesh><vertices>${p.join('')}</vertices><triangles>${f.join('')}</triangles></mesh>`
  }
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${safe(title)}</metadata><metadata name="LicenseTerms">CC0 1.0</metadata><resources><basematerials id="1">${colours.map((c, i) => `<base name="Colour ${i + 1}" displaycolor="${c}FF"/>`).join('')}</basematerials>${
  solids.map((s, i) => `<object id="${i + 2}" type="model" name="${s.name}" pid="1" pindex="${colours.indexOf(s.colour.toUpperCase())}">${mesh(s)}</object>`).join('')}<object id="${solids.length + 2}" type="model" name="${safe(title)}"><components>${solids.map((_, i) => `<component objectid="${i + 2}"/>`).join('')}</components></object></resources><build><item objectid="${solids.length + 2}"/></build></model>`
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ['3D/3dmodel.model', model],
  ])
}

const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0 } return t })()
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
/** a 3MF is a zip: three small files, stored as they are */
function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const te = new TextEncoder(), list = files.map(([n, t]) => { const data = te.encode(t); return { name: te.encode(n), data, sum: crc(data), at: 0 } })
  const size = list.reduce((a, f) => a + 30 + f.name.length + f.data.length + 46 + f.name.length, 22)
  const out = new Uint8Array(size), v = new DataView(out.buffer)
  let p = 0
  const head = (f: (typeof list)[number], central: boolean) => {
    v.setUint32(p, central ? 0x02014b50 : 0x04034b50, true); p += 4
    if (central) { v.setUint16(p, 20, true); p += 2 }
    for (const n of [20, 0, 0, 0, 0x21]) { v.setUint16(p, n, true); p += 2 } // version, flags, stored, 1 January 1980
    for (const n of [f.sum, f.data.length, f.data.length]) { v.setUint32(p, n, true); p += 4 }
    v.setUint16(p, f.name.length, true); v.setUint16(p + 2, 0, true); p += 4
    if (central) { p += 10; v.setUint32(p, f.at, true); p += 4 } // no comment, disk or attributes
    out.set(f.name, p); p += f.name.length
  }
  for (const f of list) { f.at = p; head(f, false); out.set(f.data, p); p += f.data.length }
  const dir = p
  for (const f of list) head(f, true)
  const end = p
  v.setUint32(p, 0x06054b50, true)
  v.setUint16(p + 8, list.length, true); v.setUint16(p + 10, list.length, true)
  v.setUint32(p + 12, end - dir, true); v.setUint32(p + 16, dir, true)
  return out
}
