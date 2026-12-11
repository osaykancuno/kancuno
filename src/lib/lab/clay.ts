// A light clay block for big crowds of K1N0 (the landing's field: up to 8,362 figures, 75k blocks):
// a box with every edge bevelled by r, 44 triangles, where each bevel takes the normals of the two faces
// it joins (and each corner the three), so the light runs round the edge as on the rounded clay of the
// tools (RoundedBoxGeometry, 0.1 the X, 0.085 the head) at a fraction of its cost.
import { BufferGeometry, Float32BufferAttribute } from 'three'

export function clayBox(sx: number, sy: number, sz: number, r: number): BufferGeometry {
  const H = [sx / 2, sy / 2, sz / 2]
  const pos: number[] = [], nor: number[] = []
  // a point of face n (axis a, side s), pulled in by r along the other two axes towards their signs
  const pt = (a: number, s: number, su: number, sv: number) => {
    const [u, v] = [0, 1, 2].filter(i => i !== a)
    const p = [0, 0, 0]
    p[a] = s * H[a]; p[u] = su * (H[u] - r); p[v] = sv * (H[v] - r)
    return p
  }
  const nrm = (a: number, s: number) => { const n = [0, 0, 0]; n[a] = s; return n }
  // a triangle, wound to face outwards (checked against the outward direction `out`)
  const tri = (p: number[][], n: number[][], out: number[]) => {
    const e1 = p[1].map((v, i) => v - p[0][i]), e2 = p[2].map((v, i) => v - p[0][i])
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const order = c[0] * out[0] + c[1] * out[1] + c[2] * out[2] >= 0 ? [0, 1, 2] : [0, 2, 1]
    for (const i of order) { pos.push(...p[i]); nor.push(...n[i]) }
  }
  const quad = (p: number[][], n: number[][], out: number[]) => { tri([p[0], p[1], p[2]], [n[0], n[1], n[2]], out); tri([p[0], p[2], p[3]], [n[0], n[2], n[3]], out) }
  // 6 faces
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const n = nrm(a, s)
    quad([pt(a, s, -1, -1), pt(a, s, 1, -1), pt(a, s, 1, 1), pt(a, s, -1, 1)], [n, n, n, n], n)
  }
  // 12 bevels: between face (a, sa) and face (b, sb), along the third axis c
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) {
    const c = 3 - a - b
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      const onA = (sc: number) => { const p = [0, 0, 0]; p[a] = sa * H[a]; p[b] = sb * (H[b] - r); p[c] = sc * (H[c] - r); return p }
      const onB = (sc: number) => { const p = [0, 0, 0]; p[b] = sb * H[b]; p[a] = sa * (H[a] - r); p[c] = sc * (H[c] - r); return p }
      const nA = nrm(a, sa), nB = nrm(b, sb), out = [0, 0, 0]
      out[a] = sa; out[b] = sb
      quad([onA(-1), onA(1), onB(1), onB(-1)], [nA, nA, nB, nB], out)
    }
  }
  // 8 corners
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const sg = [x, y, z]
    const p = [0, 1, 2].map(a => { const q = sg.map((v, i) => v * (H[i] - r)); q[a] = sg[a] * H[a]; return q })
    tri(p, [0, 1, 2].map(a => nrm(a, sg[a])), sg)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  return g
}
