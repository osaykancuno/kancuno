// The K in 3D: the same clay figure, light and camera as the home page (src/lib/world),
// built from a K design. Browser-only: import it dynamically (it pulls in three.js).
// Time-driven like render.ts: frame N of a loop is render(d, N / fps), so exports loop seamlessly.
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, ClampToEdgeWrapping, Color, CustomBlending, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, LinearFilter, Matrix4,
  HalfFloatType, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoColorSpace, Object3D, OneFactor, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Raycaster, RepeatWrapping, Scene,
  ShadowMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, ZeroFactor, type BufferGeometry, type Camera, type Material, type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { CANVAS } from './base'
import { artOf, clipOf, frameOf, periodOf, roomOf, stillOf, wrapped, type Fill, type KDesign, type PartId } from './design'
import { CAM_DEFAULT, type Cam } from './orbit'
import { ART_FRAG, ART_FRAG_HEAD, ART_VERT, ART_VERT_HEAD, ART_VERT_WP } from './art-shader'
import { GLITCH_SHADER, setGlitch, type Glitch } from './glitch'
import { atRest, dance } from './bands'
import { clipNow, findClip, type Clip } from './clip'
import { composeImage, findFull, fullOf, IMAGE_DEFAULT, loadedImage, loadImage, signOf, type KImage } from './image'
import { FIGURE_OVER, ROOM_UNDER } from './room-shader'
import { drawWord, fontsReady, PIC_PLACES, type KSeven } from './seven'
import { bronzeOf, STUFF_BODY, STUFF_FRAG, STUFF_HEAD, stuffNumber } from './stuff'
import { under } from '@/lib/world/under'
import { BAR_ANGLE, BAR_SIZE, BAR_Y, BASE_CUBES, BODY_BOX3D, CUBE_SIZE, FIG_BOX3D, FLAT_CENTER, HEAD3D as HEAD, HEAD_BOX3D, LEVEL, S } from './layout3d'
import { hash } from './render'
import { isHex } from './validate'

// Camera: the home hero's view (0, 12.4, 3.65) -> (0, 0, 0.1), expressed as an orbit
const TARGET = new Vector3(0, 0, 0.1)
const DIST = Math.hypot(12.4, 3.55)

const FLOOR = 240 // canvas units of floor under the K (wide enough for low orbit views)
const TAU = Math.PI * 2
const col = (c: string) => new Color(isHex(c) ? c : '#000000')
/** a → b by t, mixed in sRGB as the contract does (three would mix in linear light, far brighter): the Dyed
 *  and Tinted finishes lay the K1N0's own colours on other blocks */
const mixHex = (a: string, b: string, t: number) => {
  const srgb = (h: string) => new Color(isHex(h) ? h : '#000000').convertLinearToSRGB()
  return '#' + srgb(a).lerp(srgb(b), t).convertSRGBToLinear().getHexString()
}

// ── Fills → canvas textures (gradients and patterns, same look as the flat renderer) ──
function paintFill(fill: Fill, region: { x: number; y: number; w: number; h: number }, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')!
  const k = px / region.w // texture px per canvas unit
  g.setTransform(k, 0, 0, px / region.h, -region.x * k, -region.y * (px / region.h))
  if (fill.kind === 'solid') {
    g.fillStyle = fill.a
    g.fillRect(region.x, region.y, region.w, region.h)
  } else if (fill.kind === 'gradient') {
    const a = (fill.angle * Math.PI) / 180
    const cx = region.x + region.w / 2
    const cy = region.y + region.h / 2
    const half = (Math.abs(Math.cos(a)) * region.w + Math.abs(Math.sin(a)) * region.h) / 2
    const lg = g.createLinearGradient(cx - Math.cos(a) * half, cy - Math.sin(a) * half, cx + Math.cos(a) * half, cy + Math.sin(a) * half)
    lg.addColorStop(0, fill.a)
    lg.addColorStop(1, fill.b)
    g.fillStyle = lg
    g.fillRect(region.x, region.y, region.w, region.h)
  } else {
    const s = fill.scale
    g.fillStyle = fill.a
    g.fillRect(region.x, region.y, region.w, region.h)
    g.fillStyle = fill.b
    g.strokeStyle = fill.b
    const x0 = Math.floor(region.x / s) * s - s * 2
    const y0 = Math.floor(region.y / s) * s - s * 2
    const x1 = region.x + region.w + s * 2
    const y1 = region.y + region.h + s * 2
    if (fill.pattern === 'stripes') {
      g.lineWidth = s / 2 / Math.SQRT2 * 1.4
      for (let d = x0 - (y1 - y0); d < x1; d += s * Math.SQRT2) {
        g.beginPath(); g.moveTo(d, y1); g.lineTo(d + (y1 - y0), y0); g.stroke()
      }
    } else {
      for (let y = y0; y < y1; y += s) {
        for (let x = x0; x < x1; x += s) {
          if (fill.pattern === 'dots') { g.beginPath(); g.arc(x + s / 2, y + s / 2, s * 0.22, 0, TAU); g.fill() }
          if (fill.pattern === 'checker' && (Math.round(x / s) + Math.round(y / s)) % 2 === 0) g.fillRect(x, y, s, s)
          if (fill.pattern === 'scan') g.fillRect(x, y, s, s * 0.35)
          if (fill.pattern === 'grid') { g.fillRect(x, y, s, Math.max(0.2, s * 0.08)); g.fillRect(x, y, Math.max(0.2, s * 0.08), s) }
        }
      }
    }
  }
  return c
}

