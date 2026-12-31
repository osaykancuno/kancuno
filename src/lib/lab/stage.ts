// THE K.LAB landing as one 3D world: K1N0 stands in the middle of a field of 8,362 K1N0,
// every one with its own colours (the mint rules: background never ink, blocks never the
// background, each combination once). The page scrolls through stations; each station sets
// the camera and the state of the world, and the world eases from one to the next.
//
// The field is three InstancedMeshes (tiles, bars, cubes) moved in the vertex shader, so the
// CPU only updates uniforms. K1N0 in front is nine clay parts, moved on the CPU.
// Effects light and move K1N0, they never change its form: parts move as whole blocks.

import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, EdgesGeometry, Float32BufferAttribute,
  Fog, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial, LineSegments, MathUtils, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, PCFSoftShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
  PMREMGenerator, Raycaster, RepeatWrapping, RingGeometry, Scene, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { clayBox } from './clay'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { BAR_ANGLE, BAR_SIZE, BAR_Y, CUBE_SIZE, FLAT_CENTER, HEAD_POS, LEVEL } from '@/lib/world/figure'
import { under } from '@/lib/world/under'
import { K1N0, MAX_SUPPLY } from './onchain'

export const STATIONS = ['hero', 'manifesto', 'what', 'tools', 'framework', 'gallery', 'mint', 'how'] as const
export type Station = (typeof STATIONS)[number]
const TRICKS = ['editor', 'pixel', 'animate', 'svg', 'mask', 'wrap', 'echo', 'aura', 'canvas', 'focus'] as const
export type Trick = (typeof TRICKS)[number]

const INK = 1
const CENTRE = 3 // head cube indexes: 0 1 back · 2 3 4 middle · 5 6 front
const FRONTS = [5, 6]
const FS = 0.42 // field figure scale
const SP = 1.9 // field spacing
const CLEAR = 7.8 // a square around K1N0 with no field figures: the cameras look over the field, never through it
const zOf = (y: number) => -(y - FLAT_CENTER)

// One look per station. shift > 0 puts K1N0 on the right of the screen (the text is on the left).
interface Look {
  cam: [number, number, number]; at: [number, number, number]; shift: number; fog: [number, number]
  dim: number; drain: number; wave: number; explode: number; pads: number; grid: number; spin: number; cycle: number
  pool: number // the light on the floor under K1N0, so its black blocks stand out from the dark
}
const L = (p: Partial<Look> & Pick<Look, 'cam' | 'at' | 'shift' | 'fog'>): Look =>
  ({ dim: 0, drain: 0, wave: 0.4, explode: 0, pads: 0, grid: 0, spin: 0, cycle: 0, pool: 1, ...p })
const LOOKS: Record<Station, Look> = {
  hero: L({ cam: [4.14, 8.56, 13.8], at: [0, 1.0, 0], shift: 0.44, fog: [19, 86], wave: 1, spin: 0.12 }),
  manifesto: L({ cam: [-9.66, 7.18, 9.11], at: [0, 0.85, 0], shift: -0.36, fog: [10, 41], dim: 1, wave: 0.3 }),
  what: L({ cam: [8.28, 7.18, 10.21], at: [0, 0.7, 0], shift: 0.36, fog: [17, 66], dim: 0.45, wave: 0.45, pool: 0.6 }),
  tools: L({ cam: [-7.45, 11.87, 11.87], at: [0, 0.3, 0], shift: -0.36, fog: [19, 80], dim: 0.55, wave: 0.25, pads: 1 }),
  framework: L({ cam: [9.66, 9.11, 11.32], at: [0, 1.8, 0], shift: 0.36, fog: [17, 63], dim: 0.8, wave: 0, explode: 1, grid: 1, pool: 0.6 }),
  gallery: L({ cam: [0, 72, 0.04], at: [0, 0, 0], shift: -0.36, fog: [70, 170], wave: 0.15 }),
  mint: L({ cam: [7.6, 7.3, 11.9], at: [0, 0.85, 0], shift: 0.36, fog: [14, 58], drain: 0.985, wave: 0.35, cycle: 1 }),
  how: L({ cam: [-4.2, 18, 24], at: [0, 0, 0], shift: -0.36, fog: [26, 110], wave: 1.4, spin: 0.2 }),
}

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A valid K1N0 colour combination: background never ink, the three blocks never the background */
function combo(r: () => number): [number, number, number, number] {
  let bg = Math.floor(r() * 16)
  if (bg === INK) bg = 4
  const pick = () => { let c = Math.floor(r() * 16); while (c === bg) c = Math.floor(r() * 16); return c }
  return [bg, pick(), pick(), pick()]
}

