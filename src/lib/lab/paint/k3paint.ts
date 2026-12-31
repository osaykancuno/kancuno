// Kanvas in 3D: the clay K1N0 of the Lab (same blocks, light and shadow), its black base turned
// white and dressed in the drawing's texture (atlas.ts). The artist turns it, zooms on a part and
// paints right on it: a pointer ray finds the surface, the brush becomes dabs on every face it
// reaches. Browser-only: import it dynamically (it pulls in three.js).
import { under } from '@/lib/world/under'
import {
  CanvasTexture, DirectionalLight, Group, HemisphereLight, LinearFilter, Mesh, MeshStandardMaterial, NeutralToneMapping,
  PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster, Scene, ShadowMaterial, SRGBColorSpace, Vector2,
  Vector3, WebGLRenderer, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { CUBE_SIZE, FLAT_CENTER, HEAD3D, LEVEL } from '../layout3d'
import { ATLAS_H, ATLAS_W, BASE_PARTS, BOTTOM_UV, DENSITY, FACES, dabsAt, type Vec3 } from './atlas'
import type { Brush } from './brushes'
import { addRect, type PaintDoc, type Rect } from './engine'

const COLOURED = [3, 5, 6] // the centre and the two front blocks keep their colours
const TARGET0 = new Vector3(0, 0.4, 0.35)
const MIN_DIST = 1.1
const MAX_DIST = 26
const BAKE_MS = 70 // K PAINT: the on-chain view while painting, about 14 times a second

export interface Hit {
  point: Vector3
  base: boolean // on the black base (paintable)
  cube: number // head index when on a coloured block, else -1
  uv: [number, number] | null // atlas px (base only)
}

export class KPaintView {
  readonly canvas: HTMLCanvasElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  readonly camera = new PerspectiveCamera(34, 1, 0.05, 120)
  private tex: CanvasTexture
  private figure = new Group()
  private baseMeshes: Mesh[] = []
  private colouredMeshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = []
  private ray = new Raycaster()
  private ndc = new Vector2()
  private w = 1
  private h = 1
  private uploaded = false
  private part: HTMLCanvasElement | null = null // a region on its way to the GPU
  dirty = true
  cam = { yaw: 0, pitch: 70, dist: 9, target: TARGET0.clone() }
  symmetry = false

  constructor(canvas: HTMLCanvasElement, private doc: PaintDoc) {
    this.canvas = canvas
    const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    this.renderer = r
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFSoftShadowMap
    // the figure and the light never move: draw the shadows once, not on every frame of a stroke
    r.shadowMap.autoUpdate = false
    r.shadowMap.needsUpdate = true
    r.toneMapping = NeutralToneMapping
    r.setClearColor(0x000000, 0)

    const scene = this.scene
    this.light()
    canvas.addEventListener('webglcontextrestored', this.restored)
    scene.environmentIntensity = 0.38
    const hemi = new HemisphereLight(0xfff3d6, 0xfbc500, 0.85)
    const key = new DirectionalLight(0xfff8ec, 2.7)
    key.position.set(-7, 18, -4.9)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 50 })
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.02
    scene.add(hemi, key, key.target)
    const catcher = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ color: 0x5a3c00, opacity: 0.3 }))
    catcher.rotation.x = -Math.PI / 2
    catcher.position.y = 0.002
    catcher.receiveShadow = true
    scene.add(catcher, this.figure)

    // the drawing: one texture for the whole skin
    const tex = new CanvasTexture(doc.comp)
    tex.colorSpace = SRGBColorSpace
    tex.generateMipmaps = false
    tex.minFilter = LinearFilter
    tex.magFilter = LinearFilter
    this.tex = tex
    const skin = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0, map: tex })

    BASE_PARTS.forEach((p, i) => {
      const geo = skinGeometry(new RoundedBoxGeometry(p.size[0], p.size[1], p.size[2], 4, p.kind === 'bar' ? 0.1 : 0.085), i)
      const m = new Mesh(geo, skin)
      m.position.set(...p.pos)
      // where the two bars of the X cross, the second one's paint shows, as in the NFT's image and 3D piece: and the
      // brush must find that one too, so here the first also sits lower, by less than the eye can see
      if (p.kind === 'bar' && p.index === 0) { m.position.y -= 0.0006; under(m) }
      m.rotation.set(0, p.yaw, 0)
      m.castShadow = m.receiveShadow = true
      m.userData = { base: true }
      this.baseMeshes.push(m)
      this.figure.add(m)
    })
    const cubeGeo = new RoundedBoxGeometry(CUBE_SIZE[0], CUBE_SIZE[1], CUBE_SIZE[2], 4, 0.085)
    for (const i of COLOURED) {
      const h = HEAD3D[i]
      const m = new Mesh(cubeGeo, new MeshStandardMaterial({ color: 0xfc98ca, roughness: 0.52, metalness: 0 }))
      m.position.set(h.x, LEVEL[h.level], -(h.y - FLAT_CENTER))
      m.castShadow = m.receiveShadow = true
      m.userData = { base: false, cube: i }
      this.colouredMeshes.push(m)
      this.figure.add(m)
    }
    this.placeCamera()
  }

  setColours(colours: string[]) {
    COLOURED.forEach((i, k) => this.colouredMeshes[k].material.color.set(/^#[0-9a-f]{6}$/i.test(colours[i] ?? '') ? colours[i] : '#0f0d0a'))
    this.dirty = true
  }

  resize(w: number, h: number, dpr: number) {
    this.w = Math.max(1, w)
    this.h = Math.max(1, h)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(this.w, this.h, false)
    this.camera.aspect = this.w / this.h
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  // ── Camera: orbit around a target, zoom towards what is under the pointer ──
  private placeCamera() {
    const c = this.cam
    const yaw = (c.yaw * Math.PI) / 180
    const pitch = (c.pitch * Math.PI) / 180
    this.camera.position.set(
      c.target.x + c.dist * Math.cos(pitch) * Math.sin(yaw),
      c.target.y + c.dist * Math.sin(pitch),
      c.target.z + c.dist * Math.cos(pitch) * Math.cos(yaw),
    )
    this.camera.lookAt(c.target)
    this.camera.updateMatrixWorld()
    this.dirty = true
  }

  /** The whole K1N0 in view, from above and a little from the front */
  fit() {
    const fov = (this.camera.fov * Math.PI) / 180
    const need = 6.6 / Math.min(1, this.camera.aspect) // the figure's span with some air
    this.cam = { yaw: 0, pitch: 70, dist: need / 2 / Math.tan(fov / 2), target: TARGET0.clone() }
    this.placeCamera()
  }

  orbit(dx: number, dy: number) {
    this.cam.yaw -= dx * 0.35
    this.cam.pitch = Math.max(6, Math.min(89.5, this.cam.pitch + dy * 0.3))
    this.placeCamera()
  }

  pan(dx: number, dy: number) {
    const fov = (this.camera.fov * Math.PI) / 180
    const k = (2 * this.cam.dist * Math.tan(fov / 2)) / this.h
    const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    this.cam.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k)
    this.cam.target.clamp(new Vector3(-4, -1, -4), new Vector3(4, 3, 5))
    this.placeCamera()
  }

  zoom(k: number, sx?: number, sy?: number) {
    const before = this.cam.dist
    const dist = Math.max(MIN_DIST, Math.min(MAX_DIST, before / k))
    // move the target towards the point under the pointer, so it stays under it
    if (sx !== undefined && sy !== undefined) {
      const hit = this.hit(sx, sy)
      const p = hit?.point ?? this.groundPoint(sx, sy)
      if (p) this.cam.target.lerp(p, 1 - dist / before)
    }
    this.cam.dist = dist
    this.placeCamera()
  }

  turn(deg: number) {
    this.cam.yaw += deg
    this.placeCamera()
  }

  private groundPoint(sx: number, sy: number): Vector3 | null {
    this.setRay(sx, sy)
    const o = this.ray.ray.origin, d = this.ray.ray.direction
    if (Math.abs(d.y) < 1e-4) return null
    const t = (0.4 - o.y) / d.y
    return t > 0 ? o.clone().addScaledVector(d, t) : null
  }

  // ── Hits ──────────────────────────────────────────────────────────────────
  private setRay(sx: number, sy: number) {
    this.ndc.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1)
    this.ray.setFromCamera(this.ndc, this.camera)
  }

  hit(sx: number, sy: number): Hit | null {
    this.setRay(sx, sy)
    const got = this.ray.intersectObjects(this.figure.children, false)[0]
    if (!got) return null
    const base = !!got.object.userData.base
    return {
      point: got.point.clone(),
      base,
      cube: base ? -1 : (got.object.userData.cube as number),
      uv: base && got.uv ? [got.uv.x * ATLAS_W, (1 - got.uv.y) * ATLAS_H] : null,
    }
  }

  /** World units per screen pixel at a point (to keep the brush its size on screen) */
  unitsPerPixel(p: Vector3): number {
    const fov = (this.camera.fov * Math.PI) / 180
    return (2 * this.camera.position.distanceTo(p) * Math.tan(fov / 2)) / this.h
  }

  // ── Strokes ───────────────────────────────────────────────────────────────
  private last: { p: Vector3; r: number; flow: number } | null = null
  private carry = 0
  private seed = 1
  /** where the last stroke ended (world), for a straight line to the next point (Shift) */
  lastEnd: Vector3 | null = null
  /** "stay on this face": a stroke paints only the face it starts on (and its mirror) */
  faceLock = false
  private locked: Set<number> | null = null

  begin() {
    this.last = null
    this.carry = 0
    this.locked = null
  }

  /** A world point on screen (px), or null when it is behind the camera */
  screenOf(p: Vector3): [number, number] | null {
    const q = p.clone().project(this.camera)
    if (q.z > 1 || Math.abs(q.x) > 1.2 || Math.abs(q.y) > 1.2) return null // behind the camera, or far off the view
    return [((q.x + 1) / 2) * this.w, ((1 - q.y) / 2) * this.h]
  }

  /** The faces under a point (one, or two on an edge), facing the viewer */
  private facesAt(p: Vec3, view: Vec3): number[] {
    return dabsAt(p, 0.02, view).map(d => d.face)
  }

  /** Quick views: straight at the top, the front, a side or the back, the whole K1N0 framed */
  view(name: 'top' | 'front' | 'right' | 'back' | 'left') {
    const at = { top: [0, 89.5], front: [0, 12], right: [90, 12], back: [180, 12], left: [-90, 12] }[name]
    this.fit()
    this.cam.yaw = at[0]
    this.cam.pitch = at[1]
    // seen from a side, the flat K1N0 is low and long: aim at its middle and come closer
    if (name !== 'top') { this.cam.target.set(0, 0.25, 0.35); this.cam.dist *= 0.8 }
    this.placeCamera()
  }

  /** The brush at a screen point with a pressure (0..1). Breaks the line where it leaves the base. */
  strokeAt(sx: number, sy: number, pressure: number, brush: Brush) {
    const hit = this.hit(sx, sy)
    if (!hit || !hit.base) { this.last = null; return }
    this.lastEnd = hit.point.clone()
    if (this.faceLock && !this.locked) {
      // the face the stroke starts on, and its mirror's when mirroring
      const d = this.ray.ray.direction, p = hit.point
      const set = new Set(this.facesAt([p.x, p.y, p.z], [d.x, d.y, d.z]))
      if (this.symmetry) for (const f of this.facesAt([-p.x, p.y, p.z], [-d.x, d.y, d.z])) set.add(f)
      if (!set.size) { this.last = null; return } // no face found here yet: paint nothing rather than unlocked
      this.locked = set
    }
    const R = (brush.size / 2) * this.unitsPerPixel(hit.point) * (brush.minSize + (1 - brush.minSize) * pressure)
    const flow = brush.flow * (brush.minFlow + (1 - brush.minFlow) * pressure)
    const view = this.ray.ray.direction
    const viewV: Vec3 = [view.x, view.y, view.z]
    const lay = (p: Vector3, r: number, f: number) => {
      this.layAt([p.x, p.y, p.z], r, f, brush, viewV)
      if (this.symmetry) this.layAt([-p.x, p.y, p.z], r, f, brush, [-viewV[0], viewV[1], viewV[2]])
    }
    const a = this.last
    // a jump (another block, a hole): start again rather than drawing across the air
    if (!a || a.p.distanceTo(hit.point) > Math.max(R, a.r) * 12 + 0.6) {
      lay(hit.point, R, flow)
      this.last = { p: hit.point, r: R, flow }
      this.carry = 0
      this.dirty = true
      return
    }
    const dist = a.p.distanceTo(hit.point)
    const step = Math.max(0.5 / DENSITY, ((a.r + R) / 2) * 2 * brush.spacing)
    let t = this.carry
    const tmp = new Vector3()
    while (t + step <= dist) {
      t += step
      const k = t / dist
      tmp.lerpVectors(a.p, hit.point, k)
      lay(tmp, a.r + (R - a.r) * k, a.flow + (flow - a.flow) * k)
    }
    this.carry = t - dist
    this.last = { p: hit.point, r: R, flow }
    this.dirty = true
  }

  private layAt(w: Vec3, R: number, flow: number, b: Brush, view: Vec3) {
    let p = w
    if (b.jitter) {
      this.seed = (this.seed * 16807) % 2147483647
      const ang = (this.seed / 2147483647) * Math.PI * 2
      this.seed = (this.seed * 16807) % 2147483647
      const d = (this.seed / 2147483647) * R * 0.5 * b.jitter
      p = [w[0] + Math.cos(ang) * d, w[1], w[2] + Math.sin(ang) * d]
    }
    this.seed = (this.seed * 16807) % 2147483647
    const rot = b.shape === 'grain' || b.shape === 'spray' ? (this.seed / 2147483647) * Math.PI * 2 : 0
    for (const d of dabsAt(p, R, view)) if (!this.locked || this.locked.has(d.face)) this.doc.dab(d.x, d.y, d.r * 2, flow, rot)
  }

  // ── Frame ─────────────────────────────────────────────────────────────────
  /** K PAINT: when set, the clay shows only the drawing as it will be on-chain (baked by this function),
   *  also while a stroke is drawn (user, 2026-12-21: never show an effect the chain will not keep).
   *  stroking: true during a stroke, when the bake runs at most every BAKE_MS (or twice as long as a bake
   *  takes on a slow device) and need not be measured. box: what changed since the last bake (atlas px),
   *  null for everything. */
  preview: ((comp: HTMLCanvasElement, stroking: boolean, boxes: Rect[] | null, exporting?: boolean) => { canvas: HTMLCanvasElement; changed: Rect[] | null }) | null = null
  private baked = false
  private bakeBox: Rect[] | 'all' | null = null
  private bakedAt = 0
  private bakeMs = 0
  private wasStroking = false
  /** Redraw everything (after the preview is turned on or off, or the palette changed) */
  refresh() { this.doc.damage = 'all' }

  render() {
    const doc = this.doc
    if (doc.damage) {
      const dmg = doc.damage
      doc.damage = null
      if (dmg === 'all') doc.composite('all')
      else for (const r of dmg) doc.composite(r)
      if (this.preview) this.bakeBox = dmg === 'all' || this.bakeBox === 'all' ? 'all' : dmg.reduce(addRect, this.bakeBox ?? [])
      else if (this.baked || dmg === 'all' || !this.uploaded) {
        this.tex.image = doc.comp
        this.tex.needsUpdate = true
        this.uploaded = true
        this.baked = false
      } else for (const r of dmg) this.upload(r)
      this.dirty = true
    }
    // a stroke has ended: one more bake (of nothing new, if the stroke is all baked) gives its measure
    if (this.preview && this.wasStroking && !doc.stroking && !this.bakeBox) this.bakeBox = []
    this.wasStroking = doc.stroking
    // the on-chain bake: right away between strokes, a few times a second while painting
    const now = performance.now()
    if (this.bakeBox && this.preview && (!doc.stroking || now - this.bakedAt >= Math.max(BAKE_MS, 2 * this.bakeMs))) {
      const box = this.bakeBox === 'all' ? null : this.bakeBox
      this.bakeBox = null
      const b = this.preview(doc.comp, doc.stroking, box)
      // only the faces this bake redrew go to the GPU (the whole skin is 20 MB of texture)
      if (this.baked && this.tex.image === b.canvas && b.changed) { for (const r of b.changed) this.upload(r, b.canvas) }
      else {
        this.tex.image = b.canvas
        this.tex.needsUpdate = true
      }
      this.baked = true
      this.bakedAt = performance.now()
      this.bakeMs = this.bakedAt - now
      this.dirty = true
    }
    if (!this.dirty) return
    this.renderer.render(this.scene, this.camera)
    this.dirty = false
  }

  /** Send only the changed region of the drawing to the GPU (strokes stay smooth on big skins) */
  private upload(r: [number, number, number, number], from: HTMLCanvasElement = this.doc.comp) {
    const gl = this.renderer.getContext()
    const props = this.renderer.properties.get(this.tex) as { __webglTexture?: WebGLTexture }
    const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1]))
    const x1 = Math.min(ATLAS_W, Math.ceil(r[2])), y1 = Math.min(ATLAS_H, Math.ceil(r[3]))
    if (!props.__webglTexture || x1 <= x0 || y1 <= y0) { this.tex.needsUpdate = true; return }
    // the region goes through a small canvas of its own, GPU to GPU: reading it back with getImageData
    // would make Chrome move the drawing off the GPU, and every stroke after it would be drawn by the CPU
    const w = x1 - x0, h = y1 - y0
    this.part ??= document.createElement('canvas')
    if (this.part.width !== w || this.part.height !== h) { this.part.width = w; this.part.height = h }
    const pg = this.part.getContext('2d')!
    pg.globalCompositeOperation = 'copy'
    pg.drawImage(from, x0, y0, w, h, 0, 0, w, h)
    gl.bindTexture(gl.TEXTURE_2D, props.__webglTexture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, ATLAS_H - y1, gl.RGBA, gl.UNSIGNED_BYTE, this.part)
    this.renderer.resetState()
  }

  // ── Output ────────────────────────────────────────────────────────────────
  /** What the pictures show: in K PAINT the paint as on-chain, else the drawing */
  private onchainOr(): HTMLCanvasElement {
    return this.preview ? this.preview(this.doc.comp, true, null, true).canvas : this.doc.comp
  }

  /** A square picture of K1N0 as it is seen now, transparent around it */
  async snapshot(size: number): Promise<Blob> {
    const { w, h } = this
    const dpr = this.renderer.getPixelRatio()
    try {
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(size, size, false)
      this.camera.aspect = 1
      this.camera.updateProjectionMatrix()
      this.doc.composite('all', false)
      this.tex.image = this.onchainOr()
      this.tex.needsUpdate = true
      this.renderer.render(this.scene, this.camera)
      return await new Promise<Blob>((ok, no) => this.canvas.toBlob(b => (b ? ok(b) : no(new Error('Could not render the picture.'))), 'image/png'))
    } finally { // also when there was no memory for it: the painter goes on where they were
      this.resize(w, h, dpr)
      this.doc.damage = 'all'
      this.render()
    }
  }

  /** The painted K1N0 as a 3D model (GLB, the drawing as its texture) */
  async glb(): Promise<Blob> {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    this.doc.composite('all', false)
    this.tex.image = this.onchainOr()
    this.tex.needsUpdate = true
    const out = await new GLTFExporter().parseAsync(this.figure, { binary: true, onlyVisible: true })
    this.doc.damage = 'all'
    return new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' })
  }

  private light() {
    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
  }
  // the GPU was taken away (a phone does it to a page in the background) and is back: light, shadows and
  // drawing go there again (the drawing itself was never lost, its layers are 2D canvases)
  private restored = () => {
    this.light()
    this.renderer.shadowMap.needsUpdate = true
    this.baked = this.uploaded = false
    this.doc.damage = 'all'
    this.dirty = true
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextrestored', this.restored)
    this.tex.dispose()
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss() // browsers keep about sixteen: give it back now
  }
}

