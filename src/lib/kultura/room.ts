// KULTURA's room: every work, K1N0 or skin hangs on a block of clay, like the blocks K1N0 is made of. The blocks
// stand as a globe, as a wall that surrounds the visitor, or as K1N0 itself, and fly from one shape to the next. A
// place without anything is a dark block: like K1N0, the room starts black and what hangs there brings the light.
// While people look, a K1N0 just revealed lights one of the dark blocks (light()).
//
// One InstancedMesh draws everything. The pictures live in one array texture, a layer each. A picture keeps
// its own colours to the last pixel: no light, no tone mapping and no tint ever touches the front of a block,
// only the dark of the distance, which the block nearest to the visitor does not have.
import {
  BufferAttribute, Color, DataArrayTexture, Euler, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, MathUtils, Matrix4, Mesh,
  PerspectiveCamera, Quaternion, RGBAFormat, Scene, ShaderMaterial, Sphere, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ROOM_FOR } from './soon'
import { BAR_ANGLE, BAR_SIZE, CUBE_SIZE, FLAT_CENTER, HEAD_POS } from '@/lib/world/figure'

export const SHAPES = ['globe', 'wall', 'k1n0'] as const
export type Shape = (typeof SHAPES)[number]
/** A picture is a file (src), or is drawn here (draw: once it is ready, a function that draws it on a square) */
export interface Hung { id: string; w: number; h: number; colour: string; src?: string; draw?(): Promise<(g: CanvasRenderingContext2D, size: number) => void> }
/** least: the blocks there are even with few works. dark: how many more blocks than works. lights: places kept for what light() brings */
export interface Space { least?: number; dark?: number; lights?: number }
export interface RoomEvents {
  /** the block under the pointer, and where it is on the screen */
  onPoint(index: number | null, x: number, y: number): void
  onOpen(index: number): void
}

const R = 10 // the globe's radius; the wall stands on the same sphere, seen from inside
const DEPTH = 0.34, ROUND = 0.085
const CENTRE = 3, FRONTS = [5, 6]
const DARK = ['#1d1913', '#231e17', '#191510'], PINK = '#fc98ca', LIME = '#c8f04a', INK = '#1a1611'
const FOV = 42

const seeded = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** shut: a place no work can take */
interface Place { p: Vector3; q: Quaternion; s: number; w?: number; h?: number; colour?: string; shut?: boolean }