// The parts of one K1N0 in its own space: [geometry kind, matrix]
type Part = { kind: 'bar' | 'cube'; i: number; m: Matrix4; pos: Vector3; rotY: number }
function figureParts(): Part[] {
  const o = new Object3D()
  const out: Part[] = []
  ;[BAR_ANGLE, -BAR_ANGLE].forEach((a, i) => {
    o.position.set(0, BAR_Y, zOf(0)); o.rotation.set(0, a, 0); o.updateMatrix()
    out.push({ kind: 'bar', i, m: o.matrix.clone(), pos: o.position.clone(), rotY: a })
  })
  HEAD_POS.forEach((h, i) => {
    o.position.set(h.x, LEVEL[h.level], zOf(h.y)); o.rotation.set(0, 0, 0); o.updateMatrix()
    out.push({ kind: 'cube', i, m: o.matrix.clone(), pos: o.position.clone(), rotY: 0 })
  })
  return out
}

// Field shader: whole figures rise and fall (a wave and the pointer), the spotlight of the
// manifesto, and the colours draining away in the mint station. Parts never deform.
const FIELD_VERT_HEAD = /* glsl */ `
attribute vec4 aFig;
uniform float uTime; uniform float uWave; uniform vec3 uPtr; uniform float uSpot;
varying float vLit; varying float vHash;
`
const FIELD_VERT = /* glsl */ `
#include <begin_vertex>
float w = sin(aFig.x * 0.16 + uTime * 0.7) * cos(aFig.y * 0.13 + uTime * 0.55);
float d = distance(aFig.xy, uPtr.xy);
float lift = uWave * (w * 0.55 + 0.55) + uPtr.z * (1.0 - smoothstep(0.0, 5.5, d)) * 1.25;
transformed.y += lift / ${FS.toFixed(2)};
vLit = 1.0 - smoothstep(uSpot * 0.35, uSpot, d);
vHash = aFig.z;
`
const FIELD_FRAG_HEAD = /* glsl */ `
uniform float uDim; uniform float uDrain;
varying float vLit; varying float vHash;
`
const FIELD_FRAG = /* glsl */ `
#include <color_fragment>
vec3 kInk = vec3(0.0052, 0.0042, 0.0031);
diffuseColor.rgb = mix(kInk, diffuseColor.rgb, step(uDrain, vHash));
diffuseColor.rgb = mix(diffuseColor.rgb, kInk * 0.6, uDim * (1.0 - vLit));
`

