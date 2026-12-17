// The K1N0 image in 3D: the clay K of kancuno.com seen from the site's camera, as SVG polygons.
// The figure never changes shape (only its colours and effects do), so its faces are projected
// once, here, and stored in KLabArt3D as constant data: the contract only colours and animates them.
//
//   node art3d/geometry.cjs          → art3d/faces.json, art3d/preview.svg (logo colours)
const fs = require('fs')
const path = require('path')

// figure (src/lib/world/figure.ts)
const BAR = [3.62, 0.62, 1.0], CUBE = [1, 0.8, 1], BAR_ANGLE = (47.5 * Math.PI) / 180, BAR_Y = 0.62 / 2 + 0.04
const PITCH = 1.24, ROW = 0.82, FRONT = 1.22, LEVEL = [0.4, 0.5, 0.62], FC = 0.56
const HEAD = [
  [-PITCH / 2, FRONT + ROW * 2, 0], [PITCH / 2, FRONT + ROW * 2, 0],
  [-PITCH, FRONT + ROW, 1], [0, FRONT + ROW, 1], [PITCH, FRONT + ROW, 1],
  [-PITCH / 2, FRONT, 2], [PITCH / 2, FRONT, 2],
]
// groups: 0 shadow, 1 X (black), 3 the four black blocks of the head (top row and sides),
// 4 centre (slot), 5 front left (slot), 6 front right (slot)
const CUBE_GROUP = [3, 3, 3, 4, 3, 5, 6]

// camera: the site's hero view (yaw 0, pitch 74°), a little closer for a thumbnail
const PITCH_DEG = 74, DIST = Math.hypot(12.4, 3.55) / 1.1, FOV = (34 * Math.PI) / 180
const T = [0, 0.25, 0.25]
const p = (PITCH_DEG * Math.PI) / 180
const EYE = [T[0], T[1] + DIST * Math.sin(p), T[2] + DIST * Math.cos(p)]
const LD = (() => { const v = [-7, 18, -4.9]; const l = Math.hypot(...v); return v.map(x => x / l) })()

const sub = (a, b) => a.map((v, i) => v - b[i])
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l) }
const fz = norm(sub(EYE, T)), fx = norm(cross([0, 1, 0], fz)), fy = cross(fz, fx)
const f = 1 / Math.tan(FOV / 2)
function project(q) {
  const d = sub(q, EYE)
  const x = dot(d, fx), y = dot(d, fy), z = dot(d, fz)
  return [50 + (f * x / -z) * 50, 50 - (f * y / -z) * 50, -z]
}

function boxCorners(c, s, ry) {
  const cs = Math.cos(ry), sn = Math.sin(ry)
  const out = []
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) {
    const lx = (a * s[0]) / 2, ly = (b * s[1]) / 2, lz = (e * s[2]) / 2
    out.push([c[0] + lx * cs + lz * sn, c[1] + ly, c[2] - lx * sn + lz * cs])
  }
  return out
}
// faces as corner indices (a,b,e bits: x,y,z), with their local normal
const FACES = [
  [[4, 5, 7, 6], [1, 0, 0]], [[0, 2, 3, 1], [-1, 0, 0]],
  [[2, 6, 7, 3], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]],
  [[1, 3, 7, 5], [0, 0, 1]], [[0, 4, 6, 2], [0, 0, -1]],
]
// clay blocks (rounded edges like the site's tools, K Canvas: rd 0.1 the X, 0.085 the head): every
// visible face is drawn inset by about half rd, with soft corners (see STROKE), over an underlay (the block's outline, rounded)
// in the shade of the rounded edge, so the edges read as a bevel at any size
// K PAINT (update 6): the frame of each face of the black base, as in K Canvas (src/lib/lab/paint/atlas.ts
// FRAMES): its local normal → [frame index, u, v]; the bottom is never painted
const PFRAMES = [[[0, 1, 0], 0, [1, 0, 0], [0, 0, -1]], [[0, 0, 1], 1, [1, 0, 0], [0, 1, 0]], [[0, 0, -1], 2, [-1, 0, 0], [0, 1, 0]],
  [[1, 0, 0], 3, [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], 4, [0, 0, 1], [0, 1, 0]]]