/** n places in rows round a sphere, the rows of the middle first: the first works hang where one looks first */
function globe(n: number): Place[] {
  let rows = 5, cell = 1
  for (; ; rows += 2) { // the fewest rows that hold n blocks
    cell = (Math.PI * 0.86) / rows
    let sum = 0
    for (let i = 0; i < rows; i++) sum += Math.max(3, Math.floor((2 * Math.PI * Math.cos((i - (rows - 1) / 2) * cell)) / (cell * 1.12)))
    if (sum >= n) break
  }
  const list: (Place & { k: number })[] = []
  for (let i = 0; i < rows; i++) {
    const row = i - (rows - 1) / 2, lat = row * cell, m = Math.max(3, Math.floor((2 * Math.PI * Math.cos(lat)) / (cell * 1.12)))
    for (let j = 0; j < m; j++) {
      const lon = ((j + (i % 2) * 0.5) / m) * 2 * Math.PI, turn = Math.atan2(Math.sin(lon), Math.cos(lon))
      list.push({ p: new Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)).multiplyScalar(R), q: new Quaternion().setFromEuler(new Euler(-lat, lon, 0, 'YXZ')), s: cell * R * 0.86, k: Math.hypot(lat * 1.5, turn) })
    }
  }
  return list.sort((a, b) => a.k - b.k)
}
/** The same sphere from inside, looser: blocks of different sizes, a little askew, some nearer than others */
function wall(n: number): Place[] {
  const r = seeded(83), list = globe(Math.ceil(n * 1.02))
  return list.map(({ p, s }, i) => {
    const near = 1 - r() * 0.22, big = i < 3 ? 1.14 : 0.62 + r() * 0.56
    const at = p.clone().multiplyScalar(near)
    at.x *= -1; at.z *= -1 // the middle of the wall is in front of the camera, which looks towards -z
    const lon = Math.atan2(at.x, at.z), lat = Math.asin(at.y / at.length())
    return { p: at, q: new Quaternion().setFromEuler(new Euler(lat, lon + Math.PI, (r() - 0.5) * 0.07, 'YXZ')), s: s * big }
  })
}
/** K1N0 from above, built of small blocks: its seven head blocks and its X, whole, whatever the works are */
function figure(n: number): Place[] {
  const area = 7 + 2 * BAR_SIZE[0] * BAR_SIZE[2]
  const c = Math.min(1 / 2, 1 / Math.max(2, Math.ceil(Math.sqrt(n / area)))), k = 2.62
  const list: (Place & { o: number })[] = [], slabs: { cx: number; cy: number; w: number; h: number; a: number; z: number }[] = []
  const block = (cx: number, cy: number, w: number, h: number, a: number, z: number, colour: string | undefined, first: number) => {
    slabs.push({ cx, cy, w, h, a, z })
    const nx = Math.round(w / c), ny = Math.round(h / c), dx = w / nx, dy = h / ny
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = (i + 0.5) * dx - w / 2, y = (j + 0.5) * dy - h / 2
      list.push({
        p: new Vector3(cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a) - FLAT_CENTER - 0.2, z).multiplyScalar(k),
        q: new Quaternion().setFromEuler(new Euler(0, 0, a)), s: dx * k * 0.93, w: dx * k * 0.93, h: dy * k * 0.93, colour, o: first + Math.hypot(x, y),
      })
    }
  }
  // the works light the black blocks first; the three coloured ones keep their colours the longest
  HEAD_POS.forEach((b, i) => block(b.x, b.y, CUBE_SIZE[0], CUBE_SIZE[2], 0, 0.62 + b.level * 0.2, i === CENTRE ? PINK : FRONTS.includes(i) ? LIME : undefined, i === CENTRE || FRONTS.includes(i) ? 200 : i))
  block(0, 0, BAR_SIZE[0], BAR_SIZE[2], BAR_ANGLE, 0.2, undefined, 20)
  block(0, 0, BAR_SIZE[0], BAR_SIZE[2], -BAR_ANGLE, 0, undefined, 20)
  // the three coloured blocks stay as they are, and nothing hangs where a higher block covers it
  const under = (x: number, y: number, z: number) => slabs.some(b => {
    const dx = x - b.cx, dy = y - b.cy, u = dx * Math.cos(b.a) + dy * Math.sin(b.a), v = dy * Math.cos(b.a) - dx * Math.sin(b.a)
    return b.z > z + 0.01 && Math.abs(u) < b.w / 2 + c * 0.2 && Math.abs(v) < b.h / 2 + c * 0.2
  })
  for (const t of list) t.shut = !!t.colour || under(t.p.x / k, t.p.y / k + FLAT_CENTER + 0.2, t.p.z / k)
  return list.sort((a, b) => a.o - b.o)
}
const BUILD: Record<Shape, (n: number) => Place[]> = { globe, wall, k1n0: figure }