/** A pool of warm light, fading out to nothing before the first K1N0 of the field */
function poolLight(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  grad.addColorStop(0, 'rgb(176, 138, 62)')
  grad.addColorStop(0.3, 'rgb(136, 104, 44)')
  grad.addColorStop(0.62, 'rgb(54, 40, 16)')
  grad.addColorStop(1, 'rgb(0, 0, 0)')
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function stripes(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#0f0d0a'; g.fillRect(0, 0, 128, 128)
  g.strokeStyle = '#fbc500'; g.lineWidth = 14
  for (let x = -128; x < 256; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 128, 128); g.stroke() }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

export interface StageOptions { mobile: boolean; reduced: boolean }

export class LabStage {
  private r: WebGLRenderer
  private scene = new Scene()
  private cam = new PerspectiveCamera(34, 1, 0.1, 400)
  private fog = new Fog(0x0f0d0a, 14, 62)
  private w = 1
  private h = 1
  private mobile: boolean
  private reduced: boolean
  private motion = true
  private raf = 0
  private last = 0
  private t = 0
  private dirty = true
  private disposables: { dispose(): void }[] = []

  // inputs
  private s = 0 // scroll position in stations (fractional)
  private sub = 0 // progress inside the current station, 0..1
  private ptr = new Vector2(0, 0)
  private ptrOn = false
  private hover: Trick | null = null
  private demo: Trick | null = null
  private demoAt = 0
  onDemo: ((t: Trick | null) => void) | null = null

  // eased state
  private cur = { ...LOOKS.hero, shiftX: 0 }
  private camPos = new Vector3(...LOOKS.hero.cam)
  private camAt = new Vector3(...LOOKS.hero.at)
  private trick: Record<Trick, number> = Object.fromEntries(TRICKS.map(t => [t, 0])) as Record<Trick, number>
  private wire = 0
  private scan = 0
  private lift = 0
  private yaw = 0

  // world
  private fieldMats: MeshLambertMaterial[] = []
  private uniforms = {
    uTime: { value: 0 }, uWave: { value: 1 }, uPtr: { value: new Vector3(0, 0, 0) }, uSpot: { value: 3.2 },
    uDim: { value: 0 }, uDrain: { value: 0 },
  }
  private hero = new Group()
  private body = new Group()
  private parts: { mesh: Mesh; part: Part; off: Vector3; edge: LineSegments }[] = []
  private mats: { ink: MeshStandardMaterial; centre: MeshStandardMaterial; f1: MeshStandardMaterial; f2: MeshStandardMaterial }
  private colours: [number, number, number, number] = [4, 2, 15, 15] // THE K.LAB mark: cream, pink, lime, lime
  private shown = [new Color(), new Color(), new Color(), new Color()]
  private cycleAt = 0
  private cycleR = seeded(8362)
  private edgeMat = this.keep(new LineBasicMaterial({ color: 0xfbc500, transparent: true, opacity: 0 }))
  private stripeTex: CanvasTexture
  private scanMesh: Mesh
  private rings: Mesh[] = []
  private pads: Mesh[] = []
  private grid: LineSegments
  private pool: Mesh
  private key: DirectionalLight
  private ray = new Raycaster()
  private floorPlane = new Plane(new Vector3(0, 1, 0), 0)
  private hit = new Vector3()
  // scratch objects, reused every frame
  private _tp = new Vector3(); private _ta = new Vector3(); private _tb = new Vector3(); private _spot = new Vector3()
  private _want = new Vector3(); private _local = new Vector3(); private _toHero = new Matrix4(); private _c = new Color()

  constructor(canvas: HTMLCanvasElement, opts: StageOptions) {
    this.mobile = opts.mobile
    this.reduced = opts.reduced
    const r = new WebGLRenderer({ canvas, antialias: !opts.mobile, alpha: false, powerPreference: 'high-performance' })
    this.r = r
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.25 : 1.5))
    r.toneMapping = NeutralToneMapping
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFSoftShadowMap
    r.setClearColor(0x0f0d0a, 1)

    const scene = this.scene
    scene.background = new Color(0x0f0d0a)
    scene.fog = this.fog
    const pmrem = new PMREMGenerator(r)
    const room = new RoomEnvironment()
    scene.environment = pmrem.fromScene(room, 0.04).texture
    room.dispose()
    scene.environmentIntensity = 0.42
    pmrem.dispose()

    // One soft key light from the top left, as in the framework
    const hemi = new HemisphereLight(0xfff3d6, 0x2a2214, 1.0)
    const key = new DirectionalLight(0xfff8ec, 2.6)
    key.position.set(-7, 18, -4.9)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024) // the shadow frustum is only 16 units wide
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 })
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    this.key = key
    scene.add(hemi, key, key.target)

    const barGeo = this.keep(new RoundedBoxGeometry(BAR_SIZE[0], BAR_SIZE[1], BAR_SIZE[2], 3, 0.1))
    const cubeGeo = this.keep(new RoundedBoxGeometry(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 3, 0.085))

    this.buildField(opts.mobile ? 2400 : MAX_SUPPLY)

    // K1N0 in front: clay parts and a wireframe ghost for the off-chain sketch
    const mat = (c: string) => this.keep(new MeshStandardMaterial({ color: c, roughness: 0.52, metalness: 0 }))
    this.mats = { ink: mat(K1N0[INK]), centre: mat(K1N0[2]), f1: mat(K1N0[15]), f2: mat(K1N0[15]) }
    this.colours.forEach((c, i) => this.shown[i].set(K1N0[c]))
    this.stripeTex = this.keep(stripes())
    // the sketch's lines: both sides of every rounded edge (as the pencil sheets draw a fillet)
    const barEdges = this.keep(new EdgesGeometry(this.keep(clayBox(BAR_SIZE[0], BAR_SIZE[1], BAR_SIZE[2], 0.1)), 20))
    const cubeEdges = this.keep(new EdgesGeometry(this.keep(clayBox(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 0.085)), 20))
    figureParts().forEach(part => {
      const m = part.kind === 'bar' ? this.mats.ink
        : part.i === CENTRE ? this.mats.centre : part.i === FRONTS[0] ? this.mats.f1 : part.i === FRONTS[1] ? this.mats.f2 : this.mats.ink
      const mesh = new Mesh(part.kind === 'bar' ? barGeo : cubeGeo, m)
      mesh.castShadow = mesh.receiveShadow = true
      if (part.kind === 'bar' && !part.i) under(mesh)
      const edge = new LineSegments(part.kind === 'bar' ? barEdges : cubeEdges, this.edgeMat)
      edge.visible = false
      mesh.add(edge)
      this.body.add(mesh)
      this.parts.push({ mesh, part, off: new Vector3(), edge })
    })
    // no tile under K1N0: it stands on the dark floor of the Lab, its own background never shows
    this.hero.add(this.body)
    scene.add(this.hero)

    // the floor under it is lit, never K1N0 itself: its colours stay exactly its own
    this.pool = new Mesh(this.keep(new PlaneGeometry(17, 17)), this.keep(new MeshBasicMaterial({ map: this.keep(poolLight()), transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })))
    this.pool.rotation.x = -Math.PI / 2
    this.pool.position.y = 0.004
    scene.add(this.pool)

    // The bridge: a ring of light passing up through K1N0, from sketch to chain
    const scanMat = this.keep(new MeshBasicMaterial({ color: 0xfbc500, transparent: true, opacity: 0, blending: AdditiveBlending, side: DoubleSide, depthWrite: false }))
    this.scanMesh = new Mesh(this.keep(new RingGeometry(2.3, 2.7, 64)), scanMat)
    this.scanMesh.rotation.x = -Math.PI / 2
    scene.add(this.scanMesh)

    // Aura: two rings around K1N0
    ;[3.0, 3.5].forEach((rad, i) => {
      const ring = new Mesh(this.keep(new TorusGeometry(rad, 0.035, 8, 96)), this.keep(new MeshBasicMaterial({ color: i ? 0xfc98ca : 0xfbc500, transparent: true, opacity: 0, depthWrite: false })))
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.9 + i * 0.25
      this.rings.push(ring)
      scene.add(ring)
    })

    // Tools: pads on the floor around K1N0, one per live tool
    TRICKS.forEach((_, i) => {
      const a = (i / TRICKS.length) * Math.PI * 2 + Math.PI / 8
      const pad = new Mesh(this.keep(new RingGeometry(0.34, 0.46, 40)), this.keep(new MeshBasicMaterial({ color: 0xfbc500, transparent: true, opacity: 0, depthWrite: false })))
      pad.rotation.x = -Math.PI / 2
      pad.position.set(Math.cos(a) * 3.9, 0.03, Math.sin(a) * 3.9)
      this.pads.push(pad)
      scene.add(pad)
    })

    // Framework: a blueprint grid on the floor
    const pts: number[] = []
    for (let i = -10; i <= 10; i++) pts.push(i, 0.012, -10, i, 0.012, 10, -10, 0.012, i, 10, 0.012, i)
    const gridGeo = this.keep(new BufferGeometry())
    gridGeo.setAttribute('position', new Float32BufferAttribute(pts, 3))
    this.grid = new LineSegments(gridGeo, this.keep(new LineBasicMaterial({ color: 0xfbc500, transparent: true, opacity: 0, depthWrite: false })))
    scene.add(this.grid)

    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  private keep<T extends { dispose(): void }>(x: T): T { this.disposables.push(x); return x }

  private buildField(n: number) {
    // Grid cells from K1N0 outwards, nearest first, so the 8,362 fill a disc around it
    const cells: [number, number, number][] = []
    const R = Math.ceil(Math.sqrt((n * SP * SP) / Math.PI) / SP) + 3
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const x = i * SP, z = j * SP, d = Math.hypot(x, z)
      if (d > CLEAR) cells.push([x, z, d])
    }
    cells.sort((a, b) => a[2] - b[2])
    cells.length = Math.min(n, cells.length)
    const count = cells.length

    const parts = figureParts()
    const geos = {
      // clay blocks, never sharp: rounded edges at field cost (clay.ts)
      tile: this.keep(clayBox(3.4, 0.14, 3.4, 0.05)),
      bar: this.keep(clayBox(BAR_SIZE[0], BAR_SIZE[1], BAR_SIZE[2], 0.1)),
      cube: this.keep(clayBox(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 0.085)),
    }
    const make = (geo: BufferGeometry, per: number) => {
      const m = this.keep(new MeshLambertMaterial({ color: 0xffffff }))
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, this.uniforms)
        sh.vertexShader = FIELD_VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', FIELD_VERT)
        sh.fragmentShader = FIELD_FRAG_HEAD + sh.fragmentShader.replace('#include <color_fragment>', FIELD_FRAG)
      }
      this.fieldMats.push(m)
      const mesh = new InstancedMesh(geo, m, count * per)
      mesh.frustumCulled = false
      return mesh
    }
    const tiles = make(geos.tile, 1)
    const bars = make(geos.bar, 2)
    const cubes = make(geos.cube, 7)
    const aT = new Float32Array(count * 4), aB = new Float32Array(count * 8), aC = new Float32Array(count * 28)
    const r = seeded(8362)
    const used = new Set<string>()
    const F = new Matrix4(), M = new Matrix4(), o = new Object3D(), c = new Color()
    let b = 0, k = 0
    for (let f = 0; f < count; f++) {
      const [x, z] = cells[f]
      let cc = combo(r)
      for (let tries = 0; used.has(cc.join('.')) && tries < 6; tries++) cc = combo(r)
      used.add(cc.join('.'))
      const hash = r()
      o.position.set(x, 0, z); o.rotation.set(0, (r() - 0.5) * 0.7, 0); o.scale.setScalar(FS); o.updateMatrix()
      F.copy(o.matrix)
      const put = (arr: Float32Array, i: number) => { arr[i * 4] = x; arr[i * 4 + 1] = z; arr[i * 4 + 2] = hash; arr[i * 4 + 3] = 0 }
      M.makeTranslation(0, -0.07, 0).premultiply(F)
      tiles.setMatrixAt(f, M); tiles.setColorAt(f, c.set(K1N0[cc[0]])); put(aT, f)
      for (const p of parts) {
        M.copy(F).multiply(p.m)
        if (p.kind === 'bar') { bars.setMatrixAt(b, M); bars.setColorAt(b, c.set(K1N0[INK])); put(aB, b); b++ }
        else {
          const ci = p.i === CENTRE ? cc[1] : p.i === FRONTS[0] ? cc[2] : p.i === FRONTS[1] ? cc[3] : INK
          cubes.setMatrixAt(k, M); cubes.setColorAt(k, c.set(K1N0[ci])); put(aC, k); k++
        }
      }
    }
    tiles.geometry.setAttribute('aFig', new InstancedBufferAttribute(aT, 4))
    bars.geometry.setAttribute('aFig', new InstancedBufferAttribute(aB, 4))
    cubes.geometry.setAttribute('aFig', new InstancedBufferAttribute(aC, 4))
    tiles.receiveShadow = true
    this.scene.add(tiles, bars, cubes)
    this.disposables.push(tiles, bars, cubes)
  }

  // ── inputs ──
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h)
    this.r.setSize(this.w, this.h, false)
    this.cam.aspect = this.w / this.h
    // narrow screens: a wider lens rather than a farther camera, which would enter the field
    this.cam.fov = this.w / this.h < 0.8 ? 50 : this.w / this.h < 1.2 ? 42 : 34
    this.cam.updateProjectionMatrix()
    this.dirty = true
  }
  setScroll(s: number, sub: number) { if (s !== this.s || sub !== this.sub) { this.s = s; this.sub = sub; this.dirty = true } }
  setPointer(x: number, y: number, on: boolean) { this.ptr.set(x, y); this.ptrOn = on; this.dirty = true }
  setHover(t: Trick | null) { this.hover = t; this.dirty = true }
  setMotion(on: boolean) { this.motion = on; this.dirty = true }
  setReduced(on: boolean) { this.reduced = on; this.dirty = true }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.disposables.forEach(d => d.dispose())
    this.scene.environment?.dispose()
    this.key.shadow.dispose()
    this.r.dispose()
    this.r.forceContextLoss()
  }

  // ── frame ──
  private loop(now: number) {
    this.raf = requestAnimationFrame(this.loop)
    if (document.hidden) { this.last = now; return }
    // phones: 30 frames a second is enough, and kinder to the battery; fast screens (120 Hz and up): half of them
    if (now - this.last < (this.mobile ? 32 : 10.5)) return
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000)
    this.last = now
    const live = this.motion && !this.reduced
    if (!live && !this.dirty) return
    this.dirty = false
    if (live) this.t += dt
    this.update(dt, live)
    this.r.render(this.scene, this.cam)
  }

  private weights(): number[] {
    return STATIONS.map((_, i) => Math.max(0, 1 - Math.abs(this.s - i)))
  }

  private update(dt: number, live: boolean) {
    const t = this.t
    const ease = live ? 1 - Math.exp(-dt * 3.2) : 1 // camera flights only with motion
    const fast = live ? 1 - Math.exp(-dt * 6) : 1
    const W = this.weights()
    const mix = (f: (l: Look) => number) => STATIONS.reduce((a, st, i) => a + W[i] * f(LOOKS[st]), 0)
    const cur = this.cur
    const target = {
      dim: mix(l => l.dim), drain: mix(l => l.drain), wave: mix(l => l.wave), explode: mix(l => l.explode),
      pads: mix(l => l.pads), grid: mix(l => l.grid), spin: mix(l => l.spin), cycle: mix(l => l.cycle), pool: mix(l => l.pool),
      shift: this.mobile ? 0 : mix(l => l.shift), fogN: mix(l => l.fog[0]), fogF: mix(l => l.fog[1]),
    }
    cur.dim += (target.dim - cur.dim) * ease
    cur.drain += (target.drain - cur.drain) * ease
    cur.wave += (target.wave - cur.wave) * ease
    cur.explode += (target.explode - cur.explode) * ease
    cur.pads += (target.pads - cur.pads) * fast
    cur.grid += (target.grid - cur.grid) * ease
    cur.pool += (target.pool - cur.pool) * ease
    cur.spin = target.spin
    cur.cycle = target.cycle
    cur.shiftX += (target.shift - cur.shiftX) * ease
    this.fog.near += (target.fogN - this.fog.near) * ease
    this.fog.far += (target.fogF - this.fog.far) * ease

    // camera: blend the two stations around the scroll position
    const i0 = Math.max(0, Math.min(STATIONS.length - 1, Math.floor(this.s)))
    const i1 = Math.min(STATIONS.length - 1, i0 + 1)
    const f = MathUtils.smoothstep(this.s - i0, 0, 1)
    const a = LOOKS[STATIONS[i0]], b = LOOKS[STATIONS[i1]]
    const tp = this._tp.fromArray(a.cam).lerp(this._tb.fromArray(b.cam), f)
    const ta = this._ta.fromArray(a.at).lerp(this._tb.fromArray(b.at), f)
    // the pointer sways the camera a little, like leaning in
    if (live && this.ptrOn) { tp.x += this.ptr.x * 0.6; tp.y += this.ptr.y * 0.35 }
    this.camPos.lerp(tp, ease)
    this.camAt.lerp(ta, ease)
    this.cam.position.copy(this.camPos)
    this.cam.up.set(0, 1, 0)
    this.cam.lookAt(this.camAt)
    // phones: the panels sit low, so K1N0 is framed in the upper part of the screen
    this.cam.setViewOffset(this.w, this.h, -cur.shiftX * this.w * 0.5, this.mobile ? this.h * 0.24 : 0, this.w, this.h)
    this.cam.updateMatrixWorld()

    // pointer on the floor
    this.ray.setFromCamera(this.ptr, this.cam)
    const onFloor = this.ptrOn && !!this.ray.ray.intersectPlane(this.floorPlane, this.hit)
    this.lift += ((onFloor ? 1 : 0) - this.lift) * fast
    // without a pointer the manifesto's light wanders by itself
    const spot = onFloor ? this._spot.copy(this.hit) : this._spot.set(Math.sin(t * 0.4) * 4, 0, Math.cos(t * 0.31) * 4)

    const u = this.uniforms
    u.uTime.value = t
    u.uWave.value = live ? cur.wave : 0
    u.uPtr.value.set(spot.x, spot.z, onFloor ? this.lift : 0)
    u.uSpot.value = 3.4
    u.uDim.value = cur.dim
    u.uDrain.value = cur.drain

    // tricks: the hovered tool, else a slow demo of each one while the tools station is in view
    const toolsW = W[STATIONS.indexOf('tools')]
    let demo: Trick | null = null
    if (!this.hover && toolsW > 0.6 && live) {
      if (t - this.demoAt > 2.6 || !this.demo) { this.demoAt = t; const n = this.demo ? (TRICKS.indexOf(this.demo) + 1) % TRICKS.length : 0; this.demo = TRICKS[n] }
      demo = this.demo
    } else if (this.demo && (this.hover || toolsW <= 0.6 || !live)) { this.demo = null }
    if (demo !== this.lastDemo) { this.lastDemo = demo; this.onDemo?.(demo) }
    const active = toolsW > 0.3 ? (this.hover ?? demo) : null
    for (const k of TRICKS) this.trick[k] += ((active === k ? 1 : 0) - this.trick[k]) * fast
    const tr = this.trick

    // the "what" station: sketch (wire) → bridge (scan) → chain (solid clay)
    const whatW = W[STATIONS.indexOf('what')]
    const phase = this.sub
    const wantWire = Math.max(whatW * (phase < 0.38 ? 1 : 0), tr.svg)
    this.wire += (wantWire - this.wire) * fast
    this.scan += (whatW * (phase >= 0.38 && phase < 0.7 ? 1 : 0) - this.scan) * fast

    // K1N0 itself
    if (live) this.yaw += dt * cur.spin
    const pixelYaw = Math.round((this.yaw + t * 0.5) / (Math.PI / 4)) * (Math.PI / 4)
    const tiltX = this.ptrOn && live ? this.ptr.x * 0.28 : 0
    this.hero.rotation.y = MathUtils.lerp(this.yaw + tiltX, pixelYaw, tr.pixel)
    const flat = Math.max(tr.svg, tr.pixel) * 0.9
    this.body.scale.y = 1 - flat
    // K MASK: it gets up and looks at whoever is looking
    const face = Math.atan2(this.cam.position.x, this.cam.position.z)
    this.hero.rotation.order = 'YXZ'
    this.hero.rotation.y += (Math.atan2(Math.sin(face - this.hero.rotation.y), Math.cos(face - this.hero.rotation.y))) * tr.mask
    this.hero.rotation.x = tr.mask * 0.72
    this.hero.position.y = tr.mask * 1.7
    this.hero.updateMatrixWorld()
    const toHero = this._toHero.copy(this.hero.matrixWorld).invert()
    const local = onFloor ? this._local.copy(this.hit).applyMatrix4(toHero) : null
    for (const p of this.parts) {
      const { part, mesh, off, edge } = p
      const want = this._want.set(0, 0, 0)
      // exploded view: the head rises in its three steps, the bars part, like pencil sheet 03
      const e = cur.explode
      if (part.kind === 'cube') {
        const lvl = HEAD_POS[part.i].level
        want.set(part.pos.x * 0.55 * e, (1.5 + lvl * 0.9) * e, (part.pos.z - 0.4) * 0.5 * e)
        want.y += Math.sin(t * 3.2 + part.i * 0.85) * 0.32 * tr.animate * (live ? 1 : 0)
      } else {
        want.set(0, (part.i === 0 ? 0.75 : 0.25) * e, 0)
      }
      // K Motion: they also make way for the pointer
      if (tr.animate > 0.01 && local) {
        const dx = part.pos.x - local.x, dz = part.pos.z - local.z
        const d = Math.hypot(dx, dz)
        const push = Math.max(0, 1 - d / 2.4) * 1.1 * tr.animate
        if (d > 0.001) { want.x += (dx / d) * push; want.y += push * 0.5; want.z += (dz / d) * push }
      }
      off.lerp(want, live ? fast : 1)
      mesh.position.copy(part.pos).add(off)
      mesh.rotation.set(0, part.rotY, 0)
      edge.visible = this.wire > 0.02
    }

    // materials: wire ghost, wrap stripes, echo glow, colour cycles (editor, mint)
    const ghost = this.wire > 0.02
    const all = [this.mats.ink, this.mats.centre, this.mats.f1, this.mats.f2]
    for (const m of all) {
      if (m.transparent !== ghost) { m.transparent = ghost; m.depthWrite = !ghost; m.needsUpdate = true }
      m.opacity = 1 - this.wire * 0.88
    }
    this.edgeMat.opacity = this.wire
    const wrapped = tr.wrap > 0.5
    if ((this.mats.ink.map !== null) !== wrapped) {
      this.mats.ink.map = wrapped ? this.stripeTex : null
      this.mats.ink.color.set(wrapped ? 0xffffff : K1N0[INK])
      this.mats.ink.needsUpdate = true
    }
    if (wrapped) this.stripeTex.offset.x = live ? -t * 0.25 : 0
    // Kanvas: the black base turns white, ready to paint
    else this.mats.ink.color.set(K1N0[INK]).lerp(this._c.set(0xf6efe0), tr.canvas)

    if (live && (cur.cycle > 0.5 || tr.editor > 0.5) && t - this.cycleAt > (tr.editor > 0.5 ? 0.7 : 1.5)) {
      this.cycleAt = t
      const c = combo(this.cycleR)
      this.colours = tr.editor > 0.5 ? [this.colours[0], c[1], c[2], c[3]] : c
    } else if (cur.cycle < 0.5 && tr.editor < 0.5 && this.colours.join() !== '4,2,15,15') {
      this.colours = [4, 2, 15, 15]
    }
    // colours[0] is the background of a combination: K1N0 here stands on the Lab's floor, so only the blocks show
    ;[this.mats.centre, this.mats.f1, this.mats.f2].forEach((m, i) => {
      this.shown[i + 1].lerp(this._c.set(K1N0[this.colours[i + 1]]), live ? fast : 1)
      m.color.copy(this.shown[i + 1])
      // Image Wrap dresses the whole K1N0, its coloured blocks too
      if ((m.map !== null) !== wrapped) { m.map = wrapped ? this.stripeTex : null; m.needsUpdate = true }
      if (wrapped) m.color.set(0xffffff)
    })
    // echo: the three coloured blocks light one after another
    ;[this.mats.centre, this.mats.f1, this.mats.f2].forEach((m, i) => {
      const beat = Math.max(0, Math.sin(t * 3 - i * 1.6))
      m.emissive.copy(m.color).multiplyScalar(tr.echo * (0.25 + beat * 0.9) + tr.focus * (0.35 + 0.35 * Math.sin(t * 1.1))) // Fokus: all three breathe together
    })

    // the bridge scan, the aura rings, the tool pads, the blueprint grid
    const sm = this.scanMesh.material as MeshBasicMaterial
    sm.opacity = this.scan * 0.85
    this.scanMesh.position.y = ((t * 0.9) % 2.6) - 0.2
    this.rings.forEach((ring, i) => {
      ;(ring.material as MeshBasicMaterial).opacity = tr.aura * (i ? 0.6 : 0.9)
      ring.scale.setScalar(0.85 + tr.aura * 0.15 + Math.sin(t * 2 + i) * 0.02)
      ring.rotation.z = t * (i ? -0.4 : 0.3)
    })
    const lit = active ? TRICKS.indexOf(active) : -1
    this.pads.forEach((pad, i) => {
      ;(pad.material as MeshBasicMaterial).opacity = cur.pads * (i === lit ? 1 : 0.28)
      pad.scale.setScalar(i === lit ? 1.35 + Math.sin(t * 4) * 0.06 : 1)
    })
    ;(this.pool.material as MeshBasicMaterial).opacity = cur.pool
    ;(this.grid.material as LineBasicMaterial).opacity = cur.grid * 0.32

    this.key.target.updateMatrixWorld()
  }
  private lastDemo: Trick | null = null
}

/** null when the browser has no WebGL: the page then reads as a plain dark page */
export function createStage(canvas: HTMLCanvasElement, opts: StageOptions): LabStage | null {
  try { return new LabStage(canvas, opts) } catch { return null }
}
