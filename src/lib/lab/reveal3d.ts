// The reveal: K1N0 comes to life. As soon as the holder signs, its parts fly in from the dark and
// join: the X first, then the four black blocks, then its three blocks (centre, front left, front
// right), still unlit. While the transaction waits for its block, those three breathe a faint light
// of their colours, charging. When the reveal is confirmed they switch on one after the other: each
// lights up in its colour and lights the black clay around it. Then the light floods the floor with
// the background colour and K1N0 is alive.
// Same figure, clay and ink as the Lab (layout3d, k3d): the black is the K4NCUN0 ink on every part.
// Browser-only: import it dynamically (three.js).
import {
  AmbientLight, Color, DirectionalLight, Euler, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry,
  PointLight, Scene, ShadowMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { BAR_ANGLE, BAR_SIZE, BAR_Y, BASE_CUBES, CUBE_SIZE, FLAT_CENTER, HEAD3D, LEVEL } from './layout3d'

const INK = '#0f0d0a'
const LIT = [3, 5, 6] as const // the centre, front-left and front-right blocks of the head
const z = (y: number) => -(y - FLAT_CENTER)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t) }
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3)

/** When each block switches on and when the light floods, in seconds from the ignition */
export const IGNITE = { blocks: [0.7, 1.45, 2.2], flood: 2.9, done: 4.6 }
/** The parts joining, in seconds from the start: the X, the black blocks, its three blocks */
export const ASSEMBLE = { bars: [0.3, 0.75], base: [1.4, 1.65, 1.9, 2.15], lit: [3.0, 3.45, 3.9], fly: 1.35, end: 5.4 }

/** What the scene tells the page, for sound and touch */
export interface RevealEvents { land?(part: number): void; ignite?(block: number): void; flood?(): void }

interface Part { mesh: Mesh; home: Vector3; homeRot: Euler; from: Vector3; fromRot: Euler; at: number }
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

export class RevealScene {
  private renderer: WebGLRenderer
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private scene = new Scene()
  private camera = new PerspectiveCamera(26, 1, 0.1, 100)
  private blocks: Mesh<RoundedBoxGeometry, MeshStandardMaterial>[] = []
  private parts: Part[] = []
  private lights: PointLight[] = []
  private ambient = new AmbientLight(0xffffff, 0.07)
  private hemi = new HemisphereLight(0xfff3d6, 0x2a2418, 0)
  private key = new DirectionalLight(0xfff8ec, 0)
  private rim = new DirectionalLight(0xfff6dc, 0.9)
  private floor: Mesh<PlaneGeometry, MeshBasicMaterial>
  private catcher: Mesh<PlaneGeometry, ShadowMaterial>
  private colours: Color[]
  private bg: Color
  private ink = new Color(INK)
  private t0 = performance.now()
  private ignitedAt = -1
  private raf = 0
  private reduced: boolean
  private onDone?: () => void
  private doneSent = false
  private landed = new Set<number>()
  private ignited = new Set<number>()
  private flooded = false
  events: RevealEvents = {}

