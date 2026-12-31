// Draws K1N0 as their NFT shows them, one after the other with a single WebGL canvas: the walls and the lists of
// KULTURA hold hundreds, and a frame of the 3D piece for each would stop any phone. The light is the 3D piece's own
// (pen-shaders.ts); the figure, the camera and the steps of a frame follow contracts/viewer/viewer3.js, and
// scripts/pen-check.cjs compares the two pixel by pixel. A picture is the K1N0 at the start of its loop.
import { K1N0, type Colours } from '../lab/onchain'
import { BAR_ANGLE, BAR_SIZE, CUBE_SIZE, FLAT_CENTER, HEAD_POS, LEVEL } from '../world/figure'
import { PEN_FRAG, PEN_VERT } from './pen-shaders'

/** look: 16 hex, as KLab keeps it. paint: density (2 bytes) and runs, as KLabPaint keeps them */
export interface Shot { c: Colours; look: string; paint?: Uint8Array | null }
type M4 = number[]
type V3 = [number, number, number]

const FACES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const rgb = (i: number): V3 => [1, 3, 5].map(k => parseInt(K1N0[i].slice(k, k + 2), 16) / 255) as V3
const L = 16 // numbers for each corner: place, normal, its place in the block, colour, slot, rain, place in the paint

// ── the paint, laid flat: the 30 faces of the black base ──
function layout(density: number) {
  const size: [number, number][] = [], at: [number, number][] = []
  for (let f = 0; f < 30; f++) {
    const S = f < 10 ? [3620, 620, 1000] : [1000, 800, 1000], k = f % 5, [a, b] = k === 0 ? [S[0], S[2]] : k < 3 ? [S[0], S[1]] : [S[2], S[1]]
    size.push([Math.floor((a * density + 500) / 1000) || 1, Math.floor((b * density + 500) / 1000) || 1])
  }
  const W = Math.max(...size.map(s => s[0])) * 2
  let x = 0, y = 0, high = 0
  for (const [w, h] of size) { if (x + w > W) { x = 0; y += high; high = 0 } at.push([x, y]); x += w; high = Math.max(high, h) }
  return { size, at, W, H: y + high }
}
type Sheet = ReturnType<typeof layout>
function unroll(p: Uint8Array, { size, at, W, H }: Sheet): Uint8Array {
  const tex = new Uint8Array(W * H)
  let f = 0, i = 0, j = 2
  while (j < p.length && f < 30) {
    const x = p[j++], s = x >> 5 > 3 ? 0 : x >> 5
    let n = (x & 31) + 1
    if (n === 32) { let v = 0; for (let k = 0; k < 3 && j < p.length; k++) { const c = p[j++]; v |= (c & 127) << (7 * k); if (!(c & 128)) break } n += v }
    while (n > 0 && f < 30) {
      const [w, h] = size[f], k = Math.min(n, w * h - i)
      if (s) for (let e = i + k; i < e; i++) tex[(at[f][1] + ((i / w) | 0)) * W + at[f][0] + (i % w)] = s
      else i += k
      n -= k
      if (i === w * h) { i = 0; f++ }
    }
  }
  return tex
}