function boxFaces(c, s, ry, group, rd, part = -1) {
  const k = boxCorners(c, s, ry)
  const cs = Math.cos(ry), sn = Math.sin(ry)
  const out = []
  for (const [idx, n0] of FACES) {
    const n = [n0[0] * cs + n0[2] * sn, n0[1], -n0[0] * sn + n0[2] * cs]
    const centre = idx.map(i => k[i]).reduce((a, q) => a.map((v, j) => v + q[j] / 4), [0, 0, 0])
    if (dot(n, sub(EYE, centre)) <= 0) continue
    const light = Math.max(0, dot(n, LD))
    const shade = Math.min(1, 0.5 + 0.52 * light)
    const q = idx.map(i => k[i])
    const pts = q.map((v, j) => {
      const a = sub(q[(j + 3) % 4], v), b = sub(q[(j + 1) % 4], v), la = Math.hypot(...a), lb = Math.hypot(...b)
      return project(v.map((x, m) => x + (a[m] / la + b[m] / lb) * rd * 0.55))
    })
    // the whole face (not inset) in the frame K PAINT uses: top-left, top-right, bottom-left corners
    let paint = null
    const pf = part >= 0 && PFRAMES.find(f => f[0].every((x, i) => x === n0[i]))
    if (pf) {
      const [, frame, u, v] = pf
      const eu = Math.abs(dot(u, s)) / 2, ev = Math.abs(dot(v, s)) / 2
      const at = (a, b) => {
        const l = [0, 1, 2].map(i => n0[i] * s[i] / 2 + (2 * a - 1) * eu * u[i] + (2 * b - 1) * ev * v[i])
        return project([c[0] + l[0] * cs + l[2] * sn, c[1] + l[1], c[2] - l[0] * sn + l[2] * cs]).slice(0, 2)
      }
      paint = { part, frame, tl: at(0, 1), tr: at(1, 1), bl: at(0, 0) }
    }
    out.push({ group, shade, n, top: n[1] > 0.9, pts, depth: project(centre)[2], paint })
  }
  return out
}
// the rounded edge under a block's faces: its projected outline, in the mean light of the visible faces
function underlay(c, s, ry, group, rd, faces) {
  const shade = faces.reduce((a, f) => a + f.shade, 0) / faces.length
  return { group, shade, pts: hull(boxCorners(c, s, ry).map(q => project(q).slice(0, 2))) }
}

// shadow: the box projected on the floor along the light, as a convex hull
function hull(pts) {
  const s = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo = [], up = []
  for (const q of s) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q) }
  for (const q of s.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q) }
  return lo.slice(0, -1).concat(up.slice(0, -1))
}
function shadow(c, s, ry) {
  const g = boxCorners(c, s, ry).map(q => { const t = q[1] / LD[1]; return [q[0] - LD[0] * t, q[2] - LD[2] * t] })
  return { group: 0, shade: 1, pts: hull(g).map(([x, z]) => project([x, 0.002, z])) }
}

const bars = [BAR_ANGLE, -BAR_ANGLE].map(a => ({ c: [0, BAR_Y, FC], s: BAR, ry: a, rd: 0.1 }))
const cubes = HEAD.map(([x, y, lv], i) => ({ c: [x, LEVEL[lv], -(y - FC)], s: CUBE, ry: 0, g: CUBE_GROUP[i], row: lv, rd: 0.085, part: { 0: 2, 1: 3, 2: 4, 4: 5 }[i] ?? -1 }))

const faces = []
for (const b of [...bars, ...cubes]) faces.push(shadow(b.c, b.s, b.ry))
// the X: both underlays, then the sides of both bars, then both tops (they cross at the same height)
const barSets = bars.map((b, i) => { const f = boxFaces(b.c, b.s, b.ry, 1, b.rd, i); return { b, f } })
faces.push(...barSets.map(({ b, f }) => underlay(b.c, b.s, b.ry, 1, b.rd, f)))
const barFaces = barSets.flatMap(x => x.f)
faces.push(...barFaces.filter(x => !x.top), ...barFaces.filter(x => x.top))
// the head, back row to front row; in a row, the sides before the centre
for (const row of [0, 1, 2]) {
  const rc = cubes.filter(q => q.row === row).sort((a, b) => (a.g === 4) - (b.g === 4))
  for (const q of rc) {
    const f = boxFaces(q.c, q.s, q.ry, q.g, q.rd, q.part).sort((a, b) => b.depth - a.depth)
    faces.push(underlay(q.c, q.s, q.ry, q.g, q.rd, f), ...f)
  }
}

