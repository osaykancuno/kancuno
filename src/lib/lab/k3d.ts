// The K in 3D: the same clay figure, light and camera as the home page (src/lib/world),
// built from a K design. Browser-only: import it dynamically (it pulls in three.js).
// Time-driven like render.ts: frame N of a loop is render(d, N / fps), so exports loop seamlessly.
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, ClampToEdgeWrapping, Color, CustomBlending, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, OneFactor, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Raycaster, RepeatWrapping, Scene,
  ShadowMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type BufferGeometry, type Material, type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { CANVAS } from './base'
import { artOf, periodOf, type Fill, type KDesign, type PartId } from './design'
import { CAM_DEFAULT, type Cam } from './orbit'
import { composeImage, loadedImage, loadImage, type KImage } from './image'
import { BAR_ANGLE, BAR_SIZE, BAR_Y, BODY_BOX3D, CUBE_SIZE, FIG_BOX3D, FLAT_CENTER, HEAD3D as HEAD, HEAD_BOX3D, LEVEL, S } from './layout3d'
import { isHex } from './validate'

// Camera: the home hero's view (0, 12.4, 3.65) -> (0, 0, 0.1), expressed as an orbit
const TARGET = new Vector3(0, 0, 0.1)
const DIST = Math.hypot(12.4, 3.55)