// ── the figure: clay blocks with rounded edges ──
interface Block { at: V3; size: V3; turn: number; slot: number; rain?: number; round: number; part?: number }
function blocks(): Block[] {
  const list: Block[] = [BAR_ANGLE, -BAR_ANGLE].map((turn, i) => ({ at: [0, 0.35, FLAT_CENTER], size: BAR_SIZE as V3, turn, slot: -1, round: 0.1, part: i }))
  let part = 2
  HEAD_POS.forEach((b, i) => {
    const slot = i === 3 ? 1 : i === 5 ? 2 : i === 6 ? 3 : -0.5
    list.push({ at: [b.x, LEVEL[b.level], -(b.y - FLAT_CENTER)], size: CUBE_SIZE as V3, turn: 0, slot, round: 0.085, part: slot < 0 ? part++ : undefined })
  })
  return list
}
const rain = (bg: number): Block[] => Array.from({ length: 18 }, (_, i) => {
  const h = Math.sin(i * 91.7 + bg * 7.3) * 43758.5, f = h - Math.floor(h)
  return { at: [(f - 0.5) * 9, 0, (((f * 7.13) % 1) - 0.5) * 7], size: [0.26, 0.26, 0.26], turn: f * 3, slot: -3 - (i % 3) / 10, rain: 0.05 + ((f * 13.7) % 1), round: 0 }
})
function mesh(list: Block[], sheet: Sheet | null): Float32Array {
  const out: number[] = []
  for (const { at, size, turn, slot, rain = 0, round, part } of list) {
    const c = Math.cos(turn), s = Math.sin(turn), H = size.map(v => v / 2), steps = round ? 9 : 1
    for (const n of FACES) {
      const u = n[0] ? [0, 1, 0] : [1, 0, 0], v = n[1] ? [0, 0, 1] : n[2] ? [0, 1, 0] : [0, 0, 1]
      const step = (a: number, g: number) => (!round ? (g * 2 - 1) * H[a] : g < 5 ? -H[a] + (round * g) / 4 : H[a] - (round * (9 - g)) / 4)
      const corner = (gi: number, gj: number) => {
        const p = [0, 1, 2].map(a => (n[a] ? n[a] * H[a] : u[a] ? step(a, gi) : v[a] ? step(a, gj) : 0))
        const w = p.map((x, a) => Math.max(-H[a] + round, Math.min(H[a] - round, x))), d = p.map((x, a) => x - w[a]), dl = Math.hypot(...d) || 1
        const m = round ? d.map(x => x / dl) : n, q = round ? w.map((x, a) => x + m[a] * round) : p, l = q.map((x, a) => x / H[a])
        return [at[0] + q[0] * c + q[2] * s, at[1] + q[1], at[2] - q[0] * s + q[2] * c, m[0] * c + m[2] * s, m[1], -m[0] * s + m[2] * c, ...l, 0, 0, 0, slot, rain, ...inPaint(part, n, l, sheet)]
      }
      for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) {
        const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]
        for (const e of [0, 1, 2, 0, 2, 3]) out.push(...q[e])
      }
    }
  }
  return new Float32Array(out)
}
function inPaint(part: number | undefined, n: V3, l: number[], sheet: Sheet | null): [number, number] {
  if (part === undefined || !sheet || n[1] < 0) return [-1, -1]
  const face = n[1] > 0 ? 0 : n[2] > 0 ? 1 : n[2] < 0 ? 2 : n[0] > 0 ? 3 : 4
  const [u, v] = [[l[0], -l[2]], [l[0], l[1]], [-l[0], l[1]], [-l[2], l[1]], [l[2], l[1]]][face].map(x => (Math.max(-1, Math.min(1, x)) + 1) / 2)
  const f = part * 5 + face, [w, h] = sheet.size[f], [x, y] = sheet.at[f]
  return [(x + 0.5 + u * (w - 1)) / sheet.W, (y + 0.5 + (1 - v) * (h - 1)) / sheet.H]
}

const TARGET: V3 = [0, 0, 0.1], LIGHT = ((v: V3) => v.map(x => x / Math.hypot(...v)))([-7, 18, -4.9])
const mul = (A: M4, B: M4) => { const r: M4 = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; r[i * 4 + j] = s } return r }
function camera(e: V3): M4 {
  const unit = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map(x => x / l) }, z = unit(e.map((v, i) => v - TARGET[i])), x = unit([z[2], 0, -z[0]])
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], d = (a: number[]) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2])
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]
}
const LENS = ((t: number, n: number, f: number) => [t, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0])(1 / Math.tan((34 * Math.PI) / 360), 1, 100)

