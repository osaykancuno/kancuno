// K MASK in 3D: K1N0 made to be worn. Its seven head blocks and, under them, the part of the X that points
// down, closed behind so that it covers a head. Nothing else: no form that K1N0 does not have. Drawn over the
// camera's picture, on one canvas, so that a photo or a clip of the canvas is what the visitor sees.
// Browser only: import it dynamically (three.js).
import {
  Box3, CanvasTexture, Color, DirectionalLight, Euler, ExtrudeGeometry, Group, HalfFloatType, HemisphereLight, LinearFilter, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NearestFilter, NeutralToneMapping, OrthographicCamera, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShaderMaterial, Shape, Texture,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { BAR_ANGLE, CUBE_SIZE, HEAD_POS, LEVEL } from '@/lib/world/figure'
import { ART_FRAG, ART_FRAG_HEAD, ART_VERT, ART_VERT_HEAD, ART_VERT_WP } from '../art-shader'
import { colourOf, ORIGINAL, type Variation } from './variation'

const CM = 6.7 // one K1N0 block, in centimetres: large enough for the whole head, hair included, not only the face
const DOWN = -7.2, OUT = 3.5 // the mask's place on the face model: its zero is between the eyes, the nose points to +z
const FOV = 63 // the camera the face model measures with
const INK = '#0f0d0a'
const TIP = { x: 1.5, y: 0.99, t: 0.31 } // the point of the X: half its width, where it starts, half its thickness
const TIP_Y = TIP.y - TIP.x * Math.tan(BAR_ANGLE)

/** What the camera, or a photo, shows. mirror: as in a mirror (the front camera) */
export interface Source { el: HTMLVideoElement | HTMLCanvasElement; w: number; h: number; mirror: boolean }

const QUAD = /* glsl */ `uniform vec4 uCut; varying vec2 vUv; void main() { vUv = uCut.xy + uv * uCut.zw; gl_Position = vec4(position.xy, 0., 1.); }`

// the picture; where it does not reach, at its sides, itself again: turned over, soft and dark
const BACK = /* glsl */ `uniform sampler2D t; varying vec2 vUv;
  vec2 fold(vec2 p) { return 1. - abs(mod(p, 2.) - 1.); }
  void main() {
    vec3 c = texture2D(t, clamp(vUv, 0., 1.)).rgb;
    if (any(greaterThan(abs(vUv - .5), vec2(.5)))) {
      c = vec3(0.);
      for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) c += texture2D(t, fold(vUv + vec2(i, j) * .022)).rgb;
      c *= .42 / 49.;
    }
    gl_FragColor = vec4(c, 1.);
  }`

export class MaskStage {
  private r: WebGLRenderer
  private flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private cam = new PerspectiveCamera(FOV, 1, 1, 400)
  private back = new Scene(); private scene = new Scene(); private front = new Scene(); private stampScene = new Scene()
  private mask = new Group()
  private body = new Group()
  private key = new DirectionalLight(0xfff8ec, 2.7)
  private art = { uT: { value: 0 }, uFin: { value: 0 }, uPx: { value: 5 }, uAt: { value: new Vector2() }, uLd: { value: new Vector3(-7, 4.9, 18).normalize() }, uRes: { value: new Vector2(1, 1) } }
  private mats: { mat: MeshStandardMaterial; edge: Color; part: number }[] = [] // part: 0-6 the head's blocks, 7 the X and the back
  private picture: Texture | null = null
  private backMat = new ShaderMaterial({ uniforms: { t: { value: null }, uCut: { value: [0, 0, 1, 1] } }, vertexShader: QUAD, fragmentShader: BACK, depthTest: false, depthWrite: false, toneMapped: false })
  private low = new WebGLRenderTarget(8, 8, { minFilter: NearestFilter, magFilter: NearestFilter, type: HalfFloatType })
  private lowMat = new ShaderMaterial({ uniforms: { t: { value: this.low.texture }, uCut: { value: [0, 0, 1, 1] } }, vertexShader: QUAD, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); if (gl_FragColor.a < .5) discard; gl_FragColor.a = 1.;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', depthTest: false, depthWrite: false })
  // before the camera: a warm light behind the mask, or its black blocks would be lost on the black page
  private glow = new Scene()
  private glowMat = new ShaderMaterial({ uniforms: { uCut: { value: [0, 0, 1, 1] }, uC: { value: new Vector2() }, uR: { value: 1 } }, vertexShader: QUAD, fragmentShader: 'uniform vec2 uC; uniform float uR; void main() { float d = distance(gl_FragCoord.xy, uC) / uR; gl_FragColor = vec4(mix(vec3(.059, .051, .039), vec3(.80, .69, .47), exp(-d * d * 1.5)), 1.); }', depthTest: false, depthWrite: false, toneMapped: false })
  private size = new Vector3(); private mid = new Vector3() // the mask's own, in centimetres
  private room: { x: number; y: number; w: number; h: number } | null = null
  private stamp: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null
  private junk: { dispose(): void }[] = []
  private source: Source | null = null
  private w = 1; private h = 1
  // the pose: where the face is, and where the mask is on its way there
  private toP = new Vector3(); private toQ = new Quaternion(); private toS = 1
  private pos = new Vector3(0, 0, -52); private quat = new Quaternion(); private scale = 1
  private seen = 0 // seconds since the face was last found; far from zero = none
  private met = false // the face was found, and the mask has reached it
  private spin = { x: 0, y: 0 }
  private t = 0
  private pop = 0
  stamped = false

  constructor(private canvas: HTMLCanvasElement, private still: boolean) {
    const r = (this.r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }))
    r.autoClear = false
    r.toneMapping = NeutralToneMapping
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFSoftShadowMap
    r.setClearColor(new Color(INK), 1)
    const pm = new PMREMGenerator(r), room = new RoomEnvironment()
    const env = pm.fromScene(room, 0.04)
    this.scene.environment = env.texture; this.scene.environmentIntensity = 0.38
    pm.dispose(); room.dispose(); this.junk.push(env)
    const quad = this.keep(new PlaneGeometry(2, 2))
    this.back.add(Object.assign(new Mesh(quad, this.backMat), { frustumCulled: false })); this.front.add(Object.assign(new Mesh(quad, this.lowMat), { frustumCulled: false })); this.glow.add(Object.assign(new Mesh(quad, this.glowMat), { frustumCulled: false }))
    this.key.castShadow = true
    this.key.shadow.mapSize.set(1024, 1024)
    Object.assign(this.key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 8, far: 100 })
    this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.12
    this.scene.add(new HemisphereLight(0xfff3d6, 0xc9a26a, 0.95), this.key, this.key.target, this.mask)
    this.build()
    this.wear(ORIGINAL)
  }
  private keep<T extends { dispose(): void }>(x: T): T { this.junk.push(x); return x }

  // ── the form ──
  private build() {
    const cube = this.keep(new RoundedBoxGeometry(CUBE_SIZE[0], CUBE_SIZE[2], CUBE_SIZE[1], 4, 0.085))
    this.body.position.set(0, DOWN, OUT); this.body.scale.setScalar(CM)
    this.mask.add(this.body)
    HEAD_POS.forEach((b, i) => {
      const m = this.block(cube, [CUBE_SIZE[0] / 2, CUBE_SIZE[2] / 2, CUBE_SIZE[1] / 2], i)
      m.position.set(b.x, b.y, LEVEL[b.level])
      this.body.add(m)
    })
    // the X, from its crossing down: the same angle, the same thickness
    const s = new Shape([[-TIP.x, TIP.y], [0, TIP_Y], [TIP.x, TIP.y], [1.34, 1.62], [-1.34, 1.62]].map(([x, y]) => new Vector2(x, y)))
    const point = this.keep(new ExtrudeGeometry(s, { depth: TIP.t * 2 - 0.2, bevelEnabled: true, bevelSize: 0.1, bevelOffset: -0.1, bevelThickness: 0.1, bevelSegments: 4 }).translate(0, 0, 0.1 - TIP.t))
    const x = this.block(point, [1, 1, TIP.t], 7, true)
    x.position.set(0, 0, TIP.t + 0.04)
    this.body.add(x)
    // closed behind: between one block and the next there is ink, never the face. A thin sheet, smaller than the
    // blocks that hide it: from no side may a form show that K1N0 does not have
    const sheet = new Shape([[-1.6, 1.4], [-1.6, 2.44], [-1.0, 2.44], [-1.0, 3.24], [1.0, 3.24], [1.0, 2.44], [1.6, 2.44], [1.6, 1.4]].map(([a, b]) => new Vector2(a, b)))
    const plate = this.block(this.keep(new ExtrudeGeometry(sheet, { depth: 0.12, bevelEnabled: false })), [99, 99, 99], 7)
    plate.position.z = 0.12
    ;(plate.material as MeshStandardMaterial).envMapIntensity = 0 // the gaps stay dark
    this.body.add(plate)
    const box = new Box3().setFromObject(this.body)
    box.getSize(this.size); box.getCenter(this.mid)
  }
  private block(geo: BufferGeometry, half: [number, number, number], part: number, point = false) {
    const mat = this.keep(new MeshStandardMaterial({ color: INK, roughness: 0.52, metalness: 0 })), edge = new Color()
    const own = { uHalf: { value: new Vector3(...half) }, uFx: { value: 0 }, uEdge: { value: edge } }
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.art, own)
      sh.vertexShader = ART_VERT_HEAD + '\n' + sh.vertexShader.replace('#include <begin_vertex>', ART_VERT).replace('#include <worldpos_vertex>', ART_VERT_WP)
      // the patterns of a style stay on the mask while it moves on the screen
      let art = ART_FRAG.replace('gl_FragCoord.xy / uPx', '(gl_FragCoord.xy - uAt) / uPx')
      // the edges of the point are not those of a box: its distance from each of the two slanted sides
      if (point) art = art.replace('abs(vLoc)', `vec3(1. - 2. * dot(vLoc.xy - vec2(0., ${TIP_Y.toFixed(4)}), vec2(${Math.sin(BAR_ANGLE).toFixed(4)}, ${Math.cos(BAR_ANGLE).toFixed(4)})), 1. - 2. * dot(vLoc.xy - vec2(0., ${TIP_Y.toFixed(4)}), vec2(${(-Math.sin(BAR_ANGLE)).toFixed(4)}, ${Math.cos(BAR_ANGLE).toFixed(4)})), abs(vLoc.z))`)
      sh.fragmentShader = 'uniform vec2 uAt;\n' + ART_FRAG_HEAD + '\n' + sh.fragmentShader.replace('#include <dithering_fragment>', art)
    }
    mat.customProgramCacheKey = () => (point ? 'mask-point' : 'mask')
    const m = new Mesh(geo, mat)
    m.castShadow = m.receiveShadow = true
    this.mats.push({ mat, edge, part })
    return m
  }
  /** Puts on a variation */
  wear(v: Variation, pop = false) {
    const [k1, k2, k3] = v.c.map(colourOf), f = v.fin
    for (const { mat, edge, part } of this.mats) {
      const own = part === 3 ? k1 : part === 5 ? k2 : part === 6 ? k3 : null
      mat.color.set(own ?? INK)
      edge.copy(f === 1 && !own ? new Color(part === 7 ? k2 : k1) : mat.color) // Neon: the black blocks have a lit edge
    }
    this.art.uFin.value = f
    this.fin = f
    if (pop && !this.still) this.pop = 1
  }
  private fin = 0
  private fresh = true // the first picture: the mask is already in its place

  // ── what is behind ──
  setSource(s: Source | null) {
    this.source = s
    this.picture?.dispose()
    this.picture = null
    this.met = false; this.seen = 9; this.held = false
    if (!s) return
    if (s.el instanceof HTMLVideoElement) { s.el.width = s.w; s.el.height = s.h } // a video has no size of its own for WebGL until it is told
    const t = (this.picture = new Texture(s.el))
    t.minFilter = t.magFilter = LinearFilter; t.generateMipmaps = false
    this.backMat.uniforms.t.value = t
    this.fit()
  }
  resize(w: number, h: number) {
    this.w = w; this.h = h
    this.r.setPixelRatio(1)
    this.r.setSize(w, h, false)
    this.art.uRes.value.set(w, h)
    this.fit()
  }
  /** The part of the canvas nothing is written on, in parts of its sides: without a camera the whole mask stays in it */
  within(x: number, y: number, w: number, h: number) { this.room = { x, y, w: Math.max(0.1, w), h: Math.max(0.1, h) } }
  /** The source covers the canvas, cut the same on both sides, but never enlarged so much that the visitor is lost:
   *  at least four fifths of each side stay in. The 3D camera sees the same cut */
  private fit() {
    const s = this.source
    if (!s) { this.cam.fov = 26; this.cam.aspect = this.w / this.h; this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); return }
    const a = this.w / s.w, b = this.h / s.h, k = Math.min(Math.max(a, b), Math.min(a, b) * 1.25), fw = s.w * k, fh = s.h * k, cw = this.w / fw, ch = this.h / fh
    this.backMat.uniforms.uCut.value = s.mirror ? [(1 + cw) / 2, (1 - ch) / 2, -cw, ch] : [(1 - cw) / 2, (1 - ch) / 2, cw, ch]
    this.cam.fov = FOV; this.cam.aspect = s.w / s.h
    this.cam.setViewOffset(fw, fh, (fw - this.w) / 2, (fh - this.h) / 2, this.w, this.h)
    this.cam.updateProjectionMatrix()
  }
  /** A new picture from the source, and where the face is in it (null: none) */
  update(face: number[] | null, w: number, h: number, hold = false) {
    const s = this.source
    if (!s) return
    if (s.w !== w || s.h !== h) { s.w = w; s.h = h; if (s.el instanceof HTMLVideoElement) { s.el.width = w; s.el.height = h } this.picture?.dispose(); this.fit() } // the phone was turned
    if (this.picture) this.picture.needsUpdate = true
    if (!face) return
    const m = new Matrix4().fromArray(face), p = new Vector3(), q = new Quaternion(), k = new Vector3()
    if (s.mirror) { const e = m.elements; for (const i of [1, 2, 4, 8, 12]) e[i] = -e[i] } // the same head in a mirror
    m.decompose(p, q, k)
    if (![p.x, p.y, p.z, q.w, k.x].every(Number.isFinite) || p.z > -8) return
    // it tilts with the head, but turns a little less than it: it goes on covering the head and showing its face
    const e = new Euler().setFromQuaternion(q, 'ZYX')
    e.x *= 0.7; e.y *= 0.7
    this.toP.copy(p); this.toQ.setFromEuler(e); this.toS = k.x
    this.seen = 0; this.held = hold
  }
  private held = false // a photo: the face stays where it was found
  get found() { return this.seen < 0.6 }
  /** The face is so close that the mask fills the picture (its blocks stand out: they look larger than its middle) */
  get close() { return !this.held && this.found && this.met && this.wide > this.w * 0.85 }
  private wide = 0
  /** Turned by hand, while there is no face */
  turn(dx: number, dy: number) { this.spin.y += dx * 0.008; this.spin.x = MathUtils.clamp(this.spin.x + dy * 0.008, -0.8, 0.8) }

  render(dt: number) {
    this.t += dt; if (!this.held) this.seen += dt
    const on = !!this.source
    if (on && this.found) {
      if (!this.met) { // from the middle of the screen onto the face
        const k = this.still ? 1 : 1 - Math.exp(-dt * 13)
        this.pos.lerp(this.toP, k); this.quat.slerp(this.toQ, k); this.scale += (this.toS - this.scale) * k
        if (this.pos.distanceTo(this.toP) < 0.5) this.met = true
      } else { // then with it: still when the head is still, quick when it moves
        const d = this.pos.distanceTo(this.toP) / Math.max(1, -this.toP.z / 40), a = this.quat.angleTo(this.toQ)
        this.pos.lerp(this.toP, MathUtils.clamp(0.28 + d * 1.1, 0, 1)); this.quat.slerp(this.toQ, MathUtils.clamp(0.24 + a * 9, 0, 1)); this.scale += (this.toS - this.scale) * 0.3
      }
      this.mask.visible = true
    } else if (!on || this.seen > 1.2) { // no face: it waits in the middle, turning slowly
      this.met = false
      const sway = this.still ? 0 : 1, k = 1 - Math.exp(-dt * 5)
      const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), this.spin.x + Math.sin(this.t * 0.9) * 0.05 * sway).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.spin.y + Math.sin(this.t * 0.7) * 0.42 * sway))
      const to = new Vector3(0, -2.3, -84)
      this.mask.visible = on || !this.room || this.room.h > 0.2 // no room for it on a small phone with a message
      if (!on) {
        const o = this.room ?? { x: 0, y: 0, w: 1, h: 1 }, turns = 1.12 // it turns: a little more room at its sides
        const px = Math.min((o.w * this.w) / (this.size.x * turns), (o.h * this.h) / this.size.y) * 0.86, C = this.glowMat.uniforms // pixels a centimetre
        const x = (o.x + o.w / 2) * this.w, y = (o.y + o.h / 2) * this.h
        to.set((x - this.w / 2) / px, (this.h / 2 - y) / px - this.mid.y, -this.h / (2 * Math.tan(MathUtils.degToRad(this.cam.fov / 2)) * px) - this.mid.z)
        C.uC.value.set(x, this.h - y); C.uR.value = this.size.y * px * 0.95
      }
      this.pos.lerp(to, this.fresh ? 1 : k); this.fresh = false; this.quat.slerp(q, k); this.scale += (1 - this.scale) * k
    }
    this.pop = Math.max(0, this.pop - dt * 3.4)
    const pop = 1 + Math.sin(this.pop * Math.PI) * 0.09
    this.mask.position.copy(this.pos); this.mask.quaternion.copy(this.quat); this.mask.scale.setScalar(this.scale * pop)
    // the light goes with the mask, almost all the way: whichever way a head turns, the black blocks stay as clear
    // from one another as on the original K1N0
    const lit = new Quaternion().slerp(this.quat, 0.88), from = new Vector3(-7, 4.9, 18).applyQuaternion(lit)
    this.key.target.position.copy(this.pos); this.key.position.copy(this.pos).addScaledVector(from, 2.2)
    this.art.uLd.value.copy(from).normalize()
    this.scene.environmentRotation.setFromQuaternion(lit.invert())
    // how large one block is on the screen: the styles' patterns grow with it
    const full = this.cam.view?.enabled ? this.cam.view.fullHeight : this.h
    const px = (CM * this.scale * full) / (2 * Math.tan(MathUtils.degToRad(this.cam.fov / 2)) * Math.max(8, -this.pos.z))
    this.wide = (px * this.size.x) / CM
    this.art.uPx.value = Math.max(0.8, px / 11.5)
    const at = this.pos.clone().project(this.cam)
    this.art.uAt.value.set((at.x * 0.5 + 0.5) * this.w, (at.y * 0.5 + 0.5) * this.h)

    const r = this.r
    if (this.fin === 7) { // Pixel: the mask alone, drawn small and shown large
      const side = Math.max(2, px / 7), lw = Math.max(2, Math.ceil(this.w / side)), lh = Math.max(2, Math.ceil(this.h / side))
      if (this.low.width !== lw || this.low.height !== lh) this.low.setSize(lw, lh)
      r.setRenderTarget(this.low); r.setClearAlpha(0); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(null); r.setClearAlpha(1)
    }
    r.clear()
    if (this.source) { if (this.picture) r.render(this.back, this.flat) } else if (this.mask.visible) r.render(this.glow, this.flat)
    r.clearDepth()
    if (this.fin === 7) r.render(this.front, this.flat); else r.render(this.scene, this.cam)
    if (this.stamped) { this.mark(); r.render(this.stampScene, this.flat) }
  }
  /** The signature on photos and clips: whoever sees one knows where to get the mask */
  private mark() {
    const w = 590, h = 112
    if (!this.stamp) {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')!
      const face = getComputedStyle(document.documentElement).getPropertyValue('--font-jbmono') || 'monospace'
      g.fillStyle = 'rgba(15,13,10,.86)'; g.beginPath(); g.roundRect(0, 0, w, h, 24); g.fill()
      const b = 21; [[0, 0, 1], [1, 0, 1], [-0.5, 1, 1], [0.5, 1, 0], [1.5, 1, 1], [0, 2, 2], [1, 2, 2]].forEach(([x, y, k]) => { g.fillStyle = ['#fc98ca', '#fff6dc', '#c8f04a'][k]; g.beginPath(); g.roundRect(48 + x * (b + 4), 19 + y * (b + 4), b, b, 4); g.fill() })
      g.fillStyle = '#fff6dc'; g.font = `700 50px ${face}, monospace`; g.textBaseline = 'middle'; g.fillText('k1n0.art/mask', 144, h / 2 + 3, w - 170)
      const t = this.keep(new CanvasTexture(c)); t.colorSpace = ''
      this.stamp = new Mesh(this.keep(new PlaneGeometry(2, 2)), this.keep(new MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthTest: false })))
      this.stamp.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <colorspace_fragment>', '') }
      this.stampScene.add(this.stamp)
    }
    const width = Math.min(0.56, 420 / this.w) , height = (width * this.w * h) / w / this.h, pad = 0.04
    this.stamp.scale.set(width, height, 1); this.stamp.position.set(0, -1 + height + pad * 1.4, 0)
  }
  /** A signed picture, in a shape that X and the others show whole */
  photo(): Promise<Blob> {
    const { w, h } = this
    if (h > w) this.resize(1080, 1350); else this.resize(1440, 1080)
    this.stamped = true
    this.render(0) // drawn and read in the same task
    this.stamped = false
    const out = new Promise<Blob>((ok, no) => this.canvas.toBlob(b => (b ? ok(b) : no(new Error('No picture'))), 'image/jpeg', 0.92))
    return out.finally(() => { this.resize(w, h); this.render(0) })
  }
  dispose() {
    this.picture?.dispose(); this.low.dispose(); this.backMat.dispose(); this.lowMat.dispose(); this.glowMat.dispose()
    this.junk.forEach(x => x.dispose())
    this.r.dispose(); this.r.forceContextLoss()
  }
}