const FLOOR = 240 // canvas units of floor under the K (wide enough for low orbit views)
const TAU = Math.PI * 2
const hash = (k: number) => {
  const x = Math.sin(k * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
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
// vLoc is the position inside the block (-1..1 on each axis): near ±1 on two axes = an edge.
const INK_L = 'vec3(.0025)' // the ink #0f0d0a, linear
const ART_VERT_HEAD = /* glsl */ `uniform vec3 uHalf; varying vec3 vLoc; varying vec3 vWp;`
const ART_VERT = /* glsl */ `#include <begin_vertex>
vLoc = position / uHalf;`
const ART_VERT_WP = /* glsl */ `#include <worldpos_vertex>
vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`
const ART_FRAG_HEAD = /* glsl */ `uniform float uT, uFin, uPx, uFx; uniform vec3 uLd, uEdge; varying vec3 vLoc; varying vec3 vWp;
float ah2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }`
// (the Shimmer and Metal sweeps travel ±6 here, ±3 on-chain: they start and end off the figure, so GIF loops never jump)
const ART_FRAG = /* glsl */ `#include <dithering_fragment>
{
  vec3 k = diffuseColor.rgb, lit = gl_FragColor.rgb;
  float d = max(dot(normalize(normal), uLd), 0.0), pu = 0.5 - 0.5 * cos(6.2832 * uT), F = uFin, e = uFx;
  vec3 av = abs(vLoc), m = step(vec3(0.9), av), o = step(vec3(0.94), av), m8 = step(vec3(0.8), av);
  float ed = step(1.5, m.x + m.y + m.z);
  // flat, toon, pop art: two tones of the block's own colour instead of the clay's soft light
  if (F > 7.5 && F < 10.5) lit = k * (step(0.5, d) > 0.5 ? 1.0 : 0.62);
  if (e == 1.0) lit += k * 0.45;
  if (e == 2.0) lit += k * 0.7 * pu;
  if (e == 3.0) lit *= 1.0 - 0.85 * (1.0 - smoothstep(0.0, 0.06, abs(uT - 0.5)));
  if (e == 5.0) lit += vec3(0.55) * smoothstep(0.12, 0.0, abs(fract(uT) * 12.0 - 6.0 - (vWp.x + vWp.z)));
  if (e == 6.0 && ed > 0.5) lit += k * 0.6 + 0.3;
  if (e == 7.0) lit += vec3(0.4) * smoothstep(0.08, 0.0, abs(fract(uT) * 12.0 - 6.0 - (vWp.x - vWp.z))) + vec3(0.12) * pow(d, 8.0);
  if (e == 8.0) lit.r += 0.25 * step(0.8, fract(sin(floor(uT * 14.0) * 12.9) * 437.5));
  if (F == 1.0) lit += ed * (uEdge * 0.8 + 0.2) + k * 0.2;
  if (F == 2.0) lit = mix(lit, vec3(1.0), 0.85 * step(1.5, o.x + o.y + o.z));
  if (F == 3.0) lit *= 0.62 + 0.5 * d;
  vec2 g = gl_FragCoord.xy / uPx;
  if (F == 9.0 || F == 10.0 || F == 11.0) lit = mix(lit, ${INK_L}, ed);
  if (F == 10.0) lit = mix(lit, ${INK_L}, 0.35 * step(length(fract(g / 3.0) - 0.5), 0.28));
  if (F == 11.0) lit = mix(lit, ${INK_L}, 0.22 * max(step(fract(g.x / 1.8), 0.2), step(fract(g.y / 1.8), 0.2)));
  if (F == 13.0) lit = mix(lit + k * 0.3, ${INK_L}, step(1.5, m8.x + m8.y + m8.z));
  if (F == 14.0) lit = mix(lit, vec3(1.0, 0.92, 0.71), 0.85 * max(step(fract(g.x / 2.5), 0.14), step(fract(g.y / 2.5), 0.14)));
  if (F == 15.0) lit = mix(lit, ${INK_L}, 0.4 * step(fract(g.y / 1.2), 0.375));
  if (F == 4.0) lit += (ah2(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.18;
  gl_FragColor.rgb = lit;
}`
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


// Touch Field: the pointer pushes the blocks, with the home page's physics (radius 1.9, strength 1.1, ease 6)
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
  private camera = new PerspectiveCamera(34, 1, 0.1, 100)
  private key: DirectionalLight
  private hemi: HemisphereLight
  private catcher: Mesh<PlaneGeometry, ShadowMaterial>
  private floor: Mesh<PlaneGeometry, MeshBasicMaterial>
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private fxPass: ShaderPass
  private size = 512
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
  private ghosts: Mesh[] = [] // the Riso finish: the figure printed again, a little off register

  // The NFT's effects: uniforms shared by every material of the figure, updated per frame
  private artU = { uT: { value: 0 }, uFin: { value: 0 }, uPx: { value: 5 }, uLd: { value: new Vector3(0, 1, 0) }, uRes: { value: new Vector2(512, 512) } }
  private floorU = { uBg: { value: 0 }, uT: this.artU.uT, uPat: { value: new Color() }, uK1: { value: new Color() } }

  // Called when an asset (the Image Wrap picture) finished loading: render again
  onAsset: (() => void) | null = null

  // Await what a design needs before rendering it offscreen (exports, thumbnails)
  async prepare(d: KDesign) {
    if (d.img) await loadImage(d.img.src).catch(() => undefined)
  }

  // Touch Field state
  private touch: TouchOptions | null = null
  private hit = new Vector3()
  private hitOn = false
  private touchTime = 0
  private barOff = [new Vector3(), new Vector3()]
  private cubeOff = Array.from({ length: 7 }, () => new Vector3())
  private voxBase: Float32Array | null = null // xyz + scale per voxel
  private voxOff: Float32Array | null = null
  private field: { mesh: InstancedMesh; base: Float32Array; off: Float32Array } | null = null
  private tmpV = new Vector3()
  private tmpC = new Color()
  private scaleM = new Matrix4()
  private offs: number[] = new Array(7).fill(0)
  private squash: number[] = new Array(7).fill(1)

  // Shared geometry, like the home world
  private static barGeo: BufferGeometry
  private static cubeGeo: BufferGeometry
  private static voxelGeo: BufferGeometry
  private static thinGeo: BufferGeometry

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
    KRenderer.thinGeo ??= new BoxGeometry(1, 1, 1)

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
    this.composer.addPass(new RenderPass(scene, this.camera))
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
    this.composer.addPass(new OutputPass())
    this.setSize(512)
  }

  setSize(px: number) {
    this.size = Math.max(16, Math.round(px))
    const sm = this.size > 700 ? 2048 : 1024 // small previews and thumbs do not need a 2K shadow map
    if (this.key.shadow.mapSize.x !== sm) {
      this.key.shadow.mapSize.set(sm, sm)
      this.key.shadow.map?.dispose()
      this.key.shadow.map = null
    }
    this.renderer.setSize(this.size, this.size, false)
    this.composer.setPixelRatio(1)
    this.composer.setSize(this.size, this.size)
    this.bloom.resolution.set(this.size, this.size)
    this.fxPass.uniforms.uRes.value.set(this.size, this.size)
    this.artU.uPx.value = this.size / 100
    this.artU.uRes.value.set(this.size, this.size)
  }

  /** The NFT's block effect and the K1N0's finish on one material of the figure (half = the block's half size) */
  private artify(mat: Material, half: [number, number, number], fx: number, edge: Color) {
    const own = { uHalf: { value: new Vector3(...half) }, uFx: { value: fx }, uEdge: { value: edge } }
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.artU, own)
      sh.vertexShader = ART_VERT_HEAD + '\n' + sh.vertexShader.replace('#include <begin_vertex>', ART_VERT).replace('#include <worldpos_vertex>', ART_VERT_WP)
      sh.fragmentShader = ART_FRAG_HEAD + '\n' + sh.fragmentShader.replace('#include <dithering_fragment>', ART_FRAG)
    }
    mat.customProgramCacheKey = () => 'k1n0-art'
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
    this.edges = null
    this.voxels = null
    this.rain = null
    this.voxBase = null
    this.voxOff = null
    if (this.field) { this.scene.remove(this.field.mesh); this.field = null }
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
    const im = d.form === 'vector' && d.img ? d.img : null
    const pic = im ? loadedImage(im.src) : null
    if (im && !pic) loadImage(im.src).then(() => this.onAsset?.(), () => undefined)
    const wants = (p: 'head' | 'body') => !!pic && (im!.target === 'all' || im!.target === p)
    const printBox = im ? (im.target === 'head' ? HEAD_BOX3D : im.target === 'body' ? BODY_BOX3D : FIG_BOX3D) : FIG_BOX3D
    let printTex: Texture | null = null
    const imageTex = (o: KImage, w: number, h: number, under: string): Texture => {
      const t = this.track(new CanvasTexture(composeImage(pic!, o, w, h, under, [d.body.fill.a, d.head.cubes[3]])))
      t.colorSpace = SRGBColorSpace
      t.anisotropy = 4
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
      if (d.body.visible) {
        ;[BAR_ANGLE, -BAR_ANGLE].forEach((a, i) => {
          this.o.position.set(0, BAR_Y, z(0))
          this.o.rotation.set(0, a, 0)
          this.o.scale.set(1, 1, 1)
          this.o.updateMatrix()
          const pictured = wants('body')
          const { mat, textured } = pictured
            ? { mat: imageMaterial('body', d.body.fill.kind === 'solid' ? d.body.fill.a : '#0f0d0a', BAR_SIZE[0], BAR_SIZE[2]), textured: im!.mode === 'print' }
            : this.partMaterial(d.body.fill, fin === 5 ? k1 : fin === 6 && d.body.fill.kind === 'solid' ? mixHex(d.body.fill.a, k2, 0.6) : null, d.body.line, glow, figBox)
          const region = pictured ? printBox : figBox
          const geo = textured ? this.planarUV(KRenderer.barGeo, this.o.matrix, region) : KRenderer.barGeo
          const line = d.body.line && !pictured
          const mesh = new Mesh(geo, mat)
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(this.o.matrix)
          mesh.userData = { part: 'body', base: this.o.matrix.clone(), i }
          this.artify(mat, [BAR_SIZE[0] / 2, BAR_SIZE[1] / 2, BAR_SIZE[2] / 2], art.fx[7] ?? 0, fin === 1 ? col(k2) : mat.color.clone())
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
          const pictured = wants('head')
          const { mat, textured } = pictured
            ? { mat: imageMaterial('head', colour ?? (d.head.fill.kind === 'solid' ? d.head.fill.a : '#0f0d0a')), textured: im!.mode === 'print' }
            : this.partMaterial(d.head.fill, colour, d.head.line, glow, headBox)
          const region = pictured ? printBox : headBox
          const geo = textured ? this.planarUV(KRenderer.cubeGeo, this.o.matrix, region) : KRenderer.cubeGeo
          const line = d.head.line && !pictured
          const mesh = new Mesh(geo, mat)
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(this.o.matrix)
          mesh.userData = { part: 'head', base: this.o.matrix.clone(), i, row: h.level }
          const edge = own ?? (d.head.fill.kind === 'solid' ? d.head.fill.a : k1)
          this.artify(mat, [CUBE_SIZE[0] / 2, CUBE_SIZE[1] / 2, CUBE_SIZE[2] / 2], art.fx[i] ?? 0, col(fin === 1 && dark(edge) ? k1 : edge))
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

  // A voxel field on the floor around the K (Touch Field), in ink with a few head colours
  private buildField(d: KDesign) {
    if (this.field) { this.scene.remove(this.field.mesh); this.field = null }
    const n = 22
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
    const ink = d.form === 'pixel' ? '#0f0d0a' : d.body.fill.a
    const tones = [d.head.cubes[3], d.head.cubes[5], d.head.cubes[0]]
    list.forEach(([x, zz], i) => {
      const sz = 0.3 + hash(i * 2.7) * 0.08
      base.set([x, sz / 2, zz, sz], i * 4)
      const r = hash(i * 9.1 + 5)
      mesh.setColorAt(i, col(r < 0.08 ? tones[0] : r < 0.16 ? tones[1] : r < 0.2 ? '#fbc500' : r < 0.6 ? ink : tones[2]))
    })
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    this.field = { mesh, base, off: new Float32Array(list.length * 3) }
    this.scene.add(mesh)
  }

  setTouch(opts: TouchOptions | null) {
    const fieldChanged = (opts?.field ?? false) !== (this.touch?.field ?? false)
    this.touch = opts
    if (fieldChanged) {
      if (opts?.field && this.built) this.buildField(this.built)
      else if (this.field) { this.scene.remove(this.field.mesh); this.field = null }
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
  private placeCamera(c: Cam) {
    const key = `${c.yaw}|${c.pitch}|${c.zoom}`
    if (key === this.camKey) return
    this.camKey = key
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
    const waiting = !!d.img && !loadedImage(d.img.src) // rebuild once the picture has decoded
    if (d === this.keyFor && waiting === this.keyWaiting && this.keyStr) return this.keyStr
    this.keyFor = d
    this.keyWaiting = waiting
    const img = d.img ? { ...d.img, src: d.img.src.length + d.img.src.slice(-48), ok: !waiting } : 0
    const a = artOf(d)
    this.keyStr = JSON.stringify([d.form, d.body, d.head, d.fx.glow, d.anim.loops.includes('rain') || a.bg === 5, d.form === 'pixel' ? d.grid : 0, img, a.fx, a.finish])
    return this.keyStr
  }

  render(d: KDesign, t = 0, o: { selected?: PartId | null; cam?: Cam | null } = {}) {
    const bk = this.keyOf(d)
    if (bk !== this.builtKey || !this.built) { this.build(d); this.builtKey = bk }
    this.built = d
    this.placeCamera(o.cam ?? d.cam ?? CAM_DEFAULT)
    const has = (l: KDesign['anim']['loops'][number]) => d.anim.loops.includes(l)
    const P = periodOf(d) > 0 ? periodOf(d) : 1
    const ph = (((t % P) + P) % P) / P
    const art = artOf(d)
    const u5 = 0.5 - 0.5 * Math.cos(TAU * ph) // the NFT's motions breathe in and out once per loop

    // Background / floor
    const scene = this.scene
    if (!d.bg.visible) {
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
    const bgc = d.bg.visible ? col(d.bg.fill.a) : this.tmpC.setHex(0xfbc500)
    // Spotlight: the room is dark around the light on K1N0, the horizon too
    if (d.bg.visible && art.bg === 11) { bgc.multiplyScalar(0.38); scene.background = bgc.clone() }
    this.floorU.uBg.value = art.bg
    this.floorU.uK1.value.copy(col(d.head.cubes[3]))
    const L = col(d.bg.visible ? d.bg.fill.a : '#fbc500')
    this.floorU.uPat.value.setHex(0.2126 * L.r + 0.7152 * L.g + 0.0722 * L.b < 0.17 ? 0xffffff : 0x0f0d0a) // setHex already turns sRGB into linear
    this.hemi.groundColor.copy(bgc)
    this.fog.color.copy(bgc)
    scene.fog = d.bg.visible ? this.fog : null // a transparent canvas has no horizon to fade into
    // on a transparent canvas the shadow is plain black: a tinted shadow at low alpha comes out as a
    // yellow glow once the canvas is read back (premultiplied alpha)
    if (d.bg.visible) this.catcher.material.color.copy(bgc).multiplyScalar(0.28)
    else this.catcher.material.color.setHex(0x000000)
    this.catcher.material.opacity = art.finish === 3 ? 0.8 : 0.22 + d.fx.depth * 0.38

    // Motion of the whole figure
    let lift = 0
    let tilt = 0
    let turn = 0
    if (has('bounce')) lift += Math.sin(Math.PI * ph) * 1.3
    if (has('float')) { lift += 0.3 + Math.sin(TAU * ph) * 0.3; tilt = Math.sin(TAU * ph + Math.PI / 2) * 0.05 }
    if (has('spin')) turn = ph * TAU // a full turn, seamless
    if (art.motion === 1) lift += u5 * 0.6
    if (art.motion === 2) turn += 0.09 * Math.sin(TAU * ph)
    this.figure.position.set(0, lift, 0)
    this.figure.rotation.set(tilt, turn, 0)
    this.figure.scale.setScalar(art.motion === 3 ? 1 + 0.06 * u5 : 1)

    // Head wave and blink
    const offs = this.offs.fill(0)
    const squash = this.squash.fill(1)
    for (const c of this.cubes) {
      const i = c.userData.i as number
      if (has('wave')) offs[i] = Math.sin(TAU * (ph - i / 7)) * 0.14 + 0.14 // gentle: the head stays one figure
      if (has('blink') && c.userData.row === 2) squash[i] = 1 - 0.55 * Math.max(0, 1 - Math.abs(ph - 0.5) / 0.06) // narrows, never vanishes
      const jx = this.artMove(art.fx[i] ?? 0, ph, i)
      offs[i] += jx[1]
      const to = this.cubeOff[i]
      this.m.makeTranslation(to.x + jx[0], offs[i] + to.y, to.z).multiply(c.userData.base as Matrix4)
      if (squash[i] !== 1) this.m.multiply(this.scaleM.makeScale(1, squash[i], 1))
      c.matrix.copy(this.m)
      c.matrixWorldNeedsUpdate = true
    }
    const xm = this.artMove(art.fx[7] ?? 0, ph, 7)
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
        const jx = i >= 100 ? xm : [this.artMove(art.fx[i] ?? 0, ph, i)[0], offs[i]]
        this.m.makeTranslation(to.x + jx[0], jx[1] + to.y, to.z).multiply(b)
        mesh.setMatrixAt(k, this.m)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
    const placeAll = (mesh: InstancedMesh, base: Float32Array, off: Float32Array) => {
      for (let i = 0, n = base.length / 4; i < n; i++) {
        const sz = base[i * 4 + 3]
        this.o.position.set(base[i * 4] + off[i * 3], base[i * 4 + 1] + off[i * 3 + 1], base[i * 4 + 2] + off[i * 3 + 2])
        this.o.rotation.set(0, 0, 0)
        this.o.scale.set(sz, sz, sz)
        this.o.updateMatrix()
        mesh.setMatrixAt(i, this.o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    if (this.voxels && this.voxBase && this.voxOff && this.touch) placeAll(this.voxels, this.voxBase, this.voxOff)
    if (this.field) placeAll(this.field.mesh, this.field.base, this.field.off)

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
    u.uPixel.value = d.fx.pixel > 0 ? Math.max(2, (this.size / 100) * (1 + d.fx.pixel * 2.6)) : art.finish === 7 ? Math.max(2, this.size / 50) : 0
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
    this.bloom.compositeMaterial.uniforms.uClear.value = d.bg.visible ? 0 : 1
    this.bloom.blendMaterial.blending = d.bg.visible ? AdditiveBlending : CustomBlending
    this.fxPass.enabled = u.uPixel.value > 0 || glitch > 0 || d.fx.grain > 0 || d.fx.scan > 0 || u.uBand.value >= 0
    this.composer.render()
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
  private restored = () => { this.light(); this.onAsset?.() }
  get lost() { return this.renderer.getContext().isContextLost() }

  dispose() {
    this.canvas.removeEventListener('webglcontextrestored', this.restored)
    this.clearBuild()
    this.floor.material.map?.dispose()
    this.floor.geometry.dispose()
    this.floor.material.dispose()
    this.catcher.geometry.dispose()
    this.catcher.material.dispose()
    this.scene.environment?.dispose()
    this.composer.dispose()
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
    r.setSize(size)
    r.render(d, 0)
    const url = r.canvas.toDataURL('image/png')
    if (thumbCache.size > 80) thumbCache.clear()
    thumbCache.set(key, url)
    return url
  })
}

export type { Material }