  /** colours: background, centre, front left, front right (hex) */
  constructor(private canvas: HTMLCanvasElement, colours: [string, string, string, string]) {
    this.reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const r = new WebGLRenderer({ canvas, antialias: true, alpha: false })
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = NeutralToneMapping // brand colours stay true, as everywhere in the Lab
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFSoftShadowMap
    this.renderer = r
    this.bg = new Color(colours[0])
    this.colours = colours.slice(1).map(c => new Color(c))

    const scene = this.scene
    scene.background = this.ink.clone()
    // the floor takes the background colour when the light floods; until then it is the dark
    this.floor = new Mesh(new PlaneGeometry(80, 80), new MeshBasicMaterial({ color: this.ink.clone(), toneMapped: false }))
    this.floor.rotation.x = -Math.PI / 2
    this.catcher = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: 0x000000, opacity: 0 }))
    this.catcher.rotation.x = -Math.PI / 2
    this.catcher.position.y = 0.002
    this.catcher.receiveShadow = true
    scene.add(this.floor, this.catcher)

    // the shape in the dark: a cool rim from behind, then the room's key light once alive
    this.rim.position.set(4, 6, -9)
    this.key.position.set(-7, 18, -4.9)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    Object.assign(this.key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 50 })
    this.key.shadow.bias = -0.0004
    this.key.shadow.normalBias = 0.02
    scene.add(this.ambient, this.hemi, this.rim, this.key, this.key.target)

    // the X and the four black blocks: ink clay, the same on every part. Each part flies in from
    // somewhere in the dark (a fixed scatter, so every reveal tells the same story)
    const clay = new MeshStandardMaterial({ color: INK, roughness: 0.52, metalness: 0 })
    const bar = new RoundedBoxGeometry(BAR_SIZE[0], BAR_SIZE[1], BAR_SIZE[2], 4, 0.1)
    const cube = new RoundedBoxGeometry(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 4, 0.085)
    const add = (mesh: Mesh, home: Vector3, rotY: number, at: number) => {
      const n = this.parts.length + 1
      const a = rnd(n) * Math.PI * 2
      const from = new Vector3(Math.cos(a) * (6 + rnd(n + 9) * 3), 3.5 + rnd(n + 3) * 4, Math.sin(a) * (5 + rnd(n + 5) * 3))
      const fromRot = new Euler((rnd(n + 7) - 0.5) * 5, rotY + (rnd(n + 11) - 0.5) * 6, (rnd(n + 13) - 0.5) * 5)
      mesh.castShadow = true
      this.parts.push({ mesh, home, homeRot: new Euler(0, rotY, 0), from, fromRot, at })
      this.scene.add(mesh)
    }
    ;[BAR_ANGLE, -BAR_ANGLE].forEach((a, i) => add(new Mesh(bar, clay), new Vector3(0, BAR_Y, z(0)), a, ASSEMBLE.bars[i]))
    BASE_CUBES.forEach((hi, i) => {
      const h = HEAD3D[hi]
      add(new Mesh(cube, clay), new Vector3(h.x, LEVEL[h.level], z(h.y)), 0, ASSEMBLE.base[i])
    })

    // the three blocks that switch K1N0 on: each its own material and its own light
    LIT.forEach((hi, i) => {
      const h = HEAD3D[hi]
      const m = new Mesh(cube, new MeshStandardMaterial({ color: INK, roughness: 0.52, metalness: 0, emissive: this.colours[i].clone(), emissiveIntensity: 0 }))
      this.blocks.push(m)
      add(m, new Vector3(h.x, LEVEL[h.level], z(h.y)), 0, ASSEMBLE.lit[i])
      const l = new PointLight(this.colours[i].clone(), 0, 6, 1.6)
      l.position.set(h.x, LEVEL[h.level] + 0.75, z(h.y))
      this.lights.push(l)
      scene.add(l)
    })

    this.composer = new EffectComposer(r)
    this.composer.addPass(new RenderPass(scene, this.camera))
    this.bloom = new UnrealBloomPass(new Vector2(512, 512), 0.55, 0.45, 0.85) // the light of the blocks glows
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.resize()
    this.loop()
  }

  resize() {
    const w = this.canvas.clientWidth || 600
    const h = this.canvas.clientHeight || 600
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.bloom.resolution.set(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** The reveal is confirmed: switch K1N0 on (once it has come together). `onDone` when it is fully alive. */
  ignite(onDone?: () => void) {
    if (this.ignitedAt >= 0) return
    this.onDone = onDone
    const now = (performance.now() - this.t0) / 1000
    this.ignitedAt = this.reduced ? now : Math.max(now, ASSEMBLE.end)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.composer.dispose()
    this.renderer.dispose()
    this.scene.traverse(o => {
      const m = o as Mesh
      m.geometry?.dispose()
      const mat = m.material as { dispose?: () => void } | undefined
      mat?.dispose?.()
    })
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    this.frame((performance.now() - this.t0) / 1000)
    this.composer.render()
  }

  private frame(t: number) {
    // seconds since the ignition (the whole show in 0.5 s when motion is reduced)
    const k = this.ignitedAt < 0 || t < this.ignitedAt ? -1 : (t - this.ignitedAt) * (this.reduced ? IGNITE.done / 0.5 : 1)
    const flood = k < 0 ? 0 : ease((k - IGNITE.flood) / 1.3)

    // the parts join: each flies from the dark to its place, turning into its pose, and lands softly
    this.parts.forEach((p, pi) => {
      const f = this.reduced ? 1 : clamp01((t - p.at) / ASSEMBLE.fly)
      if (f >= 1 && !this.landed.has(pi)) { this.landed.add(pi); if (!this.reduced) this.events.land?.(pi) }
      const e = easeOut(f)
      p.mesh.visible = f > 0
      p.mesh.position.lerpVectors(p.from, p.home, e)
      p.mesh.position.y += Math.sin(Math.PI * f) * 0.6 * (1 - f)
      p.mesh.rotation.set(p.fromRot.x * (1 - e), p.homeRot.y + (p.fromRot.y - p.homeRot.y) * (1 - e), p.fromRot.z * (1 - e))
    })

    // the three blocks: charging (a slow breath, one after the other), then on, then clay in the light
    this.blocks.forEach((b, i) => {
      const on = k < 0 ? 0 : easeOut((k - IGNITE.blocks[i]) / 0.35)
      if (k >= IGNITE.blocks[i] && !this.ignited.has(i)) { this.ignited.add(i); this.events.ignite?.(i) }
      const pop = k < 0 ? 0 : Math.sin(Math.PI * clamp01((k - IGNITE.blocks[i]) / 0.5)) * 0.14
      const landed = this.reduced ? 1 : clamp01((t - ASSEMBLE.lit[i] - ASSEMBLE.fly) / 0.6)
      const breath = (this.reduced ? 0.18 : 0.12 + 0.12 * (0.5 + 0.5 * Math.sin(t * 2.1 - i * 0.9))) * landed
      const charge = k < 0 ? breath : breath * (1 - on)
      // it switches on with a short flash, holds a warm glow, and is plain clay in its colour once
      // the room is lit (no glow left: the colours read exactly as minted)
      const flash = k < 0 ? 0 : Math.exp(-Math.max(0, k - IGNITE.blocks[i]) * 3) * on
      const glow = charge + on * (0.9 + 0.6 * flash) * (1 - flood)
      b.material.emissiveIntensity = glow
      b.material.color.copy(this.ink).lerp(this.colours[i], on)
      b.position.y += pop
      this.lights[i].intensity = (charge * 1.2 + on * (3.2 + 2 * flash)) * (1 - flood)
    })

    if (k >= IGNITE.flood && !this.flooded) { this.flooded = true; this.events.flood?.() }
    // the room: dark, then the light floods with the background colour
    this.floor.material.color.copy(this.ink).lerp(this.bg, flood)
    ;(this.scene.background as Color).copy(this.ink).lerp(this.bg, flood)
    this.hemi.intensity = 0.85 * flood
    this.key.intensity = 2.7 * flood
    this.rim.intensity = 0.9 * (1 - flood)
    this.ambient.intensity = 0.07 * (1 - flood)
    this.catcher.material.opacity = 0.3 * flood
    this.catcher.material.color.copy(this.bg).multiplyScalar(0.35)
    this.bloom.strength = 0.55 * (1 - flood)

    // the camera: a slow turn in the dark, closer as it switches on, then K1N0's own view (front, above)
    const turn = k < 0 ? Math.sin(t * 0.35) * 0.5 : Math.sin(t * 0.35) * 0.5 * (1 - ease(k / IGNITE.done))
    const pitch = (k < 0 ? 52 : 52 + 22 * ease((k - IGNITE.blocks[2]) / 1.8)) * Math.PI / 180
    // a wide screen sees less height: step back so the whole figure stays in frame
    const fit = Math.max(1, 1.25 / Math.max(0.6, this.camera.aspect))
    const dist = (k < 0 ? 15 : 15 - 2 * Math.sin(Math.PI * clamp01(k / IGNITE.done)) + 1 * ease((k - IGNITE.flood) / 1.6)) * fit
    // the figure sits a little high, above the words
    const target = new Vector3(0, 0.3, 0.55)
    this.camera.position.set(target.x + dist * Math.cos(pitch) * Math.sin(turn), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch) * Math.cos(turn))
    this.camera.lookAt(target)

    if (k >= IGNITE.done && !this.doneSent) {
      this.doneSent = true
      this.onDone?.()
    }
  }
}