const r1 = v => Math.round(v * 10) / 10
const r2 = v => Math.round(v * 100) / 100
const P = q => `${r1(q[0])} ${r1(q[1])}`
// soft corners at no cost in bytes: KLabArt3D strokes every face in its own colour, STROKE wide with
// round joins, so each polygon is stored inset by half of it and the stroke grows it back with rounded corners
const STROKE = 1.6
function inset(pts, by) {
  const n = pts.length
  const area = pts.reduce((a, q, i) => a + q[0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * q[1], 0)
  const sg = area > 0 ? 1 : -1
  // each edge moved inwards by `by`, corners where the moved edges meet
  const lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy)
    const nx = (-dy / l) * sg, ny = (dx / l) * sg
    return [[a[0] + nx * by, a[1] + ny * by], [dx, dy]]
  })
  return lines.map((L1, i) => {
    const L0 = lines[(i + n - 1) % n], [p0, d0] = L0, [p1, d1] = L1
    const den = d0[0] * d1[1] - d0[1] * d1[0]
    if (Math.abs(den) < 1e-9) return p1
    const t = ((p1[0] - p0[0]) * d1[1] - (p1[1] - p0[1]) * d1[0]) / den
    return [p0[0] + d0[0] * t, p0[1] + d0[1] * t]
  })
}
// the largest inset (up to half the stroke) that keeps the polygon the same way round
function soft(pts) {
  const area = q => q.reduce((a, v, i) => a + v[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * v[1], 0)
  const xs = pts.map(v => v[0]), ys = pts.map(v => v[1])
  const inside = v => v[0] >= Math.min(...xs) && v[0] <= Math.max(...xs) && v[1] >= Math.min(...ys) && v[1] <= Math.max(...ys)
  for (let by = STROKE / 2; by > 0.01; by -= 0.05) {
    const q = inset(pts, by)
    if (Math.sign(area(q)) === Math.sign(area(pts)) && Math.abs(area(q)) > 0.05 && q.every(inside)) return q
  }
  return pts
}
const d = pts => 'M' + soft(pts).map(P).join('L') + 'Z'
const areaOf = q => Math.abs(q.reduce((a, v, i) => a + v[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * v[1], 0)) / 2
const out = faces.filter(x => x.group === 0 || areaOf(x.pts) > 0.4).map(x => ({ group: x.group, shade: Math.round(x.shade * 255), d: d(x.pts) }))
fs.writeFileSync(path.join(__dirname, 'faces.json'), JSON.stringify(out, null, 1))
// K PAINT: for each painted-able face of the image (its index in faces.json), the base face it shows
// (part 0-5, frame 0-4: face = part * 5 + frame), its corners and its outline (the clip of the paint)
const kept = faces.filter(x => x.group === 0 || areaOf(x.pts) > 0.4)
const paintFaces = kept.map((x, k) => x.paint && { k, face: x.paint.part * 5 + x.paint.frame, tl: x.paint.tl.map(r2), tr: x.paint.tr.map(r2), bl: x.paint.bl.map(r2), clip: d(x.pts), shade: Math.round(x.shade * 255) }).filter(Boolean)
fs.writeFileSync(path.join(__dirname, 'paintfaces.json'), JSON.stringify(paintFaces, null, 1))

// preview with the logo's colours (yellow, top ink, centre purple, front pink)
const col = { 1: [15, 13, 10], 3: [15, 13, 10], 4: [149, 89, 187], 5: [252, 152, 202], 6: [252, 152, 202] }
const shadeHex = (c, s) => '#' + c.map(v => Math.round(Math.min(255, v * s / 255 + (255 - v) * 0.1 * s / 255)).toString(16).padStart(2, '0')).join('')
let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="600" height="600"><rect width="100" height="100" fill="#fbc500"/><g fill="#5a3c00" opacity="0.28">'
svg = svg.replace('<g fill="#5a3c00" opacity="0.28">', `<g fill="#5a3c00" stroke="#5a3c00" stroke-width="${STROKE}" stroke-linejoin="round" opacity="0.28">`)
svg += out.filter(x => x.group === 0).map(x => `<path d="${x.d}"/>`).join('') + '</g>'
svg += out.filter(x => x.group > 0).map(x => `<path d="${x.d}" fill="${shadeHex(col[x.group], x.shade)}" stroke="${shadeHex(col[x.group], x.shade)}" stroke-width="${STROKE}" stroke-linejoin="round"/>`).join('')
svg += '</svg>'
fs.writeFileSync(path.join(__dirname, 'preview.svg'), svg)
console.log(out.length, 'faces,', out.reduce((n, x) => n + x.d.length, 0), 'bytes of path data')