const FX_SHADER = {
  uniforms: {
    tDiffuse: { value: null as Texture | null },
    uRes: { value: new Vector2(1, 1) },
    uPixel: { value: 0 },
    uGlitch: { value: 0 },
    uGrain: { value: 0 },
    uScan: { value: 0 },
    uBand: { value: -1 },
    uSeed: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes;
    uniform float uPixel, uGlitch, uGrain, uScan, uBand, uSeed;
    varying vec2 vUv;
    float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
    float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      if (uPixel > 0.0) { vec2 b = vec2(uPixel) / uRes; uv = (floor(uv / b) + 0.5) * b; }
      if (uGlitch > 0.0) {
        float band = floor(uv.y * 22.0);
        if (h1(band + uSeed) > 1.0 - uGlitch * 0.4) uv.x += (h1(band * 1.7 + uSeed) - 0.5) * 0.07 * uGlitch;
      }
      vec4 c = texture2D(tDiffuse, uv);
      if (uGlitch > 0.0) {
        float k = uGlitch * 0.005;
        c.r = texture2D(tDiffuse, uv + vec2(k, 0.0)).r;
        c.b = texture2D(tDiffuse, uv - vec2(k, 0.0)).b;
      }
      if (uScan > 0.0) c.rgb *= 1.0 - uScan * 0.28 * step(0.5, fract(gl_FragCoord.y / max(2.0, uRes.y / 260.0)));
      if (uBand >= 0.0) c.rgb += vec3(0.14) * smoothstep(0.035, 0.0, abs(uv.y - uBand));
      if (uGrain > 0.0) c.rgb += (h2(floor(gl_FragCoord.xy) + uSeed) - 0.5) * uGrain * 0.2;
      gl_FragColor = c;
    }`,
}

// ── The NFT's effects (renderer update 5) in this engine ──
// Same numbers as the on-chain 3D piece (contracts/viewer/viewer2.js), in three.js linear colour:
// every material of the figure gets a block effect (uFx) and the finish of the whole K1N0 (uFin).
// The shader is in art-shader.ts, where K MASK takes it too.
// The floor: the background effects, in canvas units around the K (c) or on the screen
const FLOOR_FRAG_HEAD = /* glsl */ `uniform float uBg, uT; uniform vec3 uPat, uK1; varying vec3 vWp;
float fh2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }`
const FLOOR_FRAG = /* glsl */ `#include <dithering_fragment>
{
  vec3 k = gl_FragColor.rgb; vec2 c = vWp.xz * ${S.toFixed(1)}; float B = uBg, pu = 0.5 - 0.5 * cos(6.2832 * uT);
  if (B == 1.0) k = mix(k, vec3(1.0), 0.42 * (1.0 - smoothstep(0.0, 60.0, length(c))));
  if (B == 2.0) k = mix(k, vec3(1.0), 0.2 * pu);
  if (B == 3.0) k = mix(k, uPat, 0.2 * step(0.5, fract(gl_FragCoord.y / 3.0)));
  if (B == 4.0) k += (fh2(floor(gl_FragCoord.xy)) - 0.5) * 0.16;
  if (B == 6.0) k = mix(k, uPat, 0.22 * float(fract(c.x / 6.0) < 0.06 || fract(c.y / 6.0) < 0.06));
  if (B == 7.0) k = mix(k, uPat, 0.14 * step(0.5, fract((c.x + c.y) * 0.7071 / 6.0)));
  if (B == 8.0) k = mix(k, uPat, 0.16 * step(length(fract(c / 6.0) - 0.5), 0.15));
  if (B == 9.0) k = mix(k, uK1, 0.6 * clamp(0.5 + (c.x - c.y) / 110.0, 0.0, 1.0));
  if (B == 10.0) k = mix(k, uPat, 0.12 * mod(floor(c.x / 6.0) + floor(c.y / 6.0), 2.0));
  if (B == 11.0) k *= 1.0 - 0.62 * smoothstep(14.0, 62.0, length(c));
  if (B == 12.0) k = mix(k, vec3(1.0), 0.4 * smoothstep(6.0, 0.0, abs(c.y - fract(uT) * 170.0 + 85.0)));
  gl_FragColor.rgb = k;
}`

type Picked = PartId | 'pixels'

/** With a picture behind it K1N0 is an object in a photograph: its edges are smooth, whatever the canvas is */
class SoftScene extends Pass {
  private rt: WebGLRenderTarget
  private copy = new FullScreenQuad(new ShaderPass(CopyShader).material)
  constructor(private scene: Scene, private camera: Camera, w: number, h: number) {
    super()
    this.needsSwap = false
    this.rt = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: w * h > 2.4e6 ? 2 : 4 })
  }
  setSize(w: number, h: number) { this.rt.samples = w * h > 2.4e6 ? 2 : 4; this.rt.setSize(w, h) }
  render(r: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget) {
    r.setRenderTarget(this.rt)
    r.clear()
    r.render(this.scene, this.camera)
    ;(this.copy.material as ShaderPass['material']).uniforms.tDiffuse.value = this.rt.texture
    r.setRenderTarget(read)
    this.copy.render(r)
  }
  dispose() { this.rt.dispose(); this.copy.material.dispose(); this.copy.dispose() }
}


// K Motion, Touch: the pointer pushes the blocks, with the home page's physics (radius 1.9, strength 1.1, ease 6)
export type TouchMode = 'push' | 'lift' | 'pull' | 'ripple'
export interface TouchOptions {
  mode: TouchMode
  radius: number // world units
  strength: number
  ease: number // how fast blocks follow and come back (1/s)
  parts: 'all' | 'head' | 'body'
  field: boolean // a voxel field around the K that makes way too
}

export class KRenderer {
  readonly canvas: HTMLCanvasElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(34, 1, 1, 100)
  private key: DirectionalLight
  private hemi: HemisphereLight
  private catcher: Mesh<PlaneGeometry, ShadowMaterial>
  private floor: Mesh<PlaneGeometry, MeshBasicMaterial>
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private fxPass: ShaderPass
  private glitchPass: ShaderPass // K Motion, Glitch: over the finished picture
  private glitchQuad: FullScreenQuad
  private size = 512 // the side of the square K1N0 is framed in
  private w = 512 // the canvas: that square, or the shape of the picture behind K1N0
  private h = 512
  private scenePass: RenderPass
  private outPass: OutputPass
  // a picture behind K1N0 (Image Wrap): the figure alone, smooth and over nothing, then the picture under it
  private room: { soft: SoftScene; over: ShaderPass; under: ShaderPass; pic: HTMLCanvasElement | null; own: HTMLCanvasElement | null; tex: CanvasTexture | null; key: string; tint: Color; seen: number } | null = null
  /** false: K1N0 and its shadow alone, in their place, for who puts them on the picture elsewhere */
  showRoom = true
  private fog = new Fog(0xfbc500, 18, 40)

  // Built per design
  private built: KDesign | null = null
  private figure = new Group()
  private bars: Mesh[] = []
  private cubes: Mesh[] = []
  private edges: { mesh: InstancedMesh; base: Matrix4[]; owner: number[] } | null = null
  private voxels: InstancedMesh | null = null
  private rain: InstancedMesh | null = null
  private disposables: { dispose(): void }[] = []
  private films: { clip: Clip; draw: () => unknown; t: Texture; seen: number }[] = [] // a video worn by K1N0
  private ghosts: Mesh[] = [] // the Riso finish: the figure printed again, a little off register

  // The NFT's effects: uniforms shared by every material of the figure, updated per frame
  private artU = { uT: { value: 0 }, uFin: { value: 0 }, uPx: { value: 5 }, uLd: { value: new Vector3(0, 1, 0) }, uRes: { value: new Vector2(512, 512) } }
  private floorU = { uBg: { value: 0 }, uT: this.artU.uT, uPat: { value: new Color() }, uK1: { value: new Color() } }

  // Called when an asset (the Image Wrap picture) finished loading: render again
  onAsset: (() => void) | null = null

  // Await what a design needs before rendering it offscreen (exports, thumbnails)
  async prepare(d: KDesign) {
    const clip = clipOf(d)
    await Promise.all([
      d.img && loadImage(d.img.src).catch(() => undefined),
      clip && findClip(clip),
      !clip && roomOf(d) && findFull(d.img!.src),
      d.seven?.on === 'pics' && Promise.all(d.seven.pics.map(p => p && loadImage(p).catch(() => undefined))),
      d.seven?.on === 'words' && this.letters(d.seven),
    ])
  }
  private ready = '' // the letters of this font are here
  private letters(s: KSeven) { return fontsReady(s).then(() => { this.ready = s.font }) }

  // K Motion, Touch: state
  private touch: TouchOptions | null = null
  private hit = new Vector3()
  private hitOn = false
  private touchTime = 0
  private barOff = [new Vector3(), new Vector3()]
  private cubeOff = Array.from({ length: 7 }, () => new Vector3())
  private voxBase: Float32Array | null = null // xyz + scale per voxel
  private voxOff: Float32Array | null = null
  private field: { mesh: InstancedMesh; base: Float32Array; off: Float32Array; far: InstancedMesh[] } | null = null
  private tmpV = new Vector3()
  private tmpC = new Color()
  private scaleM = new Matrix4()
  private offs: number[] = new Array(7).fill(0)
  private squash: number[] = new Array(7).fill(1)
  private pose = atRest()

  // Shared geometry, like the home world
  private static barGeo: BufferGeometry
  private static cubeGeo: BufferGeometry
  private static voxelGeo: BufferGeometry
  private static farGeo: BufferGeometry // the same block with far fewer faces, and with the fewest
  private static boxGeo: BufferGeometry
  private static thinGeo: BufferGeometry
  private static wordGeo: BufferGeometry // a block whose picture is on its top only

  private o = new Object3D()
  private m = new Matrix4()
  private ray = new Raycaster()

  constructor(canvas?: HTMLCanvasElement) {
    this.canvas = canvas ?? document.createElement('canvas')
    const r = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: false })
    this.renderer = r
    r.setPixelRatio(1)
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFSoftShadowMap
    r.toneMapping = NeutralToneMapping // keeps the brand colours true, as on the home page

    KRenderer.barGeo ??= new RoundedBoxGeometry(BAR_SIZE[0], BAR_SIZE[1], BAR_SIZE[2], 4, 0.1)
    KRenderer.cubeGeo ??= new RoundedBoxGeometry(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 4, 0.085)
    KRenderer.voxelGeo ??= new RoundedBoxGeometry(1, 1, 1, 2, 0.14)
    KRenderer.farGeo ??= new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
    KRenderer.boxGeo ??= new BoxGeometry(1, 1, 1)
    KRenderer.thinGeo ??= new BoxGeometry(1, 1, 1)
    KRenderer.wordGeo ??= (() => {
      const g = KRenderer.cubeGeo.clone(), uv = g.attributes.uv, face = uv.count / 6 // right, left, top, bottom, front, back
      for (let i = 0; i < uv.count; i++) if (Math.floor(i / face) !== 2) uv.setXY(i, 0.01, 0.01) // the corner: the block's plain colour
      return g
    })()

    const scene = this.scene
    this.light()
    this.canvas.addEventListener('webglcontextrestored', this.restored)
    scene.environmentIntensity = 0.38

    this.hemi = new HemisphereLight(0xfff3d6, 0xfbc500, 0.85)
    const key = new DirectionalLight(0xfff8ec, 2.7)
    key.position.set(-7, 18, -4.9)
    key.target.position.set(0, 0, 0)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 50 })
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    this.key = key
    scene.add(this.hemi, key, key.target)

    // The background is the floor: a flat plane for gradients/patterns, else the clear colour
    this.floor = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ toneMapped: false }))
    this.floor.rotation.x = -Math.PI / 2
    this.floor.scale.set(FLOOR / S, FLOOR / S, 1)
    this.floor.material.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.floorU)
      sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      sh.fragmentShader = FLOOR_FRAG_HEAD + '\n' + sh.fragmentShader.replace('#include <dithering_fragment>', FLOOR_FRAG)
    }
    this.floor.visible = false
    this.catcher = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: 0x5a3c00, opacity: 0.3 }))
    this.catcher.rotation.x = -Math.PI / 2
    this.catcher.position.y = 0.002
    this.catcher.receiveShadow = true
    scene.add(this.floor, this.catcher, this.figure)

    // Same framing as the home hero: seen from above, slightly from the front
    // (same direction as the home's (0, 15, 4.4) → (0, 0, 0.1), a little closer for a square frame)
    this.placeCamera(CAM_DEFAULT)
    scene.fog = this.fog

    this.composer = new EffectComposer(r)
    this.scenePass = new RenderPass(scene, this.camera)
    this.composer.addPass(this.scenePass)
    this.bloom = new UnrealBloomPass(new Vector2(512, 512), 0, 0.55, 1.0) // threshold 1: only emissive parts glow
    // On a transparent canvas (background hidden, Aura, badges) the pass would lay an even veil over the
    // whole square: there the glow carries its own coverage instead (as bright as it is, in display values).
    const mix = this.bloom.compositeMaterial
    mix.uniforms.uClear = { value: 0 }
    mix.fragmentShader = 'uniform float uClear;\n' + mix.fragmentShader.replace(/}\s*$/, `
      if (uClear > 0.5) { vec3 g = gl_FragColor.rgb * gl_FragColor.a; float m = max(g.r, max(g.g, g.b)), k = smoothstep(0.004, 0.07, m); gl_FragColor = vec4(g * k, pow(clamp(m * k, 0.0, 1.0), 0.4545)); }
    }`)
    Object.assign(this.bloom.blendMaterial, { blendSrc: OneFactor, blendDst: OneFactor }) // used only as custom blending, below
    this.composer.addPass(this.bloom)
    this.fxPass = new ShaderPass(FX_SHADER)
    this.composer.addPass(this.fxPass)
    this.outPass = new OutputPass()
    this.composer.addPass(this.outPass)
    this.glitchPass = new ShaderPass(GLITCH_SHADER)
    this.glitchPass.enabled = false
    this.composer.addPass(this.glitchPass)
    this.glitchQuad = new FullScreenQuad(this.glitchPass.material)
    this.setSize(512)
  }

  /** the canvas in points: a square, or the frame of a picture behind K1N0 (frameOf) */
  setSize(w: number, h = w) {
    this.w = Math.max(16, Math.round(w))
    this.h = Math.max(16, Math.round(h))
    this.size = Math.min(this.w, this.h)
    const sm = Math.max(this.w, this.h) > 700 ? 2048 : 1024 // small previews and thumbs do not need a 2K shadow map
    if (this.key.shadow.mapSize.x !== sm) {
      this.key.shadow.mapSize.set(sm, sm)
      this.key.shadow.map?.dispose()
      this.key.shadow.map = null
    }
    this.renderer.setSize(this.w, this.h, false)
    this.composer.setPixelRatio(1)
    this.composer.setSize(this.w, this.h)
    this.bloom.resolution.set(this.w, this.h)
    this.fxPass.uniforms.uRes.value.set(this.w, this.h)
    this.artU.uPx.value = this.size / 100
    this.artU.uRes.value.set(this.w, this.h)
    this.camKey = ''
  }

  // ── A picture behind K1N0 ───────────────────────────────────
  private openRoom(on: boolean) {
    if (on === !!this.room) return
    if (!on) {
      const r = this.room!
      for (const p of [r.soft, r.over, r.under]) { this.composer.removePass(p); p.dispose() }
      r.tex?.dispose()
      this.room = null
      this.scenePass.enabled = this.outPass.enabled = true
      this.camKey = ''
      return
    }
    const soft = new SoftScene(this.scene, this.camera, this.w, this.h)
    const over = new ShaderPass(FIGURE_OVER), under = new ShaderPass(ROOM_UNDER)
    // scene, bloom, older effects, the figure in display colours, the glitch of K Motion, the picture under it all
    this.composer.insertPass(soft, 0)
    this.composer.insertPass(over, this.composer.passes.indexOf(this.glitchPass))
    this.composer.addPass(under)
    this.scenePass.enabled = this.outPass.enabled = false
    this.room = { soft, over, under, pic: null, own: null, tex: null, key: '', tint: new Color(0x808080), seen: -1 }
    this.camKey = ''
  }

  /** The picture at the size of the canvas: point for point when it is saved as large as it came */
  private hangRoom(im: KImage, under: string) {
    const room = this.room!
    const clip = im.clip ? clipNow(im.clip) : null
    if (im.clip && !clip) void findClip(im.clip).then(c => { if (c) this.onAsset?.() })
    const from = clip ? clip.el : fullOf(im.src) ?? loadedImage(im.src)
    if (!clip && !fullOf(im.src)) void findFull(im.src).then(c => { if (c) this.onAsset?.() })
    if (!clip && !loadedImage(im.src)) loadImage(im.src).then(() => this.onAsset?.(), () => undefined)
    const key = `${signOf(im.src)}|${clip?.id ?? ''}|${!!from}|${from instanceof HTMLCanvasElement}|${this.w}x${this.h}`
    const moved = !!clip && clip.el.readyState >= 2 && clip.el.currentTime !== room.seen
    if (key !== room.key || moved) {
      const whole = from instanceof HTMLCanvasElement && from.width === this.w && from.height === this.h
      // the visitor's own picture is only ever read: anything else is drawn on a canvas of ours
      let c = whole ? (from as HTMLCanvasElement) : room.own
      if (!whole) {
        if (!c || c.width !== this.w || c.height !== this.h) { c = room.own = document.createElement('canvas'); c.width = this.w; c.height = this.h }
        const g = c.getContext('2d')!
        g.imageSmoothingQuality = 'high'
        if (!clip) g.clearRect(0, 0, this.w, this.h)
        if (from && !(clip && clip.el.readyState < 2)) g.drawImage(from, 0, 0, this.w, this.h)
      }
      if (clip) room.seen = clip.el.currentTime
      if (key !== room.key) {
        const s = document.createElement('canvas') // the light of the place, on the sides of the blocks: as the floor's colour does
        s.width = s.height = 8
        const g = s.getContext('2d', { willReadFrequently: true })!
        g.fillStyle = under
        g.fillRect(0, 0, 8, 8)
        g.imageSmoothingQuality = 'high'
        g.drawImage(c!, 0, 0, 8, 8)
        const px = g.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0], one = new Color()
        for (let i = 0; i < px.length; i += 4) { one.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, SRGBColorSpace); sum[0] += one.r; sum[1] += one.g; sum[2] += one.b }
        room.tint.setRGB(sum[0] / 64, sum[1] / 64, sum[2] / 64)
      }
      if (!room.tex || room.pic !== c) {
        room.tex?.dispose()
        room.tex = new CanvasTexture(c!)
        room.tex.colorSpace = NoColorSpace // its own numbers, as they are
        room.tex.generateMipmaps = false
        room.tex.minFilter = LinearFilter
        room.pic = c
      }
      room.tex.needsUpdate = true
      room.key = key
    }
    const u = room.under.uniforms
    u.tRoom.value = room.tex
    u.uUnder.value.set(...(under.match(/[0-9a-f]{2}/gi) ?? ['0', '0', '0']).map(v => parseInt(v, 16) / 255))
    room.under.enabled = this.showRoom
  }

  /** The NFT's block effect and the K1N0's finish on one material of the figure (half = the block's half size) */
  private artify(mat: Material, half: [number, number, number], fx: number, edge: Color, seed = 0) {
    const own = { uHalf: { value: new Vector3(...half) }, uFx: { value: fx }, uEdge: { value: edge } }
    const stuff = this.built?.stuff
    if (stuff && mat instanceof MeshStandardMaterial && !mat.transparent) {
      const b = STUFF_BODY[stuff]
      mat.roughness = b.roughness
      mat.metalness = b.metalness
      mat.envMap = this.scene.environment // its own, so that it can mirror more than the clay does
      mat.envMapIntensity = b.mirror
      if (stuff === 'bronze') { mat.color.copy(bronzeOf(mat.color)); mat.emissiveIntensity *= 0.4 }
      Object.assign(own, { uStuff: { value: stuffNumber(stuff) }, uSeed: { value: new Vector3(seed * 3.7, seed * 1.9, seed * 5.3) } }) // no two blocks from the same piece
    }
    const solid = 'uStuff' in own
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.artU, own)
      sh.vertexShader = ART_VERT_HEAD + '\n' + sh.vertexShader.replace('#include <begin_vertex>', ART_VERT).replace('#include <worldpos_vertex>', ART_VERT_WP)
      sh.fragmentShader = ART_FRAG_HEAD + '\n' + (solid ? STUFF_HEAD + '\n' : '') + sh.fragmentShader.replace('#include <dithering_fragment>', ART_FRAG)
      if (solid) sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', STUFF_FRAG)
    }
    mat.customProgramCacheKey = () => (solid ? 'k1n0-art-solid' : 'k1n0-art')
  }

  /** Riso: a flat copy of a block in the front-left colour, drawn behind it and shifted on the screen */
  private ghost(mesh: Mesh, colour: string) {
    const mat = this.track(new MeshBasicMaterial({ color: col(colour), transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8 }))
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.artU)
      sh.vertexShader = 'uniform float uPx; uniform vec2 uRes;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.xy += vec2(1.2, -0.8) * uPx * 2.0 / uRes * gl_Position.w;')
    }
    mat.customProgramCacheKey = () => 'k1n0-riso'
    const g = new Mesh(mesh.geometry, mat)
    g.userData.ghost = true
    g.raycast = () => undefined // never picked
    mesh.add(g)
    this.ghosts.push(g)
  }

  // ── Build ───────────────────────────────────────────────────
  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x)
    return x
  }

  private clearBuild() {
    this.figure.clear()
    if (this.rain) this.scene.remove(this.rain)
    this.disposables.forEach(x => x.dispose())
    this.disposables = []
    this.bars = []
    this.cubes = []
    this.ghosts = []
    this.films = []
    this.edges = null
    this.voxels = null
    this.rain = null
    this.voxBase = null
    this.voxOff = null
    this.dropField()
  }

  // A planar texture across a part's box (seen from above, like a print on the clay)
  private fillTexture(fill: Fill, region: { x: number; y: number; w: number; h: number }, repeat = false): Texture {
    const t = this.track(new CanvasTexture(paintFill(fill, region, 512)))
    t.colorSpace = SRGBColorSpace
    if (repeat) t.wrapS = t.wrapT = RepeatWrapping
    return t
  }

  private planarUV(geo: BufferGeometry, matrix: Matrix4, region: { x: number; y: number; w: number; h: number }): BufferGeometry {
    const g = this.track(geo.clone())
    const pos = g.attributes.position
    const uv = g.attributes.uv
    const v = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix)
      const cx = CANVAS / 2 + v.x * S
      const cy = CANVAS / 2 + v.z * S
      uv.setXY(i, (cx - region.x) / region.w, 1 - (cy - region.y) / region.h)
    }
    uv.needsUpdate = true
    return g
  }

  private partMaterial(fill: Fill, colour: string | null, line: boolean, glow: number, region: { x: number; y: number; w: number; h: number }): { mat: MeshStandardMaterial; textured: boolean } {
    const textured = !colour && fill.kind !== 'solid'
    const base = colour ? col(colour) : fill.kind === 'solid' ? col(fill.a) : new Color(0xffffff)
    const mat = this.track(new MeshStandardMaterial({ color: base, roughness: 0.52, metalness: 0 }))
    if (textured) mat.map = this.fillTexture(fill, region)
    if (line) {
      // neon tube: a glassy body, the light lives in the edges
      mat.transparent = true
      mat.opacity = 0.16
      mat.depthWrite = false
      mat.emissive = base.clone()
      mat.emissiveIntensity = 0.25
    } else if (glow > 0) {
      // bright colours are already near the bloom threshold: scale the glow by how dark the colour is
      const lum = 0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b
      mat.emissive = base.clone()
      mat.emissiveIntensity = glow * (0.35 + 0.9 * (1 - Math.min(1, lum)))
      if (textured) mat.emissiveMap = mat.map
    }
    return { mat, textured }
  }

  private build(d: KDesign) {
    this.clearBuild()
    this.built = d
    const glow = d.fx.glow
    // the NFT's effects: the finish may lay the K1N0's own colours (centre, front left, front right) on other blocks
    const art = artOf(d), fin = art.finish
    const [k1, k2, k3] = [d.head.cubes[3], d.head.cubes[5], d.head.cubes[6]]
    const dark = (c: string) => { const v = col(c); return 0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b < 0.02 }
    const edgeList: { m: Matrix4; size: [number, number, number]; color: Color; owner: number }[] = []
    const z = (y: number) => -(y - FLAT_CENTER)
    const figBox = { x: 28, y: 18, w: 44, h: 64 }
    const headBox = { x: 28, y: 18, w: 44, h: 34 }

    // Image Wrap: the picture on the targeted parts (vector form). Print = one picture across
    // the K seen from above (its region is the targeted parts' footprint); tile = on every block.
    const how = d.form === 'vector' ? wrapped(d) : null
    const im = how === 'on' ? d.img : null
    const clip = im?.clip ? clipNow(im.clip) : null
    if (im?.clip && !clip) void findClip(im.clip).then(c => { if (c) this.onAsset?.() })
    const pic = im ? loadedImage(im.src) : null
    if (im && !pic) loadImage(im.src).then(() => this.onAsset?.(), () => undefined)
    const seven = how === 'pics' || how === 'words' ? d.seven! : null
    const base: readonly number[] = BASE_CUBES // the three colours of K1N0 stay: a picture dresses the others and the X
    const wants = (p: 'head' | 'body') => !!pic && (im!.target === 'all' || im!.target === p)
    const printBox = im ? (im.target === 'head' ? HEAD_BOX3D : im.target === 'body' ? BODY_BOX3D : FIG_BOX3D) : FIG_BOX3D
    let printTex: Texture | null = null
    const duo: [string, string] = [d.body.fill.a, d.head.cubes[3]]
    const films = new Map<string, Texture>()
    const imageTex = (o: KImage, w: number, h: number, under: string): Texture => {
      if (clip) { // a video: smaller, one texture for all the blocks of a size, drawn again at every new frame
        const k = Math.min(1, 640 / Math.max(w, h)), key = `${w}x${h}${under}`, had = films.get(key)
        if (had) return had
        const c = document.createElement('canvas')
        const draw = () => composeImage(clip.el.readyState >= 2 ? clip.el : pic!, o, w * k, h * k, under, duo, c)
        draw()
        const t = this.track(new CanvasTexture(c))
        t.colorSpace = SRGBColorSpace
        t.generateMipmaps = false
        t.minFilter = LinearFilter
        films.set(key, t)
        this.films.push({ clip, draw, t, seen: clip.el.currentTime })
        return t
      }
      const t = this.track(new CanvasTexture(composeImage(pic!, o, w, h, under, duo)))
      t.colorSpace = SRGBColorSpace
      t.anisotropy = 4
      return t
    }
    /** Five, Words: this block's own picture (on every face; across the X) or its own word (on its top) */
    const ownTex = (i: number | 'x', block: string): Texture | null => {
      const n = (PIC_PLACES as readonly (number | 'x')[]).indexOf(i), p = seven?.pics[n], w = i === 'x' ? '' : seven?.words[i]
      let c: HTMLCanvasElement
      if (how === 'words' && w?.trim()) c = drawWord(seven!, w, block, 512)
      else if (how === 'pics' && p) {
        const el = loadedImage(p)
        if (!el) { loadImage(p).then(() => this.onAsset?.(), () => undefined); return null }
        c = composeImage(el, { ...IMAGE_DEFAULT, ...seven!.frames[n], src: p, w: el.naturalWidth, h: el.naturalHeight }, 800, i === 'x' ? (800 * BODY_BOX3D.h) / BODY_BOX3D.w : 800, block)
      } else return null
      const t = this.track(new CanvasTexture(c))
      t.colorSpace = SRGBColorSpace
      t.anisotropy = 8
      return t
    }
    const imageMaterial = (part: 'head' | 'body', under: string, w = 1, h = 1): MeshStandardMaterial => {
      const o = im!
      let map: Texture
      if (o.mode === 'print') {
        printTex ??= imageTex(o, 1024, (1024 * printBox.h) / printBox.w, under)
        map = printTex
      } else {
        map = imageTex(o, w >= h ? 512 : (512 * w) / h, h > w ? 512 : (512 * h) / w, under)
      }
      const mat = this.track(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0, map }))
      if (glow > 0) { mat.emissive = new Color(0xffffff); mat.emissiveMap = map; mat.emissiveIntensity = glow * 0.5 }
      mat.userData.part = part
      return mat
    }

    if (d.form === 'pixel') {
      const size = d.grid.size
      const cell = CANVAS / size / S
      const cells = d.grid.cells.map((c, i) => ({ c, i })).filter(x => x.c && isHex(x.c))
      const mat = this.track(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0 }))
      if (glow > 0) { mat.emissive = new Color(0xffffff); mat.emissiveIntensity = 0 }
      this.artify(mat, [0.5, 0.5, 0.5], 0, new Color(0xffffff))
      const mesh = this.track(new InstancedMesh(KRenderer.voxelGeo, mat, Math.max(1, cells.length)))
      mesh.count = cells.length
      const s = cell * (1 - d.grid.gap)
      const vb = new Float32Array(cells.length * 4)
      this.voxBase = vb
      this.voxOff = new Float32Array(cells.length * 3)
      cells.forEach(({ c, i }, n) => {
        const gx = i % size
        const gy = Math.floor(i / size)
        this.o.position.set(((gx + 0.5) * CANVAS / size - CANVAS / 2) / S, s / 2, ((gy + 0.5) * CANVAS / size - CANVAS / 2) / S)
        vb.set([this.o.position.x, this.o.position.y, this.o.position.z, s], n * 4)
        this.o.rotation.set(0, 0, 0)
        this.o.scale.set(s, s, s)
        this.o.updateMatrix()
        mesh.setMatrixAt(n, this.o.matrix)
        const cc = col(c)
        mesh.setColorAt(n, glow > 0 ? cc.multiplyScalar(1 + glow * 1.4) : cc)
      })
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData.part = 'pixels'
      this.voxels = mesh
      this.figure.add(mesh)
    } else {
      let xTex: Texture | null = null // one picture across the two bars
      if (d.body.visible) {
        ;[BAR_ANGLE, -BAR_ANGLE].forEach((a, i) => {
          this.o.position.set(0, BAR_Y, z(0))
          this.o.rotation.set(0, a, 0)
          this.o.scale.set(1, 1, 1)
          this.o.updateMatrix()
          const mine = d.body.line ? null : (xTex ??= ownTex('x', d.body.fill.kind === 'solid' ? d.body.fill.a : '#0f0d0a'))
          const pictured = wants('body') || !!mine
          const { mat, textured } = mine
            ? { mat: this.track(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0, map: mine })), textured: true }
            : pictured
            ? { mat: imageMaterial('body', d.body.fill.kind === 'solid' ? d.body.fill.a : '#0f0d0a', BAR_SIZE[0], BAR_SIZE[2]), textured: im!.mode === 'print' }
            : this.partMaterial(d.body.fill, fin === 5 ? k1 : fin === 6 && d.body.fill.kind === 'solid' ? mixHex(d.body.fill.a, k2, 0.6) : null, d.body.line, glow, figBox)
          const region = mine ? BODY_BOX3D : pictured ? printBox : figBox
          const geo = textured ? this.planarUV(KRenderer.barGeo, this.o.matrix, region) : KRenderer.barGeo
          const line = d.body.line && !pictured
          const mesh = new Mesh(geo, mat)
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(this.o.matrix)
          mesh.userData = { part: 'body', base: this.o.matrix.clone(), i }
          if (!i) under(mesh)
          this.artify(mat, [BAR_SIZE[0] / 2, BAR_SIZE[1] / 2, BAR_SIZE[2] / 2], art.fx[7] ?? 0, fin === 1 ? col(k2) : mat.color.clone(), 8 + i)
          if (fin === 12 && !line) this.ghost(mesh, k2) // a neon tube is glass: no solid print behind it
          mesh.castShadow = !line
          mesh.receiveShadow = true
          this.bars.push(mesh)
          this.figure.add(mesh)
          if (line) edgeList.push({ m: this.o.matrix.clone(), size: [...BAR_SIZE], color: mat.color.clone(), owner: 100 + i })
        })
      }
      if (d.head.visible) {
        HEAD.forEach((h, i) => {
          this.o.position.set(h.x, LEVEL[h.level], z(h.y))
          this.o.rotation.set(0, 0, 0)
          this.o.scale.set(1, 1, 1)
          this.o.updateMatrix()
          const own = d.head.useFill ? null : d.head.cubes[i]
          const colour = own && fin === 6 && ![3, 5, 6].includes(i) ? mixHex(own, k3, 0.6) : own
          const mine = d.head.line ? null : ownTex(i, colour ?? (d.head.fill.kind === 'solid' ? d.head.fill.a : '#0f0d0a'))
          const pictured = (wants('head') && base.includes(i)) || !!mine
          const { mat, textured } = mine
            ? { mat: this.track(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0, map: mine })), textured: false }
            : pictured
            ? { mat: imageMaterial('head', colour ?? (d.head.fill.kind === 'solid' ? d.head.fill.a : '#0f0d0a')), textured: im!.mode === 'print' }
            : this.partMaterial(d.head.fill, colour, d.head.line, glow, headBox)
          const region = pictured ? printBox : headBox
          const geo = textured ? this.planarUV(KRenderer.cubeGeo, this.o.matrix, region) : mine && how === 'words' ? KRenderer.wordGeo : KRenderer.cubeGeo
          const line = d.head.line && !pictured
          const mesh = new Mesh(geo, mat)
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(this.o.matrix)
          mesh.userData = { part: 'head', base: this.o.matrix.clone(), i, row: h.level }
          const edge = own ?? (d.head.fill.kind === 'solid' ? d.head.fill.a : k1)
          this.artify(mat, [CUBE_SIZE[0] / 2, CUBE_SIZE[1] / 2, CUBE_SIZE[2] / 2], art.fx[i] ?? 0, col(fin === 1 && dark(edge) ? k1 : edge), i + 1)
          if (fin === 12 && !line) this.ghost(mesh, k2) // a neon tube is glass: no solid print behind it
          mesh.castShadow = !line
          mesh.receiveShadow = true
          this.cubes.push(mesh)
          this.figure.add(mesh)
          if (line) edgeList.push({ m: this.o.matrix.clone(), size: [...CUBE_SIZE], color: mat.color.clone(), owner: i })
        })
      }
    }

    // Neon edges: thin bars along the rounded edges of each block, bright enough for the bloom
    if (edgeList.length) {
      const mat = this.track(new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
      const n = edgeList.length * 36 // per block: 12 edges + 24 corner chords
      const mesh = this.track(new InstancedMesh(KRenderer.thinGeo, mat, n))
      const base: Matrix4[] = []
      const owner: number[] = []
      const t = 0.055
      let k = 0
      const brightness = 1.6 + glow * 2.4
      // the outline follows the clay's rounded edges: each edge runs along the middle of its fillet (45°),
      // and at every corner three short chords meet on the corner's rounding, so no sharp corner shows
      const q = new Quaternion(), X = new Vector3(1, 0, 0), dir = new Vector3()
      const bar = (p0: Vector3, p1: Vector3) => {
        dir.subVectors(p1, p0)
        const len = dir.length()
        this.o.position.addVectors(p0, p1).multiplyScalar(0.5)
        this.o.quaternion.copy(q.setFromUnitVectors(X, dir.normalize()))
        this.o.scale.set(len + t, t, t)
        this.o.updateMatrix()
        return this.o.matrix.clone()
      }
      const segs: [Matrix4, number, Color][] = []
      for (const e of edgeList) {
        const r = e.size[0] > 2 ? 0.1 : 0.085 // as the clay: RoundedBoxGeometry radius of the X / the head
        const H = e.size.map(v => v / 2)
        const m45 = (v: number) => v - r + r / Math.SQRT2 // the middle of a fillet, on one axis
        const corner = (v: number) => v - r + r / Math.sqrt(3) // the middle of a corner's rounding
        for (let ax = 0; ax < 3; ax++) {
          const [u, w] = [0, 1, 2].filter(a => a !== ax)
          for (const a of [-1, 1]) for (const b of [-1, 1]) {
            const p0 = new Vector3(), p1 = new Vector3()
            p0.setComponent(u, a * m45(H[u])).setComponent(w, b * m45(H[w])).setComponent(ax, -(H[ax] - r))
            p1.copy(p0).setComponent(ax, H[ax] - r)
            segs.push([e.m.clone().multiply(bar(p0, p1)), e.owner, e.color])
            for (const end of [p0, p1]) { // chord from the edge's end to the corner's middle
              const c = new Vector3()
              for (let i = 0; i < 3; i++) c.setComponent(i, Math.sign(end.getComponent(i) || 1) * corner(H[i]))
              c.setComponent(ax, Math.sign(end.getComponent(ax)) * corner(H[ax]))
              segs.push([e.m.clone().multiply(bar(end, c)), e.owner, e.color])
            }
          }
        }
      }
      this.o.quaternion.identity()
      for (const [m, own, c] of segs) {
        base.push(m)
        owner.push(own)
        mesh.setMatrixAt(k, m)
        mesh.setColorAt(k, c.clone().multiplyScalar(brightness))
        k++
      }
      mesh.frustumCulled = false
      this.edges = { mesh, base, owner }
      this.figure.add(mesh)
    }

    if (this.touch?.field) this.buildField(d)

    // Pixel rain: voxels falling onto the floor in the K's colours, around the figure, never through it
    if (d.anim.loops.includes('rain') || art.bg === 5) {
      const n = 30
      const mat = this.track(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52 }))
      const mesh = this.track(new InstancedMesh(KRenderer.voxelGeo, mat, n))
      const tones = [d.head.cubes[3], d.head.cubes[5], d.form === 'pixel' ? '#fbc500' : d.head.cubes[0]]
      for (let i = 0; i < n; i++) mesh.setColorAt(i, col(tones[i % 3]))
      mesh.castShadow = false // their shadows would dot the K itself
      mesh.frustumCulled = false
      this.rain = mesh
      this.scene.add(mesh)
    }
  }

  private dropField() {
    for (const m of this.field ? [this.field.mesh, ...this.field.far] : []) { this.scene.remove(m); m.dispose(); (m.material as Material).dispose() }
    this.field = null
  }
  // A voxel field on the floor around the K (K Motion, Touch), in ink with a few head colours. The blocks near K1N0 make
  // way; past them it goes on, still, as far as the eye sees, until the fog has taken it into the background
  private buildField(d: KDesign) {
    this.dropField()
    const n = 30
    const step = 0.5
    const list: [number, number][] = []
    for (let gz = 0; gz < n; gz++) for (let gx = 0; gx < n; gx++) {
      const x = (gx - (n - 1) / 2) * step
      const zz = (gz - (n - 1) / 2) * step
      if (Math.abs(x) < 2.35 && zz > -3.35 && zz < 2.4) continue // leave the figure its space
      list.push([x, zz])
    }
    const mat = this.track(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52 }))
    const mesh = this.track(new InstancedMesh(KRenderer.voxelGeo, mat, list.length))
    const base = new Float32Array(list.length * 4)
    const edge = (n * step) / 2, out: [number, number][] = [], END = 27 // where the fog is whole, from any side
    for (let x = step / 2 - END; x < END; x += step) for (let z = step / 2 - END; z < END; z += step) if ((Math.abs(x) > edge || Math.abs(z) > edge) && x * x + z * z < END * END) out.push([x, z])
    const round = (c: [number, number]) => c[0] * c[0] + c[1] * c[1] < 170 // past this nobody sees that an edge is round: twelve faces a block
    const rings = [out.filter(round), out.filter(c => !round(c))]
    const far = rings.map((r, k) => this.track(new InstancedMesh(k ? KRenderer.boxGeo : KRenderer.farGeo, mat, r.length)))
    const ink = d.form === 'pixel' ? '#0f0d0a' : d.body.fill.a
    const tones = [d.head.cubes[3], d.head.cubes[5], d.head.cubes[0]]
    const size = (i: number) => 0.3 + hash(i * 2.7) * 0.08
    const tone = (i: number) => { const r = hash(i * 9.1 + 5); return col(r < 0.08 ? tones[0] : r < 0.16 ? tones[1] : r < 0.2 ? '#fbc500' : r < 0.6 ? ink : tones[2]) }
    list.forEach(([x, zz], i) => { const sz = size(i); base.set([x, sz / 2, zz, sz], i * 4); mesh.setColorAt(i, tone(i)) })
    rings.forEach((r, j) => r.forEach(([x, zz], k) => { const i = k + 5000 * (j + 1), sz = size(i); far[j].setMatrixAt(k, this.m.makeScale(sz, sz, sz).setPosition(x, sz / 2, zz)); far[j].setColorAt(k, tone(i)) }))
    mesh.castShadow = mesh.receiveShadow = true
    for (const m of [mesh, ...far]) m.frustumCulled = false
    this.field = { mesh, base, off: new Float32Array(list.length * 3), far }
    this.scene.add(mesh, ...far)
  }

  setTouch(opts: TouchOptions | null) {
    const fieldChanged = (opts?.field ?? false) !== (this.touch?.field ?? false)
    this.touch = opts
    if (fieldChanged) {
      if (opts?.field && this.built) this.buildField(this.built)
      else this.dropField()
    }
  }

  // Pointer in client coordinates; the hit point is on a plane at the height of the blocks
  setPointer(clientX: number, clientY: number, active: boolean) {
    this.hitOn = false
    if (!active) return
    const r = this.canvas.getBoundingClientRect()
    const p = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(p, this.camera)
    const ray = this.ray.ray
    if (Math.abs(ray.direction.y) < 1e-4) return
    const k = (0.6 - ray.origin.y) / ray.direction.y
    if (k <= 0) return
    this.hit.copy(ray.origin).addScaledVector(ray.direction, k)
    this.hitOn = true
  }

  // Pointer in normalised stage coordinates (-1..1), for the keyboard and the demo path
  setPointerNdc(x: number, y: number, active: boolean) {
    const r = this.canvas.getBoundingClientRect()
    this.setPointer(r.left + ((x + 1) / 2) * r.width, r.top + (1 - (y + 1) / 2) * r.height, active)
  }

  private touchTarget(x: number, z: number, out: Vector3) {
    out.set(0, 0, 0)
    const T = this.touch
    if (!T || !this.hitOn) return out
    const dx = x - this.hit.x
    const dz = z - this.hit.z
    const d = Math.hypot(dx, dz)
    const R = T.radius
    if (T.mode === 'ripple') {
      const fall = Math.max(0, 1 - d / (R * 2.2))
      out.y = Math.max(0, Math.sin(d * 3.2 - this.touchTime * 7)) * fall * T.strength * 0.55
      return out
    }
    if (d >= R) return out
    const f = (R - d) / R
    const ease = f * f * (3 - 2 * f)
    if (T.mode === 'lift') { out.y = ease * T.strength * 1.5; return out }
    const dir = d > 1e-4 ? 1 / d : 0
    const k = T.mode === 'pull' ? -Math.min(d, f * T.strength * 0.8) : f * T.strength * 1.1 // the home page's push
    out.set(dx * dir * k, ease * T.strength * (T.mode === 'pull' ? 0.35 : 0.45), dz * dir * k)
    return out
  }

  // Advance the touch physics by dt seconds (call once per frame before render)
  // Returns how much moved, so callers can skip frames once everything has settled.
  step(dt: number): number {
    const T = this.touch
    if (!T) return 0
    this.touchTime += dt
    let moved = 0
    const a = 1 - Math.exp(-dt * T.ease)
    const head = T.parts !== 'body'
    const body = T.parts !== 'head'
    const follow = (off: Vector3, x: number, z: number, on: boolean) => {
      if (on) this.touchTarget(x, z, this.tmpV)
      else this.tmpV.set(0, 0, 0)
      moved += off.distanceTo(this.tmpV) * a
      off.lerp(this.tmpV, a)
    }
    // each bar reacts around the point of the X nearest to the pointer, so both arms can move
    this.bars.forEach((_, i) => {
      const ang = i === 0 ? BAR_ANGLE : -BAR_ANGLE
      const ux = Math.cos(ang)
      const uz = -Math.sin(ang)
      const cz = FLAT_CENTER
      const tt = Math.max(-BAR_SIZE[0] / 2, Math.min(BAR_SIZE[0] / 2, (this.hit.x) * ux + (this.hit.z - cz) * uz))
      follow(this.barOff[i], tt * ux, cz + tt * uz, body)
    })
    this.cubes.forEach(c => {
      const i = c.userData.i as number
      const h = HEAD[i]
      follow(this.cubeOff[i], h.x, -(h.y - FLAT_CENTER), head)
    })
    const flow = (base: Float32Array, off: Float32Array) => {
      for (let i = 0, n = base.length / 4; i < n; i++) {
        this.touchTarget(base[i * 4], base[i * 4 + 2], this.tmpV)
        moved += (Math.abs(this.tmpV.x - off[i * 3]) + Math.abs(this.tmpV.y - off[i * 3 + 1]) + Math.abs(this.tmpV.z - off[i * 3 + 2])) * a
        off[i * 3] += (this.tmpV.x - off[i * 3]) * a
        off[i * 3 + 1] += (this.tmpV.y - off[i * 3 + 1]) * a
        off[i * 3 + 2] += (this.tmpV.z - off[i * 3 + 2]) * a
      }
    }
    if (this.voxBase && this.voxOff) flow(this.voxBase, this.voxOff)
    if (this.field) flow(this.field.base, this.field.off)
    return moved + (T.mode === 'ripple' && this.hitOn ? 1 : 0)
  }

  // ── Per frame ───────────────────────────────────────────────
  private camKey = ''
  private placeCamera(c: Cam, room: KImage | null = null) {
    const key = `${c.yaw}|${c.pitch}|${c.zoom}${room ? `|${room.kx}|${room.ky}|${room.ks}|${room.sun}` : ''}`
    if (key === this.camKey) return
    this.camKey = key
    if (room) { // K1N0 in its square, the square anywhere on the picture: the same view, never cut at its edges
      const q = room.ks * Math.min(this.w, this.h)
      this.camera.setViewOffset(q, q, q / 2 - room.kx * this.w, q / 2 - room.ky * this.h, this.w, this.h)
      this.artU.uPx.value = q / 100
      c = { ...c, zoom: 1 }
    } else if (this.camera.view?.enabled) { this.camera.clearViewOffset(); this.artU.uPx.value = this.size / 100 }
    // in a photograph the light stays where it is while K1N0 is turned
    const a = room ? ((c.yaw + room.sun) * Math.PI) / 180 : 0
    this.key.position.set(-7 * Math.cos(a) - 4.9 * Math.sin(a), 18, 7 * Math.sin(a) - 4.9 * Math.cos(a))
    const yaw = (c.yaw * Math.PI) / 180
    const pitch = (c.pitch * Math.PI) / 180
    const r = DIST / (c.zoom || 1)
    this.camera.position.set(
      TARGET.x + r * Math.cos(pitch) * Math.sin(yaw),
      TARGET.y + r * Math.sin(pitch),
      TARGET.z + r * Math.cos(pitch) * Math.cos(yaw),
    )
    this.camera.lookAt(TARGET)
    this.camera.updateMatrixWorld()
    // low views see the horizon: fade the floor into the background colour far away
    this.fog.near = r + 5
    this.fog.far = r + 24
  }

  // Only what changes the meshes rebuilds them; the floor, FX, motion and the camera are
  // applied per frame, so sliders and orbiting never rebuild geometry.
  private keyFor: KDesign | null = null
  private keyStr = ''
  private keyWaiting = false
  private builtKey = ''
  private keyOf(d: KDesign): string {
    // rebuild once a picture has decoded, a video has opened, the letters have come
    const how = wrapped(d), s = d.seven
    const waiting = (how === 'on' && (!loadedImage(d.img!.src) || (!!d.img!.clip && !clipNow(d.img!.clip)))) || (how === 'pics' && s!.pics.some(p => p && !loadedImage(p))) || (how === 'words' && this.ready !== s!.font)
    if (how === 'words' && waiting) void this.letters(s!).then(() => this.onAsset?.())
    if (d === this.keyFor && waiting === this.keyWaiting && this.keyStr) return this.keyStr
    this.keyFor = d
    this.keyWaiting = waiting
    const img = how === 'on' ? { ...d.img, src: signOf(d.img!.src), ok: !waiting } : how === 'pics' ? [s!.pics.map(p => p && signOf(p) + !!loadedImage(p)), s!.frames] : how === 'words' ? [s!.words, s!.font, s!.ink, waiting] : 0
    const a = artOf(d)
    this.keyStr = JSON.stringify([d.form, d.body, d.head, d.fx.glow, d.anim.loops.includes('rain') || a.bg === 5, d.form === 'pixel' ? d.grid : 0, img, a.fx, a.finish, d.stuff ?? 0])
    return this.keyStr
  }

  render(d: KDesign, t = 0, o: { selected?: PartId | null; cam?: Cam | null; glitch?: Glitch | null; spot?: Partial<KImage> | null; levels?: ArrayLike<number> | null } = {}) {
    const bk = this.keyOf(d)
    if (bk !== this.builtKey || !this.built) { this.build(d); this.builtKey = bk }
    this.built = d
    const behind = roomOf(d), room = behind && o.spot ? { ...behind, ...o.spot } : behind
    this.openRoom(!!room)
    if (room) this.hangRoom(room, d.bg.fill.a)
    for (const f of this.films) if (f.clip.el.readyState >= 2 && f.clip.el.currentTime !== f.seen) { f.seen = f.clip.el.currentTime; f.draw(); f.t.needsUpdate = true }
    this.placeCamera(o.cam ?? d.cam ?? CAM_DEFAULT, room)
    const field = d.bg.visible && !room // the floor of K1N0: a picture takes its place
    const has = (l: KDesign['anim']['loops'][number]) => d.anim.loops.includes(l)
    const P = periodOf(d) > 0 ? periodOf(d) : 1
    const ph = (((t % P) + P) % P) / P
    const art = artOf(d)
    const u5 = 0.5 - 0.5 * Math.cos(TAU * ph) // the NFT's motions breathe in and out once per loop

    // Background / floor
    const scene = this.scene
    if (!field) {
      scene.background = null
      this.renderer.setClearColor(0x000000, 0)
      this.floor.visible = false
    } else if (d.bg.fill.kind === 'solid') {
      scene.background = col(d.bg.fill.a)
      // a background effect needs the floor: the plain colour, drawn with the effect
      this.floor.visible = art.bg > 0
      if (this.floor.visible && this.floor.userData.key !== d.bg.fill.a) {
        this.floor.material.map?.dispose()
        this.floor.material.map = null
        this.floor.material.color.copy(col(d.bg.fill.a))
        this.floor.material.needsUpdate = true
        this.floor.userData.key = d.bg.fill.a
      }
    } else {
      scene.background = col(d.bg.fill.a)
      const key = JSON.stringify(d.bg.fill)
      if (this.floor.userData.key !== key) {
        this.floor.material.map?.dispose()
        const region = { x: CANVAS / 2 - FLOOR / 2, y: CANVAS / 2 - FLOOR / 2, w: FLOOR, h: FLOOR }
        const tex = new CanvasTexture(paintFill(d.bg.fill, region, 2048))
        tex.colorSpace = SRGBColorSpace
        tex.wrapS = tex.wrapT = ClampToEdgeWrapping
        tex.anisotropy = 4
        this.floor.material.map = tex
        this.floor.material.color.setHex(0xffffff)
        this.floor.material.needsUpdate = true
        this.floor.userData.key = key
      }
      this.floor.visible = true
    }
    const bgc = room ? this.tmpC.copy(this.room!.tint) : d.bg.visible ? col(d.bg.fill.a) : this.tmpC.setHex(0xfbc500)
    // Spotlight: the room is dark around the light on K1N0, the horizon too
    if (field && art.bg === 11) { bgc.multiplyScalar(0.38); scene.background = bgc.clone() }
    this.floorU.uBg.value = art.bg
    this.floorU.uK1.value.copy(col(d.head.cubes[3]))
    const L = col(d.bg.visible ? d.bg.fill.a : '#fbc500')
    this.floorU.uPat.value.setHex(0.2126 * L.r + 0.7152 * L.g + 0.0722 * L.b < 0.17 ? 0xffffff : 0x0f0d0a) // setHex already turns sRGB into linear
    this.hemi.groundColor.copy(bgc)
    this.fog.color.copy(bgc)
    scene.fog = field ? this.fog : null // a transparent canvas has no horizon to fade into
    // on a transparent canvas the shadow is plain black: a tinted shadow at low alpha comes out as a
    // yellow glow once the canvas is read back (premultiplied alpha)
    if (field) this.catcher.material.color.copy(bgc).multiplyScalar(0.28)
    else this.catcher.material.color.setHex(0x000000)
    this.catcher.material.opacity = room ? room.shade * 0.72 : art.finish === 3 ? 0.8 : 0.22 + d.fx.depth * 0.38

    // Motion of the whole figure
    let lift = 0
    let tilt = 0
    let turn = 0
    if (has('bounce')) lift += Math.sin(Math.PI * ph) * 1.3
    if (has('float')) { lift += 0.3 + Math.sin(TAU * ph) * 0.3; tilt = Math.sin(TAU * ph + Math.PI / 2) * 0.05 }
    if (has('spin')) turn = ph * TAU // a full turn, seamless
    if (art.motion === 1) lift += u5 * 0.6
    if (art.motion === 2) turn += 0.09 * Math.sin(TAU * ph)
    // K Motion, Sound: the whole body goes with the beat
    const pose = o.levels ? dance(o.levels, this.pose) : null
    if (pose) lift += pose.lift
    this.figure.position.set(0, lift, 0)
    this.figure.rotation.set(tilt, turn, 0)
    this.figure.scale.setScalar((art.motion === 3 ? 1 + 0.06 * u5 : 1) * (pose?.size ?? 1))

    // the head opens from its centre block
    const open = pose?.open ?? 0, ox = (i: number) => HEAD[i].x * open, oz = (i: number) => (HEAD[3].y - HEAD[i].y) * open

    // Head wave and blink
    const offs = this.offs.fill(0)
    const squash = this.squash.fill(1)
    // The X lies under the head: its Float is lower than a block's, and the two front blocks, which rest on it,
    // rise at least as much (they stayed down, and the X came through them)
    const xm = this.artMove(art.fx[7] ?? 0, ph, 7)
    xm[1] *= 0.6
    // under a finger too (K Motion, Touch): the head never goes under a bar that was lifted
    const held = Math.max(this.barOff[0].y, this.barOff[1].y)
    for (const c of this.cubes) {
      const i = c.userData.i as number
      if (has('wave')) offs[i] = Math.sin(TAU * (ph - i / 7)) * 0.14 + 0.14 // gentle: the head stays one figure
      if (has('blink') && c.userData.row === 2) squash[i] = 1 - 0.55 * Math.max(0, 1 - Math.abs(ph - 0.5) / 0.06) // narrows, never vanishes
      const jx = this.artMove(art.fx[i] ?? 0, ph, i)
      offs[i] += c.userData.row === 2 ? Math.max(jx[1], xm[1]) : jx[1]
      const to = this.cubeOff[i]
      // K Motion, Sound: each block rises with its own part of the music, as far as the ones it touches let it, and lights up
      if (pose) offs[i] += pose.off[i]
      this.lit(c, o.levels?.[i + 7] ?? 0, !!o.levels) // the seven lights come after the seven heights: slower, they never flash
      offs[i] += Math.max(to.y, held - [0.1, 0.2, 0][c.userData.row as number])
      this.m.makeTranslation(to.x + jx[0] + ox(i), offs[i], to.z + oz(i)).multiply(c.userData.base as Matrix4)
      if (squash[i] !== 1) this.m.multiply(this.scaleM.makeScale(1, squash[i], 1))
      c.matrix.copy(this.m)
      c.matrixWorldNeedsUpdate = true
    }
    for (const b of this.bars) {
      const to = this.barOff[b.userData.i as number]
      b.matrix.copy(this.m.makeTranslation(to.x + xm[0], to.y + xm[1], to.z).multiply(b.userData.base as Matrix4))
      b.matrixWorldNeedsUpdate = true
    }
    if (this.edges) {
      const { mesh, base, owner } = this.edges
      base.forEach((b, k) => {
        const i = owner[k]
        const to = i >= 100 ? this.barOff[i - 100] : this.cubeOff[i]
        const [x, y, z] = i >= 100 ? [xm[0], xm[1] + to.y, 0] : [this.artMove(art.fx[i] ?? 0, ph, i)[0] + ox(i), offs[i], oz(i)]
        this.m.makeTranslation(to.x + x, y, to.z + z).multiply(b)
        mesh.setMatrixAt(k, this.m)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    // each voxel at its own height, by a hair: pulled one over the other, two level tops would flicker
    const placeAll = (mesh: InstancedMesh, base: Float32Array, off: Float32Array) => {
      for (let i = 0, n = base.length / 4; i < n; i++) {
        const sz = base[i * 4 + 3]
        this.o.position.set(base[i * 4] + off[i * 3], base[i * 4 + 1] + off[i * 3 + 1] + ((i * 0.618) % 1) * 0.006, base[i * 4 + 2] + off[i * 3 + 2])
        this.o.rotation.set(0, 0, 0)
        this.o.scale.set(sz, sz, sz)
        this.o.updateMatrix()
        mesh.setMatrixAt(i, this.o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    if (this.voxels && this.voxBase && this.voxOff && this.touch) placeAll(this.voxels, this.voxBase, this.voxOff)
    if (this.field) { placeAll(this.field.mesh, this.field.base, this.field.off); for (const m of this.field.far) m.visible = field } // on nothing, or in a picture, there is no horizon to fade into

    // No selection tint on the clay: the brand colours (the ink above all) must read the same
    // on every part. The selected part shows in the Layers panel instead.

    // Rain
    if (this.rain) {
      for (let i = 0; i < this.rain.count; i++) {
        const sz = 0.18 + hash(i * 7.3 + 1) * 0.16
        const speed = 1 + Math.floor(hash(i * 3.1 + 2) * 2)
        const fall = (hash(i * 1.7 + 3) + ph * speed) % 1
        // keep a clear lane over the K (|x| < 2.6): the drops fall at its sides and behind it
        const side = hash(i + d.fx.seed) < 0.5 ? -1 : 1
        const x = side * (2.6 + hash(i * 2.9 + d.fx.seed) * 2.2)
        this.o.position.set(x, 9 - fall * 9 + sz / 2, (hash(i * 5.3 + 4) - 0.5) * 8)
        this.o.rotation.set(fall * 3, fall * 2, 0)
        this.o.scale.setScalar(sz)
        this.o.updateMatrix()
        this.rain.setMatrixAt(i, this.o.matrix)
      }
      this.rain.instanceMatrix.needsUpdate = true
    }

    // Post: bloom (glow, pulse) and the FX pass (pixel, glitch, grain, scanlines, scan band)
    let glow = d.fx.glow
    if (has('pulse')) glow = (glow || 0.6) * (0.3 + 0.7 * (0.5 - 0.5 * Math.cos(TAU * ph)))
    const neon = d.form === 'vector' && ((d.body.visible && d.body.line) || (d.head.visible && d.head.line))
    this.bloom.strength = neon ? Math.max(0.55, glow * 1.3) : art.finish === 1 ? Math.max(0.28, glow * 1.3) : glow * 0.75
    let glitch = d.fx.glitch
    let seed = d.fx.seed % 997
    if (has('glitch')) {
      const step = Math.floor(ph * 12)
      seed += step * 13
      glitch = hash(step + d.fx.seed) > 0.5 ? Math.max(glitch, 0.4) : glitch * 0.25
    }
    const u = this.fxPass.uniforms
    // at most ~3 pixels across a head block, so the K keeps its shape
    u.uPixel.value = d.fx.pixel > 0 ? Math.max(2, this.artU.uPx.value * (1 + d.fx.pixel * 2.6)) : art.finish === 7 ? Math.max(2, this.artU.uPx.value * 2) : 0
    u.uGlitch.value = glitch
    u.uGrain.value = d.fx.grain
    u.uScan.value = d.fx.scan
    u.uBand.value = has('scan') ? 1 - (ph * 1.12 - 0.06) : -1
    u.uSeed.value = seed

    // the NFT's effects: loop phase, finish and the key light as seen from the camera
    this.artU.uT.value = ph
    this.artU.uFin.value = art.finish
    this.artU.uLd.value.copy(this.key.position).normalize().transformDirection(this.camera.matrixWorldInverse)
    this.bloom.enabled = this.bloom.strength > 0.001
    this.bloom.compositeMaterial.uniforms.uClear.value = field || room ? 0 : 1
    this.bloom.blendMaterial.blending = field ? AdditiveBlending : CustomBlending
    // over a picture the glow is laid apart (room-shader.ts): here it adds nothing
    Object.assign(this.bloom.blendMaterial, room ? { blendSrc: ZeroFactor, blendDst: OneFactor } : { blendSrc: OneFactor, blendDst: OneFactor })
    if (this.room) {
      const v = this.room.over.uniforms
      v.uGlow.value = this.bloom.enabled ? 1 : 0
      v.tGlow.value = this.bloom.enabled ? this.bloom.renderTargetsHorizontal[0].texture : null
    }
    this.fxPass.enabled = u.uPixel.value > 0 || glitch > 0 || d.fx.grain > 0 || d.fx.scan > 0 || u.uBand.value >= 0
    this.glitchPass.enabled = !!o.glitch && setGlitch(this.glitchPass.uniforms, o.glitch, d, ph, P)
    this.composer.render()
  }

  /** Sound: a block gives its own colour off as light, as loud as its part of the music (never a flash: bands.ts) */
  private lit(c: Mesh, v: number, on: boolean) {
    const m = c.material as MeshStandardMaterial, u = c.userData as { rest?: { e: Color; k: number } }
    if (!on) { if (u.rest) { m.emissive.copy(u.rest.e); m.emissiveIntensity = u.rest.k; delete u.rest } return }
    u.rest ??= { e: m.emissive.clone(), k: m.emissiveIntensity }
    if (m.map) { if (m.emissiveMap !== m.map) { m.emissiveMap = m.map; m.needsUpdate = true } m.emissive.setHex(0xffffff) } else m.emissive.copy(m.color)
    // a block with no light of its own has black at strength 1: that is not a light to keep
    m.emissiveIntensity = Math.max(u.rest.e.r + u.rest.e.g + u.rest.e.b > 0 ? u.rest.k : 0, v * 0.55)
  }

  /** The same glitch on a picture drawn elsewhere (the flat mark), left on this canvas; false: nothing to change now */
  glitchOn(picture: HTMLCanvasElement, d: KDesign, t: number, g: Glitch): boolean {
    const P = periodOf(d) > 0 ? periodOf(d) : 1
    const u = this.glitchPass.uniforms
    if (!setGlitch(u, g, d, (((t % P) + P) % P) / P, P)) return false
    const tex = new CanvasTexture(picture)
    tex.premultiplyAlpha = true // as the canvas it goes to
    tex.generateMipmaps = false
    tex.minFilter = LinearFilter
    u.tDiffuse.value = tex
    this.renderer.setRenderTarget(null)
    this.glitchQuad.render(this.renderer)
    u.tDiffuse.value = null
    tex.dispose()
    return true
  }

  /** A block's own motion from its NFT effect: Float lifts it in turn, Glitch jolts it sideways ([x, y] in world units) */
  private artMove(fx: number, ph: number, i: number): [number, number] {
    if (fx === 4) return [0, (0.5 - 0.5 * Math.cos(TAU * (ph - i * 0.12))) * 0.4]
    if (fx === 8) { const h = Math.sin((Math.floor(ph * 14) + i) * 43.1) * 91.3; return [(h - Math.floor(h)) > 0.86 ? 0.12 : 0, 0] }
    return [0, 0]
  }

  // Which part is under a pointer position (client coords)
  pick(clientX: number, clientY: number): Picked | 'bg' {
    const r = this.canvas.getBoundingClientRect()
    const p = new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(p, this.camera)
    const hits = this.ray.intersectObjects(this.figure.children, false)
    for (const h of hits) {
      const part = h.object.userData.part as Picked | undefined
      if (part) return part
    }
    return 'bg'
  }

  /** after a large picture: its memory goes back at once */
  rest() {
    this.showRoom = true
    this.openRoom(false)
    this.setSize(512)
  }

  toBlob(type = 'image/png'): Promise<Blob> {
    return new Promise((res, rej) => this.canvas.toBlob(b => (b ? res(b) : rej(new Error('Export failed.'))), type))
  }

  // The figure as a binary glTF (GLB): bars, head cubes or voxels with their colours
  async exportGLB(d: KDesign): Promise<Blob> {
    await this.prepare(d)
    this.render(d, 0)
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    const out = new Group()
    out.name = d.name || 'K'
    this.figure.updateMatrixWorld(true)
    for (const child of this.figure.children) {
      const c = child.clone()
      c.children.filter(g => g.userData.ghost).forEach(g => c.remove(g)) // the Riso print is a look, not a part
      c.matrixAutoUpdate = false
      c.matrix.copy(child.matrix)
      out.add(c)
    }
    const data = await new GLTFExporter().parseAsync(out, { binary: true })
    return new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' })
  }

  /** The light of the room around K1N0, drawn once into a texture */
  private light() {
    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
  }
  // the browser took the GPU away (a phone does it to a page in the background) and gave it back: three.js brings
  // its own state back, not what was drawn into textures; then the owner draws again
  private restored = () => { this.light(); this.builtKey = ''; if (this.room) this.room.key = ''; this.onAsset?.() }
  get lost() { return this.renderer.getContext().isContextLost() }

  dispose() {
    this.canvas.removeEventListener('webglcontextrestored', this.restored)
    this.openRoom(false)
    this.clearBuild()
    this.floor.material.map?.dispose()
    this.floor.geometry.dispose()
    this.floor.material.dispose()
    this.catcher.geometry.dispose()
    this.catcher.material.dispose()
    this.scene.environment?.dispose()
    this.composer.dispose()
    this.glitchPass.dispose()
    this.glitchQuad.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

// One offscreen renderer for thumbnails and exports (browsers cap the number of WebGL contexts)
let shared: KRenderer | null = null
/** can this browser draw in 3D? (asked once: a shared renderer that exists is the answer) */
let can: boolean | null = null
export function webgl(): boolean {
  if (can === null) {
    try { shared ??= new KRenderer(); can = true } catch { can = false }
  }
  return can
}
let queue: Promise<unknown> = Promise.resolve()
export function withShared<T>(fn: (r: KRenderer) => Promise<T> | T): Promise<T> {
  const run = queue.then(() => {
    if (shared?.lost) shared = null // taken away while the page was in the background
    return fn((shared ??= new KRenderer()))
  })
  queue = run.catch(() => undefined)
  return run
}

const thumbCache = new Map<string, string>()
export function renderThumb(d: KDesign, size: number): Promise<string> {
  const key = size + JSON.stringify(d)
  const hit = thumbCache.get(key)
  if (hit) return Promise.resolve(hit)
  return withShared(async r => {
    await r.prepare(d)
    const f = frameOf(d, size)
    r.setSize(f.w, f.h)
    r.render(stillOf(d), 0)
    const url = r.canvas.toDataURL('image/png')
    if (thumbCache.size > 80) thumbCache.clear()
    thumbCache.set(key, url)
    return url
  })
}

export type { Material }