/** A part's rounded box with UVs into its faces' rectangles of the atlas */
function skinGeometry(geo: BufferGeometry, part: number): BufferGeometry {
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  const index = geo.index // RoundedBoxGeometry is not indexed: groups count vertices
  // BoxGeometry's groups: +x, -x, +y, -y, +z, -z
  const sides: { axis: 0 | 1 | 2; sign: 1 | -1 }[] = [{ axis: 0, sign: 1 }, { axis: 0, sign: -1 }, { axis: 1, sign: 1 }, { axis: 1, sign: -1 }, { axis: 2, sign: 1 }, { axis: 2, sign: -1 }]
  geo.groups.forEach((grp, gi) => {
    const side = sides[grp.materialIndex ?? gi]
    const face = FACES.find(f => f.part === part && f.axis === side.axis && f.sign === side.sign)
    for (let k = grp.start; k < grp.start + grp.count; k++) {
      const i = index ? index.getX(k) : k
      if (!face) { uv.setXY(i, BOTTOM_UV[0], BOTTOM_UV[1]); continue }
      const p: Vec3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const u = Math.max(0, Math.min(1, (p[0] * face.u[0] + p[1] * face.u[1] + p[2] * face.u[2] + face.eu) / (2 * face.eu)))
      const v = Math.max(0, Math.min(1, (p[0] * face.v[0] + p[1] * face.v[1] + p[2] * face.v[2] + face.ev) / (2 * face.ev)))
      const ax = face.rect.x + u * face.rect.w
      const ay = face.rect.y + (1 - v) * face.rect.h
      uv.setXY(i, ax / ATLAS_W, 1 - ay / ATLAS_H)
    }
  })
  uv.needsUpdate = true
  geo.clearGroups()
  return geo
}

