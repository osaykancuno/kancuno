// K Canvas: the skin of K1N0's black base, laid flat. Every face of the X and of the four black head
// blocks that can be seen (all but the bottoms) gets its own rectangle in one texture, at the same
// pixel density, so a brush keeps its size on every face. The 3D view paints into it (k3paint.ts).
// Plain numbers only (no three.js), so the 2D engine can use it.
import { BAR_ANGLE, BAR_SIZE, BAR_Y, CUBE_SIZE, FLAT_CENTER, HEAD3D, LEVEL, BASE_CUBES } from '../layout3d'

export const DENSITY = 300 // texture px per world unit (a head block's top: 300 px)
export const ATLAS_W = 2048
const GUTTER = 6 // px around each face, painted with it, so edges never show a seam
const PAD = 4 // the paper-white swatch the hidden bottoms use

export type Vec3 = [number, number, number]

/** A face of a part: its normal axis and side, its two in-plane axes and extents (local units) */
export interface Face {
  part: number // index into BASE_PARTS
  axis: 0 | 1 | 2 // normal axis
  sign: 1 | -1
  u: Vec3 // local direction of the texture's u
  v: Vec3 // local direction of the texture's v (up in the image)
  eu: number // half extents along u and v
  ev: number
  rect: { x: number; y: number; w: number; h: number } // atlas px
}

/** The six parts of the black base, as boxes: local size, world position and yaw */
export interface BasePart { kind: 'bar' | 'cube'; index: number; size: Vec3; pos: Vec3; yaw: number }
const z = (y: number) => -(y - FLAT_CENTER)
export const BASE_PARTS: BasePart[] = [
  { kind: 'bar', index: 0, size: [...BAR_SIZE], pos: [0, BAR_Y, z(0)], yaw: BAR_ANGLE },
  { kind: 'bar', index: 1, size: [...BAR_SIZE], pos: [0, BAR_Y, z(0)], yaw: -BAR_ANGLE },
  ...BASE_CUBES.map(i => ({ kind: 'cube' as const, index: i, size: [...CUBE_SIZE] as Vec3, pos: [HEAD3D[i].x, LEVEL[HEAD3D[i].level], z(HEAD3D[i].y)] as Vec3, yaw: 0 })),
]

// Tangent frames: u × v = normal, so the image is never mirrored seen from outside
const FRAMES: { axis: 0 | 1 | 2; sign: 1 | -1; u: Vec3; v: Vec3 }[] = [
  { axis: 1, sign: 1, u: [1, 0, 0], v: [0, 0, -1] }, // top
  { axis: 2, sign: 1, u: [1, 0, 0], v: [0, 1, 0] }, // front (+z)
  { axis: 2, sign: -1, u: [-1, 0, 0], v: [0, 1, 0] }, // back
  { axis: 0, sign: 1, u: [0, 0, -1], v: [0, 1, 0] }, // right (+x)
  { axis: 0, sign: -1, u: [0, 0, 1], v: [0, 1, 0] }, // left
]

const dotAbs = (a: Vec3, size: Vec3) => Math.abs(a[0]) * size[0] + Math.abs(a[1]) * size[1] + Math.abs(a[2]) * size[2]

function pack() {
  const faces: Omit<Face, 'rect'>[] = []
  BASE_PARTS.forEach((p, part) => {
    for (const f of FRAMES) faces.push({ part, axis: f.axis, sign: f.sign, u: f.u, v: f.v, eu: dotAbs(f.u, p.size) / 2, ev: dotAbs(f.v, p.size) / 2 })
  })
  // shelf packing, tallest first
  const order = faces.map((f, i) => ({ f, i, w: Math.ceil(f.eu * 2 * DENSITY), h: Math.ceil(f.ev * 2 * DENSITY) })).sort((a, b) => b.h - a.h || b.w - a.w)
  const rects: Face['rect'][] = new Array(faces.length)
  let x = GUTTER, y = GUTTER, shelf = 0
  for (const o of order) {
    if (x + o.w + GUTTER > ATLAS_W) { x = GUTTER; y += shelf + GUTTER * 2; shelf = 0 }
    rects[o.i] = { x, y, w: o.w, h: o.h }
    x += o.w + GUTTER * 2
    shelf = Math.max(shelf, o.h)
  }
  const height = y + shelf + GUTTER + PAD + GUTTER
  return { faces: faces.map((f, i) => ({ ...f, rect: rects[i] })), height }
}

