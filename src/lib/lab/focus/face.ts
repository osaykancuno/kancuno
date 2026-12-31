// The face of K1N0, close up and in the dark: the stage of Fokus. Its centre block carries the name of the
// frequency, the two in front are the controls (play or pause, next). The three light up when a frequency
// plays; the four black ones move with it, each to its own band, low to high. Same clay, figure and colours
// as everywhere in the Lab: light and movement only, the form never changes.
// Browser-only: import it dynamically (three.js).
import {
  AmbientLight, CanvasTexture, Color, DirectionalLight, Fog, GridHelper, HemisphereLight, LinearMipmapLinearFilter, Material, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { BAR_ANGLE, BAR_SIZE, BAR_Y, BASE_CUBES, CUBE_SIZE, FLAT_CENTER, HEAD3D, LEVEL } from '../layout3d'
import { under } from '@/lib/world/under'

const INK = '#0f0d0a'
const LIT = [3, 5, 6] as const // centre, front left, front right
const z = (y: number) => -(y - FLAT_CENTER)
const AT = new Vector3(0, 0.35, z(1.78)) // the middle of the face
const VIEW = new Vector3(0, 11.4, 5.6).normalize() // from above, a little from the front: the tops are read easily
const WIDE = 4.15, TALL = 3.5 // what must always fit, in blocks
const BAR = 88, BAR_TALL = 132 // px at the top of the stage under the Lab's bar (and, on a phone, the title): the face sits below them

/** Where the three lit blocks are on the page, in CSS px of the canvas: the real buttons sit there */
export type Spots = { x: number; y: number; w: number; h: number }[]
export interface Tune { lines: string[]; colours: [centre: string, fronts: string, room: string] }

export class FaceScene {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(24, 1, 0.1, 80)
  private black: Mesh[] = []
  private lit: Mesh<RoundedBoxGeometry, MeshStandardMaterial>[] = []
  private labels: { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; canvas: HTMLCanvasElement; tex: CanvasTexture }[] = []
  private lamps: PointLight[] = []
  private room = new PointLight(0xffffff, 0, 30, 1.4)
  private want = [new Color(), new Color(), new Color()]
  private shown = [new Color(), new Color(), new Color()]
  private wantRoom = new Color()
  private tuneNow: Tune | null = null
  private playing = false
  private glow = 0
  private press = [0, 0, 0]
  private down = -1
  private hover = -1
  private ptr = { x: 0, y: 0 }
  private lean = { x: 0, y: 0 }
  private lifts = [0, 0, 0, 0]
  private raf = 0
  private last = performance.now()
  private still: boolean
  private font: string
  private corner = new Vector3()
  private top = BAR

  constructor(private canvas: HTMLCanvasElement, private bands: () => [number, number, number, number], private onSpots: (s: Spots) => void) {
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.font = getComputedStyle(document.documentElement).getPropertyValue('--font-archivo').trim() || 'sans-serif'
    const r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' }) // it stays open for hours
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = NeutralToneMapping
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFSoftShadowMap
    this.renderer = r
    const scene = this.scene, ink = new Color(INK)
    scene.background = ink
    scene.fog = new Fog(ink, 9, 19)

    const floor = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: 0x1a1712, roughness: 0.95 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    const grid = new GridHelper(60, 72, 0x4a4234, 0x4a4234)
    grid.position.y = 0.004
    Object.assign(grid.material as Material, { transparent: true, opacity: 0.35 })
    scene.add(floor, grid)

    const key = new DirectionalLight(0xfff3dc, 1.9) // a lamp left on at the far end of the studio
    key.position.set(-5, 12, -4)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 })
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.02
    const rim = new DirectionalLight(0xbfd4ff, 1.5)
    rim.position.set(6, 4, -8)
    this.room.position.set(0, 3.2, z(1.6))
    scene.add(new AmbientLight(0xffffff, 0.3), new HemisphereLight(0xfff3d6, 0x17130d, 0.9), key, rim, this.room)

    const clay = new MeshStandardMaterial({ color: 0x2a2620, roughness: 0.46 })
    const bar = new RoundedBoxGeometry(BAR_SIZE[0], BAR_SIZE[1], BAR_SIZE[2], 4, 0.1)
    const cube = new RoundedBoxGeometry(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 5, 0.085)
    for (const a of [BAR_ANGLE, -BAR_ANGLE]) {
      const m = new Mesh(bar, clay)
      m.position.set(0, BAR_Y, z(0)); m.rotation.y = a
      if (a > 0) under(m)
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    for (const i of BASE_CUBES) {
      const m = new Mesh(cube, clay)
      m.position.set(HEAD3D[i].x, LEVEL[HEAD3D[i].level], z(HEAD3D[i].y))
      m.castShadow = m.receiveShadow = true
      this.black.push(m); scene.add(m)
    }
    LIT.forEach((i, n) => {
      const m = new Mesh(cube, new MeshStandardMaterial({ color: 0x000000, roughness: 0.55 }))
      m.position.set(HEAD3D[i].x, LEVEL[HEAD3D[i].level], z(HEAD3D[i].y))
      m.castShadow = m.receiveShadow = true
      const lamp = new PointLight(0xffffff, 0, 5, 1.8)
      lamp.position.set(m.position.x * 1.15, m.position.y + 0.95, m.position.z + (n ? 0.35 : -0.5))
      this.lit.push(m); this.lamps.push(lamp); scene.add(m, lamp)
      // what the block says, a hair above its top face; the front row covers a little of the centre block
      const c = document.createElement('canvas'); c.width = c.height = 512
      const tex = new CanvasTexture(c)
      tex.colorSpace = SRGBColorSpace; tex.anisotropy = 8; tex.minFilter = LinearMipmapLinearFilter
      const deep = n ? 0.84 : 0.7
      const label = new Mesh(new PlaneGeometry(0.9, deep), new MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }))
      label.rotation.x = -Math.PI / 2
      label.position.set(0, CUBE_SIZE[1] / 2 + 0.004, n ? 0 : -0.11)
      m.add(label)
      this.labels.push({ mesh: label, canvas: c, tex })
    })
    void document.fonts?.load(`900 100px ${this.font}`).then(() => this.paint())
    this.resize()
    this.loop()
  }

  tune(t: Tune) {
    const first = !this.tuneNow
    this.tuneNow = t
    ;[t.colours[0], t.colours[1], t.colours[1]].forEach((c, i) => { this.want[i].set(c); if (first) this.shown[i].copy(this.want[i]) })
    this.wantRoom.set(t.colours[2])
    if (first) this.room.color.copy(this.wantRoom)
    this.paint()
  }
  play(on: boolean) { this.playing = on; this.paint() }
  /** a block held down (0 centre, 1 left, 2 right), or -1 */
  hold(i: number) { this.down = i; if (i >= 0) this.press[i] = 1 }
  point(i: number) { this.hover = i }
  pointer(x: number, y: number) { this.ptr.x = x; this.ptr.y = y }

  /** the words and signs on the blocks, in ink */
  private paint() {
    const t = this.tuneNow
    if (!t) return
    this.labels.forEach(({ canvas, tex }, n) => {
      const g = canvas.getContext('2d')!
      g.clearRect(0, 0, 512, 512)
      g.fillStyle = INK
      if (n === 0) {
        g.textAlign = 'center'; g.textBaseline = 'middle'
        ;(g as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch = 'semi-expanded'
        let size = 170
        const set = () => { g.font = `900 ${size}px ${this.font}` }
        for (set(); size > 60 && Math.max(...t.lines.map(l => g.measureText(l).width)) > 470; set()) size -= 4
        t.lines.forEach((l, i) => g.fillText(l, 256, 262 + (i - (t.lines.length - 1) / 2) * size * 1.12))
      } else if (n === 1 && this.playing) { for (const x of [158, 288]) { g.beginPath(); g.roundRect(x, 136, 66, 240, 14); g.fill() } } else {
        const x = n === 1 ? 172 : 128
        g.beginPath(); g.moveTo(x, 136); g.lineTo(x + 196, 256); g.lineTo(x, 376); g.closePath(); g.fill()
        if (n === 2) { g.beginPath(); g.roundRect(336, 136, 52, 240, 14); g.fill() }
      }
      tex.needsUpdate = true
    })
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.top = w < 720 ? BAR_TALL : BAR
    this.camera.setViewOffset(w, h, 0, -this.top / 2, w, h) // updates the projection too
    this.frame(0)
  }
  /** the face always fits, on a tall phone as on a wide screen */
  private frame(dt: number) {
    const k = dt ? 1 - Math.exp(-dt * 2.5) : 1
    this.lean.x += ((this.still ? 0 : this.ptr.x) - this.lean.x) * k
    this.lean.y += ((this.still ? 0 : this.ptr.y) - this.lean.y) * k
    const half = Math.tan((this.camera.fov * Math.PI) / 360)
    const d = Math.max(TALL / 2 / (half * (1 - this.top / Math.max(this.top * 2, this.canvas.clientHeight))), WIDE / 2 / (half * this.camera.aspect)) + 0.6
    this.camera.position.copy(AT).addScaledVector(VIEW, d)
    this.camera.position.x += this.lean.x * 0.55
    this.camera.position.z += this.lean.y * 0.3
    this.camera.lookAt(AT)
    this.camera.updateMatrixWorld()
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), t = now / 1000
    this.last = now
    this.glow += ((this.playing ? 1 : 0) - this.glow) * (1 - Math.exp(-dt * 2.2))
    const b = this.bands(), soft = 1 - Math.exp(-dt * 9), ease = 1 - Math.exp(-dt * 4)
    const body = (b[0] + b[1] + b[2]) / 3
    this.black.forEach((m, i) => {
      this.lifts[i] += ((this.still ? 0 : Math.min(0.11, Math.max(0, b[i] - 0.15) * 0.2)) - this.lifts[i]) * soft
      m.position.y = LEVEL[HEAD3D[BASE_CUBES[i]].level] + this.lifts[i]
    })
    const breath = this.still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.8)
    this.lit.forEach((m, i) => {
      this.press[i] += ((this.down === i ? 1 : 0) - this.press[i]) * (1 - Math.exp(-dt * 16))
      m.position.y = LEVEL[HEAD3D[LIT[i]].level] - this.press[i] * 0.16
      const c = this.shown[i].lerp(this.want[i], ease)
      // asleep they only breathe a little; awake they shine, and a touch more with the music
      // (awake, the light comes from inside: less of it from the lamps, so the colours stay exact)
      m.material.color.copy(c).multiplyScalar(1 - this.glow * 0.78)
      const on = this.glow * (0.62 + body * 0.22) + (1 - this.glow) * (0.03 + breath * 0.04) + (this.hover === i ? 0.06 : 0)
      m.material.emissive.copy(c).multiplyScalar(on)
      this.lamps[i].color.copy(c)
      this.lamps[i].intensity = this.glow * (1.7 + body * 4) + (1 - this.glow) * 0.15
    })
    this.room.color.lerp(this.wantRoom, ease)
    this.room.intensity = this.glow * (2.2 + body * 5)
    this.frame(dt)
    this.renderer.render(this.scene, this.camera)
    this.spots()
  }

  private spots() {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight
    this.onSpots(this.lit.map(m => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        this.corner.set((m.position.x + (sx * CUBE_SIZE[0]) / 2), m.position.y + CUBE_SIZE[1] / 2, m.position.z + (sz * CUBE_SIZE[2]) / 2).project(this.camera)
        const x = (this.corner.x * 0.5 + 0.5) * W, y = (0.5 - this.corner.y * 0.5) * H
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      }
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
    }))
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.labels.forEach(l => l.tex.dispose())
    this.scene.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); ([] as Material[]).concat(o.material).forEach(m => m.dispose()) } })
    this.renderer.dispose()
    this.renderer.forceContextLoss() // browsers keep about sixteen: give it back now
  }
}