const VERT = /* glsl */ `
in vec3 core; // the corner of the block this point belongs to: -1 or 1 on each axis
in vec3 pa; in vec3 pb; in vec4 qa; in vec4 qb; in vec3 sa; in vec3 sb; // place, turn and size: from, to
in vec3 ca; in vec3 cb; in float asp; in vec4 pic; // colour from, to · layer of the picture, how much of it has come in, lift, a number of its own
uniform float uT, uTime, uDepth, uRound;
out vec2 vUv; out vec3 vN, vC; out float vFront, vFar; flat out float vLayer; out float vIn, vLift;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float t = clamp(uT * 1.6 - pic.w * .6, 0., 1.); t = t * t * (3. - 2. * t);
  vec3 size = mix(sa, sb, t); vec4 q = normalize(mix(qa, dot(qa, qb) < 0. ? -qb : qb, t));
  float r = min(uRound * size.z, min(size.x, size.y) * .2);
  vec3 half3 = vec3(size.xy * .5, uDepth * size.z * .5);
  vec3 p = core * (half3 - r) + normal * r;
  // a picture is cut to its block, never squeezed into it
  float ratio = size.x / size.y / asp;
  vUv = p.xy / size.xy * vec2(min(1., ratio), min(1., 1. / ratio)) + .5; vFront = normal.z;
  p *= 1. + pic.z * .09; p.z += pic.z * .5 * size.z;
  vec3 place = mix(pa, pb, t); place += normalize(place + vec3(0., 0., .001)) * sin(t * 3.14159) * (1.5 + pic.w * 3.);
  place += turn(q, vec3(0., 0., sin(uTime * .7 + pic.w * 40.) * .035 * size.z));
  vec4 world = modelMatrix * vec4(turn(q, p) + place, 1.), eye = viewMatrix * world;
  vN = normalize(mat3(modelMatrix) * turn(q, normal)); vC = mix(ca, cb, t); vLayer = pic.x; vIn = pic.y; vLift = pic.z; vFar = -eye.z;
  gl_Position = projectionMatrix * eye;
}`
const FRAG = /* glsl */ `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uPics; uniform vec2 uFog; uniform vec3 uDark;
in vec2 vUv; in vec3 vN, vC; in float vFront, vFar, vIn, vLift; flat in float vLayer;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  float light = .6 + .34 * max(dot(n, normalize(vec3(-.45, .8, .5))), 0.) + .12 * max(n.z, 0.);
  vec3 c = vC * light;
  float front = smoothstep(.55, .8, vFront);
  if (vLayer >= 0.) c = mix(c, texture(uPics, vec3(vUv, vLayer)).rgb, front * vIn);
  c += vec3(1., .96, .86) * .1 * (1. - front) * smoothstep(.05, .5, vFront); // the light on the rounded edge
  o = vec4(mix(c, uDark, smoothstep(uFog.x, uFog.y, vFar) * (1. - vLift * .6)), 1.);
}`

const CAM: Record<Shape, { near: number; far: number; start: number; fog: (d: number) => [number, number] }> = {
  globe: { near: 13.2, far: 52, start: 31.5, fog: d => [d - R * 0.75, d + R * 0.5] },
  wall: { near: 0, far: 0, start: 0, fog: () => [R * 0.92, R * 1.7] },
  k1n0: { near: 9, far: 52, start: 24, fog: d => [d + 6, d + 40] },
}

export class Room {
  private r: WebGLRenderer
  private scene = new Scene()
  private cam = new PerspectiveCamera(FOV, 1, 0.1, 140)
  private mesh!: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private uniforms = { uT: { value: 1 }, uTime: { value: 0 }, uDepth: { value: DEPTH }, uRound: { value: ROUND }, uPics: { value: null as DataArrayTexture | null }, uFog: { value: new Vector2(20, 40) }, uDark: { value: new Color().setRGB(15 / 255, 13 / 255, 10 / 255) } }
  private tex: DataArrayTexture | null = null
  private works: Hung[] = []
  private space: Space = {}
  private places: Place[] = []
  private order: number[] = [] // place → work, -1 for none
  private shape: Shape
  private raf = 0
  private last = 0
  private alive = true
  private moving = true // the slow turn by itself
  private yaw = 0; private pitch = 0; private vy = 0; private vp = 0; private zoom = 0.5; private zoomTo = 0.5; private fit = 1
  private lift: Float32Array = new Float32Array(0)
  private point: number | null = null
  private loading = new Set<number>() // the pictures here, and the ones already on the graphics card
  private sent = new Set<number>()
  private dirty = 0; private sentAt = 0
  private quiet = 0 // frames left to draw while nothing moves
  private offs: (() => void)[] = []
  private readonly cell: number

  constructor(private canvas: HTMLCanvasElement, private events: RoomEvents, private opt: { reduced: boolean; phone: boolean; shape: Shape; scrolls?: boolean }) {
    this.r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.r.setClearColor(new Color().setRGB(15 / 255, 13 / 255, 10 / 255, 'srgb-linear'), 1)
    this.r.outputColorSpace = 'srgb-linear' // the pictures go to the screen as they are
    this.r.setPixelRatio(Math.min(devicePixelRatio, opt.phone ? 2 : 2))
    this.shape = opt.shape
    this.moving = !opt.reduced
    this.cell = opt.phone ? 192 : 256
    this.build([], opt.shape, false)
    this.listen()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }
  /** How many pictures the room can show at once on this device; the page picks which (soon.ts) */
  get capacity() { return Math.min(this.opt.phone ? ROOM_FOR.phone : ROOM_FOR.wide, this.r.capabilities.isWebGL2 ? this.r.getContext().getParameter((this.r.getContext() as WebGL2RenderingContext).MAX_ARRAY_TEXTURE_LAYERS) as number : 0) }