const packed = pack()
export const FACES: Face[] = packed.faces
export const ATLAS_H = packed.height
/** Where the hidden bottoms point: a small white swatch at the bottom left */
export const BOTTOM_UV: [number, number] = [(GUTTER + PAD / 2) / ATLAS_W, 1 - (ATLAS_H - GUTTER - PAD / 2) / ATLAS_H]

/** The paper: every face rectangle with its gutter (what takes paint), and the bottom swatch */
export function makeAtlasMask(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = ATLAS_W
  c.height = ATLAS_H
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  for (const f of FACES) g.fillRect(f.rect.x - GUTTER + 1, f.rect.y - GUTTER + 1, f.rect.w + GUTTER * 2 - 2, f.rect.h + GUTTER * 2 - 2)
  g.fillRect(GUTTER - 2, ATLAS_H - GUTTER - PAD - 2, PAD + 4, PAD + 4)
  return c
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** A local point of a part (on or near its surface) → atlas px on a face */
export function faceUV(f: Face, p: Vec3): [number, number] {
  const u = (dot(p, f.u) + f.eu) / (2 * f.eu)
  const v = (dot(p, f.v) + f.ev) / (2 * f.ev)
  return [f.rect.x + u * f.rect.w, f.rect.y + (1 - v) * f.rect.h]
}

/** World → a part's local frame (it is only moved and turned about the vertical axis) */
export function toLocal(part: BasePart, w: Vec3): Vec3 {
  const x = w[0] - part.pos[0], y = w[1] - part.pos[1], zz = w[2] - part.pos[2]
  const c = Math.cos(part.yaw), s = Math.sin(part.yaw)
  // inverse of a rotation about +y by yaw
  return [x * c - zz * s, y, x * s + zz * c]
}

/** A part's local direction → world */
export function dirToWorld(part: BasePart, d: Vec3): Vec3 {
  const c = Math.cos(part.yaw), s = Math.sin(part.yaw)
  return [d[0] * c + d[2] * s, d[1], -d[0] * s + d[2] * c]
}

export function normalOf(f: Face): Vec3 {
  const n: Vec3 = [0, 0, 0]
  n[f.axis] = f.sign
  return n
}

export interface AtlasDab { x: number; y: number; r: number; face: number }

/** A round brush of radius R (world units) at a world point, laid on every face it reaches that
 *  faces the viewer (view: direction from the camera). Returns atlas dabs (px). */
export function dabsAt(w: Vec3, R: number, view: Vec3): AtlasDab[] {
  const out: AtlasDab[] = []
  FACES.forEach((f, face) => {
    const part = BASE_PARTS[f.part]
    const n = dirToWorld(part, normalOf(f))
    if (dot(n, view) > 0.02) return // turned away
    const p = toLocal(part, w)
    const plane = (f.sign * part.size[f.axis]) / 2
    // a point in front of a face (outside the part) belongs to another surface: the brush stays
    // on the part it touches and wraps only onto that part's own neighbouring faces
    if (f.sign * (p[f.axis] - plane) > 0.02) return
    const d = Math.abs(p[f.axis] - plane)
    if (d >= R) return
    const q: Vec3 = [p[0], p[1], p[2]]
    q[f.axis] = plane
    const r = Math.sqrt(R * R - d * d)
    // the circle must touch the face
    const du = Math.max(0, Math.abs(dot(q, f.u)) - f.eu)
    const dv = Math.max(0, Math.abs(dot(q, f.v)) - f.ev)
    if (du * du + dv * dv >= r * r) return
    const [x, y] = faceUV(f, q)
    out.push({ x, y, r: r * DENSITY, face })
  })
  return out
}