/** The colour of a corner comes from its slot, so one figure serves every K1N0 */
const VERT = PEN_VERT.replace('void main(){', 'uniform vec3 ink,flo;uniform vec3 own[3];void main(){')
  .replace('vc=c;', 'vc=s<-3.15?own[2]:s<-3.05?own[1]:s<-2.5?own[0]:s<-1.5?flo:s<.5?ink:s<1.5?own[0]:s<2.5?own[1]:own[2];')

export class Pen {
  private canvas = document.createElement('canvas')
  private gl: WebGLRenderingContext
  private at: Record<string, WebGLUniformLocation | null> = {}
  private figures = new Map<number, { buf: WebGLBuffer; n: number; bar: number; sheet: Sheet | null }>() // by the density of the paint
  private rains = new Map<number, { buf: WebGLBuffer; n: number }>() // by background
  private floor!: WebGLBuffer
  private tex!: WebGLTexture
  private inside: Uint8Array | null = null // the paint in the texture now
  lost = false
  /** the light is ready: a browser that can prepares it aside, without stopping the page */
  readonly ready: Promise<void>
  private program: WebGLProgram

  constructor() {
    const gl = this.canvas.getContext('webgl', { antialias: true, stencil: true, premultipliedAlpha: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('No WebGL')
    this.gl = gl
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true })
    const shader = (type: number, src: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o); return o }
    const p = gl.createProgram()!
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, PEN_FRAG))
    ;['p', 'n', 'l', 'c', 's', 'r', 'uv'].forEach((n, i) => gl.bindAttribLocation(p, i, n))
    gl.linkProgram(p)
    this.program = p
    const aside = gl.getExtension('KHR_parallel_shader_compile')
    this.ready = (async () => {
      for (let i = 0; aside && i < 200 && !gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR); i++) await new Promise(r => setTimeout(r, 30))
      this.start()
    })()
  }
  private started = false
  private start() {
    if (this.started) return
    this.started = true
    const gl = this.gl, p = this.program
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'The light did not start')
    gl.useProgram(p)
    for (const n of ['vp', 'fx', 'mf', 't', 'ld', 'bg', 'fb', 'eye', 'px', 'rs', 'gh', 'k1', 'k2', 'k3', 'cp', 'hp', 'pat', 'fog', 'sh', 'pt', 'ink', 'flo', 'own']) this.at[n] = gl.getUniformLocation(p, n)
    const e = 120 / 11.5
    this.floor = this.keep(new Float32Array([[-e, -e], [e, -e], [e, e], [-e, -e], [e, e], [-e, e]].flatMap(([x, z]) => [x, 0, z, 0, 1, 0, 0, 1, 0, 0, 0, 0, -2, 0, -1, -1])))
    this.tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.uniform1i(this.at.pt, 0); gl.uniform3fv(this.at.ld, LIGHT); gl.uniform3fv(this.at.ink, rgb(1)); gl.uniform1f(this.at.t, 0); gl.uniform2f(this.at.cp, 0, 0)
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  }
  private keep(data: Float32Array): WebGLBuffer {
    const gl = this.gl, b = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    return b
  }
  private use(buf: WebGLBuffer) {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    let o = 0
    ;[3, 3, 3, 3, 1, 1, 2].forEach((k, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, L * 4, o * 4); o += k })
  }

  /** Draws it on `g`, over the square 0, 0, size, size */
  draw(g: CanvasRenderingContext2D, size: number, { c, look, paint }: Shot) {
    this.start()
    const gl = this.gl, b = Array.from({ length: 8 }, (_, i) => parseInt(look.slice(i * 2, i * 2 + 2), 16)), finish = b[4] >> 4
    const density = paint && paint.length > 2 ? (paint[0] << 8) | paint[1] : 0
    let fig = this.figures.get(density)
    if (!fig) { const sheet = density ? layout(density) : null, all = blocks(), m = mesh(all, sheet); fig = { buf: this.keep(m), n: m.length / L, bar: mesh(all.slice(0, 1), sheet).length / L, sheet }; this.figures.set(density, fig) }
    if (density && paint && this.inside !== paint) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, fig.sheet!.W, fig.sheet!.H, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, unroll(paint, fig.sheet!))
      this.inside = paint
    }
    // the Pixel finish is drawn small and shown in hard squares
    const px = finish === 7 ? 50 : Math.min(1024, Math.round(size))
    if (this.canvas.width !== px) this.canvas.width = this.canvas.height = px
    const yaw = (((b[5] << 24) >> 24) * 2 * Math.PI) / 180, pitch = ((b[6] || 74) * Math.PI) / 180, far = 12.92 / (b[7] / 100 || 1)
    const eye: V3 = [far * Math.cos(pitch) * Math.sin(yaw), far * Math.sin(pitch), 0.1 + far * Math.cos(pitch) * Math.cos(yaw)]
    const bg = rgb(c[0]), room = b[0] === 11 ? bg.map(v => v * 0.38) : bg, dark = bg[0] * 0.2126 + bg[1] * 0.7152 + bg[2] * 0.0722 < 0.43, u = this.at, own = [rgb(c[1]), rgb(c[2]), rgb(c[3])]
    gl.viewport(0, 0, px, px)
    gl.uniformMatrix4fv(u.vp, false, mul(LENS, camera(eye))); gl.uniform4f(u.fx, b[0], b[1], b[2], b[3]); gl.uniform2f(u.mf, (b[4] >> 2) & 3, finish)
    gl.uniform3fv(u.bg, bg); gl.uniform3fv(u.flo, bg); gl.uniform3fv(u.fb, room); gl.uniform3fv(u.eye, eye); gl.uniform1f(u.px, px / 100); gl.uniform2f(u.rs, px, px)
    gl.uniform3fv(u.k1, own[0]); gl.uniform3fv(u.k2, own[1]); gl.uniform3fv(u.k3, own[2]); gl.uniform3fv(u.own, own.flat()); gl.uniform1f(u.hp, density ? 1 : 0)
    gl.uniform3fv(u.pat, dark ? [1, 1, 1] : [0, 0, 0]); gl.uniform2f(u.fog, far + 5, far + 24); gl.uniform1f(u.gh, 0); gl.uniform1f(u.sh, 0)
    gl.clearColor(room[0], room[1], room[2], 1); gl.clearStencil(0); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST)
    this.use(this.floor); gl.drawArrays(gl.TRIANGLES, 0, 6)
    this.use(fig.buf)
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false) // the shadow, once for each point
    gl.uniform1f(u.sh, 1); gl.drawArrays(gl.TRIANGLES, 0, fig.n)
    gl.disable(gl.STENCIL_TEST); gl.depthMask(true)
    if (finish === 12) { gl.disable(gl.DEPTH_TEST); gl.uniform1f(u.gh, 1); gl.drawArrays(gl.TRIANGLES, 0, fig.n); gl.uniform1f(u.gh, 0); gl.enable(gl.DEPTH_TEST) } // Riso: its shadow printed again, off register
    gl.uniform1f(u.sh, 0)
    // the first bar of the X as if a hair further away: where the two cross, the second shows (src/lib/world/under.ts)
    gl.polygonOffset(0, 16); gl.enable(gl.POLYGON_OFFSET_FILL); gl.drawArrays(gl.TRIANGLES, 0, fig.bar)
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.drawArrays(gl.TRIANGLES, fig.bar, fig.n - fig.bar)
    if (b[0] === 5) {
      let r = this.rains.get(c[0])
      if (!r) { const m = mesh(rain(c[0]), null); r = { buf: this.keep(m), n: m.length / L }; this.rains.set(c[0], r) }
      this.use(r.buf); gl.drawArrays(gl.TRIANGLES, 0, r.n)
    }
    g.imageSmoothingEnabled = px !== 50
    g.drawImage(this.canvas, 0, 0, size, size)
    g.imageSmoothingEnabled = true
  }
}

let pen: Pen | null = null
/** One for the page: made when it is first needed, and again if the browser took its graphics away */
export function thePen(): Pen {
  if (!pen || pen.lost) pen = new Pen()
  return pen
}