  setWorks(works: Hung[], space: Space = {}) {
    this.works = works.slice(0, this.capacity)
    this.space = space
    const layers = this.works.length + (space.lights ?? 0)
    this.tex?.dispose()
    this.tex = null
    if (layers) {
      const c = this.cell, t = new DataArrayTexture(null, c, c, layers)
      t.format = RGBAFormat; t.type = UnsignedByteType; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true
      t.anisotropy = Math.min(4, this.r.capabilities.getMaxAnisotropy())
      // only its place on the graphics card: the pictures go there one by one, from the canvas they are drawn on (send)
      t.source.dataReady = false; t.needsUpdate = true
      this.r.initTexture(t)
      this.tex = t
    }
    this.uniforms.uPics.value = this.tex
    this.loading.clear(); this.sent.clear()
    this.build(this.works, this.shape, true)
    void this.load()
  }
  setShape(s: Shape) { if (s !== this.shape) { this.build(this.works, s, true); this.yaw = MathUtils.euclideanModulo(this.yaw + Math.PI, 2 * Math.PI) - Math.PI; if (s !== 'globe') this.home() } }
  /** One more, on a dark block near the visitor: it comes to light where it is, and nothing else moves. False when
   *  there is no dark block, or the room is still flying */
  light(h: Hung): boolean {
    const w = this.works.length, free = this.order.flatMap((k, i) => (k < 0 && !this.places[i].shut ? [i] : []))
    if (!this.tex || !free.length || w >= this.tex.image.depth || this.uniforms.uT.value < 1) return false
    this.mesh.updateMatrixWorld()
    const near = (i: number) => { const p = this.places[i].p.clone().applyMatrix4(this.mesh.matrixWorld); return this.shape === 'wall' ? -p.z - Math.abs(p.x) : p.z - Math.abs(p.y) * 0.6 - Math.abs(p.x) * 0.3 }
    const at = free.map(i => [i, near(i)]).sort((a, b) => b[1] - a[1])[Math.floor(Math.random() * Math.min(4, free.length))][0]
    this.works = [...this.works, h]; this.order[at] = w
    const g = this.mesh.geometry, c = new Color().setStyle(h.colour, 'srgb-linear')
    for (const name of ['ca', 'cb', 'pic', 'asp']) {
      const a = g.getAttribute(name) as InstancedBufferAttribute
      if (name === 'pic') { this.lift[at] = this.opt.reduced ? 0 : 2.6; a.setXYZ(at, w, 0, this.lift[at]) } else if (name === 'asp') a.setX(at, h.w / h.h); else a.setXYZ(at, c.r, c.g, c.b)
      a.needsUpdate = true
    }
    void this.load([w])
    this.wake()
    return true
  }
  /** Another order: the works change places */
  shuffle() { this.build(this.works, this.shape, true, true) }
  setMotion(on: boolean) { this.moving = on; this.wake() }
  zoomBy(d: number) { this.zoomTo = MathUtils.clamp(this.zoomTo + d, 0, 1); this.wake() }
  home() { this.zoomTo = 0.5; this.vy = this.vp = 0; this.back = true; this.wake() }
  private back = false
  /** Turns the room with the keyboard */
  nudge(x: number, y: number) { this.back = false; this.vy += x; this.vp += y; this.wake() }
  resize(w: number, h: number) {
    this.r.setSize(w, h, false)
    this.cam.aspect = w / h
    this.fit = Math.max(1, 0.98 / this.cam.aspect) // a narrow screen steps back until the whole shape is in
    this.wake()
  }
  private wake() { this.quiet = 40; if (!this.raf && this.alive && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame) } }

  private build(works: Hung[], shape: Shape, fly: boolean, mix = false) {
    const least = shape === 'k1n0' ? 100 : this.space.least ?? (this.opt.phone ? 96 : 132)
    const want = Math.max(least, Math.ceil(works.length * (this.space.dark ?? 1.12)))
    let next = BUILD[shape](want)
    for (let more = want; next.filter(p => !p.shut).length < works.length;) next = BUILD[shape]((more = Math.ceil(more * 1.15)))
    const n = next.length, old = this.places, r = seeded(n * 31 + works.length)
    // which work hangs where: the places keep their order, so the first works are in the middle; a few
    // dark blocks stay between them, for who comes next
    const line = works.map((_, i) => i)
    if (mix) for (let i = line.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[line[i], line[j]] = [line[j], line[i]] }
    else if (this.order.length) { const was = this.order.filter(i => i >= 0 && i < works.length); if (was.length === works.length && new Set(was).size === was.length) line.splice(0, line.length, ...was) }
    const order = Array<number>(n).fill(-1)
    for (let i = 0, k = 0, left = next.filter(p => !p.shut).length; k < line.length; i++) {
      if (next[i].shut) continue
      if (i < 5 || r() < Math.max((line.length - k) / left, line.length > 20 ? 0.55 : 0.7)) order[i] = line[k++]
      left--
    }

    // every block flies from where it is on the screen now: a work keeps its own block
    const from = Array<number>(n).fill(-1), used = new Set<number>()
    if (fly) {
      const where = new Map(this.order.map((w, i) => [w, i]))
      order.forEach((w, i) => { const o = w >= 0 ? where.get(w) : undefined; if (o !== undefined) { from[i] = o; used.add(o) } })
      let k = 0
      for (let i = 0; i < n; i++) if (from[i] < 0) { while (k < old.length && used.has(k)) k++; if (k < old.length) from[i] = k++ }
    }
    const g = this.box(), a = (size: number) => new Float32Array(n * size)
    const pa = a(3), pb = a(3), qa = a(4), qb = a(4), sa = a(3), sb = a(3), ca = a(3), cb = a(3), asp = a(1).fill(1), pic = a(4), c = new Color()
    const size = (p: Place, w: number): [number, number, number] => {
      if (p.w && p.h) return [p.w, p.h, p.s]
      const f = w >= 0 ? MathUtils.clamp(works[w].w / works[w].h, 0.58, 1.7) : 1, e = Math.min(1, 1.12 / Math.max(f, 1 / f) ** 0.5)
      return [p.s * Math.sqrt(f) * e, (p.s / Math.sqrt(f)) * e, p.s]
    }
    const paint = (p: Place, w: number, i: number) => c.setStyle(p.colour ?? (w >= 0 ? works[w].colour : shape === 'k1n0' ? INK : DARK[i % 3]), 'srgb-linear')
    const oldPic = this.mesh?.geometry.getAttribute('pic') as BufferAttribute | undefined
    for (let i = 0; i < n; i++) {
      const p = next[i], w = order[i], o = from[i] >= 0 ? old[from[i]] : null, ow = from[i] >= 0 ? this.order[from[i]] : -1
      if (w >= 0) asp[i] = works[w].w / works[w].h
      p.p.toArray(pb, i * 3); p.q.toArray(qb, i * 4); sb.set(size(p, w), i * 3); paint(p, w, i).toArray(cb, i * 3)
      if (o) { o.p.toArray(pa, i * 3); o.q.toArray(qa, i * 4); sa.set(size(o, ow < works.length ? ow : -1), i * 3); paint(o, ow < works.length ? ow : -1, i).toArray(ca, i * 3) }
      else { p.p.clone().multiplyScalar(fly ? 0.2 : 1).toArray(pa, i * 3); p.q.toArray(qa, i * 4); sa.set(fly ? [0.001, 0.001, 0.001] : size(p, w), i * 3); paint(p, w, i).toArray(ca, i * 3) }
      const kept = o && ow === w && w >= 0 && oldPic && this.loading.has(w) ? oldPic.getY(from[i]) : 0
      pic.set([w, kept, 0, r()], i * 4)
    }
    for (const [k, v, s] of [['pa', pa, 3], ['pb', pb, 3], ['qa', qa, 4], ['qb', qb, 4], ['sa', sa, 3], ['sb', sb, 3], ['ca', ca, 3], ['cb', cb, 3], ['asp', asp, 1], ['pic', pic, 4]] as const) g.setAttribute(k, new InstancedBufferAttribute(v, s))
    g.instanceCount = n
    g.boundingSphere = new Sphere(new Vector3(), 60)
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = g } else {
      this.mesh = new Mesh(g, new ShaderMaterial({ glslVersion: '300 es', vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms }))
      this.mesh.frustumCulled = false
      this.scene.add(this.mesh)
    }
    this.places = next; this.order = order; this.lift = new Float32Array(n)
    this.shape = shape
    this.uniforms.uT.value = fly && !this.opt.reduced ? 0 : 1
    this.hover(null)
    this.wake()
  }
  private box() {
    const b = new RoundedBoxGeometry(1, 1, 1, 3, 0.2), g = new InstancedBufferGeometry(), p = b.getAttribute('position'), nr = b.getAttribute('normal')
    const core = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) core.set([Math.sign(p.getX(i) - nr.getX(i) * 0.2), Math.sign(p.getY(i) - nr.getY(i) * 0.2), Math.sign(p.getZ(i) - nr.getZ(i) * 0.2)], i * 3)
    g.setAttribute('position', p); g.setAttribute('normal', nr); g.setAttribute('core', new BufferAttribute(core, 3))
    if (b.index) g.setIndex(b.index)
    return g
  }

  // ── the pictures: a few at a time, from the middle of the room outwards ──
  private async load(only?: number[]) {
    const tex = this.tex, works = this.works, c = this.cell
    if (!tex) return
    const pen = Object.assign(document.createElement('canvas'), { width: c, height: c }).getContext('2d')!
    const queue = only ?? this.order.filter(i => i >= 0)
    let since = performance.now()
    const picture = async ({ src = '', draw }: Hung): Promise<(g: CanvasRenderingContext2D, size: number) => void> => {
      if (draw) return draw()
      const img = new Image()
      img.decoding = 'async'; img.src = src
      await img.decode()
      return (g, size) => g.drawImage(img, 0, 0, size, size)
    }
    const one = async () => {
      for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
        let put
        try { put = await picture(works[i]) } catch { continue } // the block keeps the colour of its work
        // drawing takes the page's own time: a few in each frame, so that the room never stops
        while (performance.now() - since > 7 && this.alive && tex === this.tex) { await new Promise(r => setTimeout(r, 16)); since = performance.now() }
        if (!this.alive || tex !== this.tex) return
        pen.setTransform(1, 0, 0, -1, 0, c); pen.imageSmoothingQuality = 'high'
        try { put(pen, c) } catch { continue }
        this.send(tex, i, pen.canvas)
        this.loading.add(i); this.dirty++
        this.wake()
      }
    }
    await Promise.all(Array.from({ length: 6 }, one))
  }

  /** A picture goes to its layer from the canvas itself. Read back into the memory of the page first, each would make
   *  the page wait for the graphics card, and all of them would take 130 MB there */
  private send(tex: DataArrayTexture, layer: number, from: HTMLCanvasElement) {
    const gl = this.r.getContext() as WebGL2RenderingContext
    this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, this.onCard(tex))
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, from.width, from.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, from)
  }
  private onCard = (tex: DataArrayTexture) => (this.r.properties.get(tex) as { __webglTexture: WebGLTexture }).__webglTexture
  /** The smaller sizes of the pictures that came since the last time; only then are they shown */
  private finish(tex: DataArrayTexture) {
    const gl = this.r.getContext() as WebGL2RenderingContext
    this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, this.onCard(tex))
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    for (const w of this.loading) this.sent.add(w)
    this.dirty = 0
  }

  // ── moving ──
  private matrix = new Matrix4()
  private frame = (now: number) => {
    this.raf = 0
    if (!this.alive) return
    const dt = Math.min(0.05, (now - this.last) / 1000), still = this.opt.reduced
    this.last = now
    const u = this.uniforms, cam = CAM[this.shape]
    if (u.uT.value < 1) { u.uT.value = Math.min(1, u.uT.value + dt / 1.7); this.quiet = 10 }
    if (this.moving) u.uTime.value += dt
    if (this.dirty && this.tex && (this.dirty > 23 || now - this.sentAt > 220)) { this.finish(this.tex); this.sentAt = now; this.quiet = 40 }

    if (this.back) {
      this.yaw += (0 - this.yaw) * Math.min(1, dt * 5); this.pitch += (0 - this.pitch) * Math.min(1, dt * 5)
      if (Math.abs(this.yaw) + Math.abs(this.pitch) < 0.002) this.back = false; else this.quiet = 5
    }
    const idle = this.moving && !this.drag && this.point === null && !this.back
    this.yaw += this.vy * dt * 60 + (idle ? (this.shape === 'k1n0' ? Math.cos(u.uTime.value * 0.32) * 0.0011 : 0.00085) * dt * 60 : 0)
    this.pitch = MathUtils.clamp(this.pitch + this.vp * dt * 60, -1.1, 1.1)
    if (this.shape === 'k1n0') { this.yaw = MathUtils.clamp(this.yaw, -0.95, 0.95); if (!this.drag) { this.yaw *= 1 - 0.35 * dt; this.pitch *= 1 - 0.8 * dt } }
    const slow = Math.pow(still ? 0.6 : 0.93, dt * 60)
    this.vy *= slow; this.vp *= slow
    if (Math.abs(this.vy) + Math.abs(this.vp) > 0.0002) this.quiet = 5
    const dz = this.zoomTo - this.zoom
    if (Math.abs(dz) > 0.0005) { this.zoom += dz * (still ? 1 : Math.min(1, dt * 7)); this.quiet = 5 }

    this.mesh.rotation.set(this.pitch, this.yaw, 0, 'XYZ')
    if (this.shape === 'wall') { this.cam.position.set(0, 0, 0); this.cam.fov = MathUtils.lerp(96, 34, this.zoom) * (this.cam.aspect < 0.8 ? 1.12 : 1); u.uFog.value.set(...cam.fog(0)) } else {
      const z = this.zoom < 0.5 ? MathUtils.lerp(cam.far, cam.start, this.zoom * 2) : MathUtils.lerp(cam.start, cam.near, this.zoom * 2 - 1)
      const d = z * (this.zoom < 0.5 ? this.fit : MathUtils.lerp(this.fit, 1, this.zoom * 2 - 1))
      this.cam.position.set(0, 0, d); this.cam.fov = FOV; u.uFog.value.set(...cam.fog(d))
    }
    this.cam.updateProjectionMatrix()

    // the lift of the block under the pointer, and the pictures coming in
    const pic = this.mesh.geometry.getAttribute('pic') as InstancedBufferAttribute
    let changed = false
    for (let i = 0; i < this.order.length; i++) {
      const to = i === this.point ? 1 : 0, v = this.lift[i]
      if (v !== to) { this.lift[i] = Math.abs(to - v) < 0.01 ? to : v + (to - v) * Math.min(1, dt * 11); pic.setZ(i, this.lift[i]); changed = true }
      const w = this.order[i]
      if (w >= 0 && pic.getY(i) < 1 && this.sent.has(w)) { pic.setY(i, Math.min(1, pic.getY(i) + (still ? 1 : dt * 2.4))); changed = true }
    }
    if (changed) { pic.needsUpdate = true; this.quiet = Math.max(this.quiet, 5) }
    this.r.render(this.scene, this.cam)
    if (this.moving || this.quiet-- > 0) { if (!document.hidden) this.raf = requestAnimationFrame(this.frame) }
  }

  // ── the pointer ──
  private drag: { x: number; y: number; far: number; t: number } | null = null
  private touches = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private v4 = new Vector4()
  /** The place under a point of the canvas: the nearest front that holds it */
  private hit(x: number, y: number): number | null {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    this.mesh.updateMatrixWorld(); this.cam.updateMatrixWorld()
    const m = this.matrix.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).multiply(this.mesh.matrixWorld)
    const size = this.mesh.geometry.getAttribute('sb'), corner = new Vector3()
    let best: number | null = null, depth = Infinity
    for (let i = 0; i < this.places.length; i++) {
      const { p, q } = this.places[i], sx = size.getX(i) / 2, sy = size.getY(i) / 2, sz = (size.getZ(i) * DEPTH) / 2, pts: [number, number][] = []
      let z = 0
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        corner.set(a * sx, b * sy, sz).applyQuaternion(q).add(p)
        const v = this.v4.set(corner.x, corner.y, corner.z, 1).applyMatrix4(m)
        if (v.w <= 0.1) { pts.length = 0; break }
        pts.push([(v.x / v.w * 0.5 + 0.5) * w, (0.5 - v.y / v.w * 0.5) * h]); z += v.w / 4
      }
      if (pts.length < 4 || z >= depth) continue
      // seen from the front (turned the other way it is the back of a block), and the point is inside it
      let inside = true
      for (let k = 0; k < 4 && inside; k++) { const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % 4]; inside = (bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0 }
      if (inside) { best = i; depth = z }
    }
    // on the globe, what is behind the horizon is not in reach
    // and an empty block hides what is behind it
    return best !== null && (this.order[best] < 0 || (this.shape === 'globe' && depth > this.cam.position.z)) ? null : best
  }
  private hover(i: number | null, x = 0, y = 0) {
    if (i !== this.point) { this.point = i; this.wake() }
    this.canvas.style.cursor = i !== null ? 'pointer' : this.drag ? 'grabbing' : 'grab'
    this.events.onPoint(i === null ? null : this.order[i], x, y)
  }
  private listen() {
    const c = this.canvas
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Document, type: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => { t.addEventListener(type, f as EventListener, o); this.offs.push(() => t.removeEventListener(type, f as EventListener, o)) }
    const at = (e: PointerEvent | WheelEvent) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
    const gap = () => { const [a, b] = [...this.touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    on(c, 'pointerdown', (e: PointerEvent) => {
      if (e.button) return
      const p = at(e)
      try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ }
      this.touches.set(e.pointerId, p); this.back = false
      if (this.touches.size === 2) { this.pinch = gap(); this.drag = null; return }
      this.drag = { ...p, far: 0, t: performance.now() }; this.vy = this.vp = 0
    })
    on(c, 'pointermove', (e: PointerEvent) => {
      const p = at(e), was = this.touches.get(e.pointerId)
      if (was) this.touches.set(e.pointerId, p)
      if (this.touches.size === 2) { const g = gap(); this.zoomBy((g - this.pinch) / 420); this.pinch = g; return }
      if (this.drag && was) {
        const dx = p.x - was.x, dy = p.y - was.y
        this.drag.far += Math.abs(dx) + Math.abs(dy)
        if (this.drag.far < 6) return
        // the block follows the finger: one radian is worth more pixels the nearer it is
        const k = this.shape === 'wall' ? -MathUtils.degToRad(this.cam.fov) / c.clientHeight : 1 / (c.clientHeight * (this.shape === 'globe' ? 0.36 : 0.7)) * (1.35 - this.zoom * 0.7)
        this.yaw += dx * k; this.pitch = MathUtils.clamp(this.pitch + dy * k, -1.1, 1.1); this.vy = dx * k * 0.7; this.vp = dy * k * 0.7
        this.hover(null); this.wake()
      } else if (e.pointerType === 'mouse' && this.uniforms.uT.value === 1) this.hover(this.hit(p.x, p.y), p.x, p.y)
    })
    const up = (e: PointerEvent) => {
      const d = this.drag, p = at(e)
      this.touches.delete(e.pointerId)
      this.drag = null
      if (d && e.type === 'pointerup' && d.far < 6) { const i = this.hit(p.x, p.y); if (i !== null) { this.hover(null); this.events.onOpen(this.order[i]); return } }
      if (performance.now() - (d?.t ?? 0) > 60 && d && d.far >= 6 && this.opt.reduced) this.vy = this.vp = 0
      if (e.pointerType === 'mouse') this.hover(this.hit(p.x, p.y), p.x, p.y); else this.hover(null)
    }
    on(c, 'pointerup', up); on(c, 'pointercancel', up)
    on(c, 'pointerleave', () => { if (!this.drag) this.hover(null) })
    if (!this.opt.scrolls) on(c, 'wheel', (e: WheelEvent) => { e.preventDefault(); this.back = false; this.zoomBy(-MathUtils.clamp(e.deltaY * (e.deltaMode ? 24 : 1), -140, 140) / 1500 * (e.ctrlKey ? 4 : 1)) }, { passive: false })
    on(document, 'visibilitychange', () => this.wake())
  }
  dispose() {
    this.alive = false
    cancelAnimationFrame(this.raf)
    this.offs.forEach(f => f())
    this.tex?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.r.dispose(); this.r.forceContextLoss()
  }
}

/** null when this browser cannot draw it: the page shows the works as a list */
export function createRoom(...a: ConstructorParameters<typeof Room>): Room | null {
  try { return new Room(...a) } catch { return null }
}
