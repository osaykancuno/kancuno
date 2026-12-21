// K Canvas engine: layers, strokes, fill, picking and history on K1N0's skin (the atlas of the
// black base's faces, atlas.ts), on plain 2D canvases. The 3D view (k3paint.ts) turns pointer
// positions into dabs here and shows `comp` as the texture of the clay K.
import { drawDab, stampOf, type Brush } from './brushes'
import { ATLAS_H as H, ATLAS_W as W, FACES, makeAtlasMask } from './atlas'

export type Blend = 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference' | 'hue' | 'color' | 'luminosity'
export const BLENDS: { value: Blend; label: string }[] = [
  { value: 'source-over', label: 'Normal' }, { value: 'multiply', label: 'Multiply' }, { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' }, { value: 'soft-light', label: 'Soft light' }, { value: 'hard-light', label: 'Hard light' },
  { value: 'darken', label: 'Darken' }, { value: 'lighten', label: 'Lighten' }, { value: 'color-dodge', label: 'Colour dodge' },
  { value: 'color-burn', label: 'Colour burn' }, { value: 'difference', label: 'Difference' }, { value: 'hue', label: 'Hue' },
  { value: 'color', label: 'Colour' }, { value: 'luminosity', label: 'Luminosity' },
]

export const MAX_LAYERS = 8

/** A fill of two colours: diagonal stripes, dots or a checker, `unit` atlas px wide */
export interface FillPattern { kind: 'stripes' | 'dots' | 'checker'; second: string; unit: number }

export interface Layer {
  id: string
  name: string
  canvas: HTMLCanvasElement
  visible: boolean
  opacity: number
  blend: Blend
  alphaLock: boolean
  rev: number // bumps when its pixels change (thumbnails)
}
export type LayerInfo = Omit<Layer, 'canvas'>

// before / after are canvases, not ImageData: reading pixels back (getImageData) makes Chrome move a canvas off
// the GPU, and then every stroke on it is drawn by the CPU (it made painting stutter, 2026-12-21)
interface Pixels { layer: string; x: number; y: number; before: HTMLCanvasElement; after: HTMLCanvasElement }
interface LayerSnap { id: string; name: string; visible: boolean; opacity: number; blend: Blend; alphaLock: boolean; data: HTMLCanvasElement }
type Step =
  | { kind: 'pixels'; px: Pixels }
  | { kind: 'layers'; before: LayerSnap[]; beforeActive: number; after: LayerSnap[]; afterActive: number; prop?: string }

const HISTORY_STEPS = 60
// the steps are GPU canvases: phones and tablets keep less of them (Safari blanks canvases past its memory budget)
const HISTORY_BYTES = (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 72 : 180) * 1024 * 1024

let uid = 0
const newId = () => `l${Date.now().toString(36)}${(uid++).toString(36)}`
function makeCanvas(w = W, h = H) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const ctx = (c: HTMLCanvasElement) => c.getContext('2d')!
/** A copy of a region of a canvas, on the GPU (no read back) */
function copyOf(src: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const c = makeCanvas(w, h)
  ctx(c).drawImage(src, x, y, w, h, 0, 0, w, h)
  return c
}
// the pixels of a region, read through a canvas of their own, so the source stays on the GPU
let reader: HTMLCanvasElement | null = null
function pixelsOf(src: HTMLCanvasElement, x: number, y: number, w: number, h: number): Uint8ClampedArray {
  reader ??= makeCanvas(1, 1)
  // grow only: resizing reallocates (a fill reads the whole skin, a pick one pixel)
  if (reader.width < w || reader.height < h) { reader.width = Math.max(reader.width, w); reader.height = Math.max(reader.height, h) }
  const g = reader.getContext('2d', { willReadFrequently: true })!
  g.clearRect(0, 0, w, h)
  g.drawImage(src, x, y, w, h, 0, 0, w, h)
  return g.getImageData(0, 0, w, h).data
}
export type Rect = [number, number, number, number] // x0, y0, x1, y1

export class PaintDoc {
  readonly w = W
  readonly h = H
  layers: Layer[] = []
  active = 0
  readonly mask = makeAtlasMask()
  /** What the 3D view shows: paper and every visible layer, with the stroke in progress */
  readonly comp = makeCanvas()
  private temp = makeCanvas()
  private buffer = makeCanvas()
  private live = makeCanvas()
  private past: Step[] = []
  private future: Step[] = []
  private bytes = 0
  /** Region of `comp` to redraw and upload; 'all' after structural changes */
  /** Regions of `comp` to redraw and upload, a few small ones rather than one that spans the atlas (a dab
   *  wraps onto faces far apart in it); 'all' after structural changes */
  damage: Rect[] | 'all' | null = 'all'
  onChange: () => void = () => {}
  /** The colour of the base under the paint: white in the free canvas, ink when painting a K1N0 */
  paper = '#ffffff'
  setPaper(c: string) {
    if (c === this.paper) return
    this.paper = c
    this.damage = 'all'
    this.onChange()
  }

  private maskPx: Uint8ClampedArray | null = null
  private stroke: { brush: Brush; colour: string; erase: boolean; box: Rect; stamp: HTMLCanvasElement } | null = null

  constructor() {
    this.addLayer('Layer 1', false)
  }

  // ── Layers ────────────────────────────────────────────────────────────────
  get layer(): Layer { return this.layers[this.active] }
  info(): LayerInfo[] { return this.layers.map(l => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, alphaLock: l.alphaLock, rev: l.rev })) }

  private snaps(): LayerSnap[] {
    return this.layers.map(l => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, alphaLock: l.alphaLock, data: l.canvas }))
  }

  private structural(run: () => void, prop?: string) {
    const before = this.snaps()
    const beforeActive = this.active
    run()
    this.push({ kind: 'layers', before, beforeActive, after: this.snaps(), afterActive: this.active, prop })
    this.changed()
  }

  private restore(snaps: LayerSnap[], active: number) {
    this.layers = snaps.map(s => {
      const live = this.layers.find(l => l.id === s.id)
      return { id: s.id, name: s.name, visible: s.visible, opacity: s.opacity, blend: s.blend, alphaLock: s.alphaLock, canvas: s.data, rev: (live?.rev ?? 0) + 1 }
    })
    this.active = Math.max(0, Math.min(this.layers.length - 1, active))
  }

  addLayer(name?: string, undoable = true) {
    if (this.layers.length >= MAX_LAYERS) return false
    const make = () => {
      const l: Layer = { id: newId(), name: name ?? `Layer ${this.layers.length + 1}`, canvas: makeCanvas(), visible: true, opacity: 1, blend: 'source-over', alphaLock: false, rev: 0 }
      this.layers.splice(this.active + 1, 0, l)
      this.active = this.layers.indexOf(l)
    }
    if (undoable) this.structural(make)
    else { make(); this.changed() }
    return true
  }

  duplicate() {
    if (this.layers.length >= MAX_LAYERS) return false
    this.structural(() => {
      const src = this.layer
      const c = makeCanvas()
      ctx(c).drawImage(src.canvas, 0, 0)
      this.layers.splice(this.active + 1, 0, { ...src, id: newId(), name: `${src.name} copy`.slice(0, 40), canvas: c, rev: 0 })
      this.active++
    })
    return true
  }

  remove() {
    this.structural(() => {
      if (this.layers.length === 1) {
        this.layers[0] = { ...this.layers[0], canvas: makeCanvas(), rev: this.layers[0].rev + 1 }
        return
      }
      this.layers.splice(this.active, 1)
      this.active = Math.max(0, this.active - 1)
    })
  }

  mergeDown() {
    if (this.active === 0) return
    this.structural(() => {
      const top = this.layers[this.active]
      const under = this.layers[this.active - 1]
      const c = makeCanvas()
      const g = ctx(c)
      g.drawImage(under.canvas, 0, 0)
      if (top.visible) {
        g.globalAlpha = top.opacity
        g.globalCompositeOperation = under.alphaLock ? 'source-atop' : top.blend
        g.drawImage(top.canvas, 0, 0)
      }
      this.layers.splice(this.active - 1, 2, { ...under, canvas: c, rev: under.rev + 1 })
      this.active--
    })
  }

  clearLayer() {
    this.structural(() => { this.layers[this.active] = { ...this.layer, canvas: makeCanvas(), rev: this.layer.rev + 1 } })
  }

  /** Cover the whole skin on this layer in one colour (a base coat) */
  fillLayer(colour: string) {
    this.structural(() => {
      const c = makeCanvas()
      const g = ctx(c)
      g.drawImage(this.mask, 0, 0)
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = colour
      g.fillRect(0, 0, W, H)
      this.layers[this.active] = { ...this.layer, canvas: c, rev: this.layer.rev + 1 }
    })
  }

  moveLayer(dir: 1 | -1) {
    const to = this.active + dir
    if (to < 0 || to >= this.layers.length) return
    this.structural(() => {
      const [l] = this.layers.splice(this.active, 1)
      this.layers.splice(to, 0, l)
      this.active = to
    })
  }

  select(i: number) {
    this.active = Math.max(0, Math.min(this.layers.length - 1, i))
    this.onChange()
  }

  /** Layer settings; `merge` folds a slider drag or typing into one undo step */
  setLayer(i: number, patch: Partial<Pick<Layer, 'name' | 'visible' | 'opacity' | 'blend' | 'alphaLock'>>, merge = false) {
    const prop = `${this.layers[i].id}:${Object.keys(patch).join()}`
    const last = this.past[this.past.length - 1]
    if (merge && !this.future.length && last?.kind === 'layers' && last.prop === prop) {
      this.layers[i] = { ...this.layers[i], ...patch }
      last.after = this.snaps()
      this.changed()
      return
    }
    this.structural(() => { this.layers[i] = { ...this.layers[i], ...patch } }, prop)
  }

  // ── History ───────────────────────────────────────────────────────────────
  get canUndo() { return this.past.length > 0 }
  get canRedo() { return this.future.length > 0 }

  private sizeOf(s: Step) {
    if (s.kind === 'pixels') return s.px.before.width * s.px.before.height * 8
    return s.before.filter(b => !s.after.some(a => a.data === b.data)).length * W * H * 4
  }

  private push(s: Step) {
    for (const f of this.future) this.bytes -= this.sizeOf(f)
    this.future = []
    this.past.push(s)
    this.bytes += this.sizeOf(s)
    while (this.past.length > HISTORY_STEPS || (this.bytes > HISTORY_BYTES && this.past.length > 1)) this.bytes -= this.sizeOf(this.past.shift()!)
  }

  undo() {
    const s = this.past.pop()
    if (!s) return
    this.future.unshift(s)
    if (s.kind === 'pixels') this.putPixels(s.px.layer, s.px.x, s.px.y, s.px.before)
    else { this.restore(s.before, s.beforeActive); this.changed() }
  }

  redo() {
    const s = this.future.shift()
    if (!s) return
    this.past.push(s)
    if (s.kind === 'pixels') this.putPixels(s.px.layer, s.px.x, s.px.y, s.px.after)
    else { this.restore(s.after, s.afterActive); this.changed() }
  }

  private putPixels(id: string, x: number, y: number, data: HTMLCanvasElement) {
    const l = this.layers.find(v => v.id === id)
    if (!l) return
    const g = ctx(l.canvas)
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    g.clearRect(x, y, data.width, data.height)
    g.drawImage(data, x, y)
    g.restore()
    l.rev++
    this.region([x, y, x + data.width, y + data.height])
  }

  /** redraw: false when what shows does not change (a stroke already shown while it was drawn) */
  private pixelsStep(l: Layer, r: Rect, draw: (g: CanvasRenderingContext2D) => void, redraw = true) {
    const [x, y, x1, y1] = r
    const w = x1 - x
    const h = y1 - y
    if (w <= 0 || h <= 0) return
    const before = copyOf(l.canvas, x, y, w, h)
    draw(ctx(l.canvas))
    const after = copyOf(l.canvas, x, y, w, h)
    l.rev++
    this.push({ kind: 'pixels', px: { layer: l.id, x, y, before, after } })
    if (redraw) this.region(r)
    else this.onChange()
  }

  /** A change inside a region only: redraw and upload just that (not the whole skin) */
  private region(r: Rect) {
    this.hurt(r)
    this.onChange()
  }

  private changed() {
    this.damage = 'all'
    this.onChange()
  }

  private hurt(r: Rect) {
    if (this.damage === 'all') return
    this.damage = addRect(this.damage ?? [], r)
  }

  // ── Strokes: the 3D view lays dabs (atlas px) ─────────────────────────────
  beginStroke(brush: Brush, colour: string, erase: boolean) {
    this.stroke = { brush, colour, erase, box: [Infinity, Infinity, -Infinity, -Infinity], stamp: stampOf(brush, colour) }
    const g = ctx(this.buffer)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, W, H)
    g.imageSmoothingEnabled = brush.shape !== 'square'
  }

  get stroking() { return !!this.stroke }

  dab(x: number, y: number, size: number, alpha: number, rot = 0) {
    const s = this.stroke
    if (!s) return
    drawDab(ctx(this.buffer), s.brush, s.stamp, { x, y, size, alpha, rot })
    const r = size / 2 + 2
    const box: Rect = [x - r, y - r, x + r, y + r]
    s.box = [Math.min(s.box[0], box[0]), Math.min(s.box[1], box[1]), Math.max(s.box[2], box[2]), Math.max(s.box[3], box[3])]
    this.hurt(box)
  }

  /** The stroke buffer, clipped to the skin, joined to a layer canvas (within a region) */
  private applyStroke(g: CanvasRenderingContext2D, l: Layer, r: Rect) {
    const s = this.stroke!
    const [x, y, w, h] = [r[0], r[1], r[2] - r[0], r[3] - r[1]]
    const tg = ctx(this.temp)
    tg.save()
    tg.setTransform(1, 0, 0, 1, 0, 0)
    clipTo(tg, x, y, w, h)
    tg.globalAlpha = 1
    tg.clearRect(x, y, w, h)
    tg.globalCompositeOperation = 'source-over'
    tg.drawImage(this.buffer, x, y, w, h, x, y, w, h)
    tg.globalCompositeOperation = 'destination-in'
    tg.drawImage(this.mask, x, y, w, h, x, y, w, h)
    tg.restore()
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = s.brush.opacity
    g.globalCompositeOperation = s.erase ? 'destination-out' : l.alphaLock ? 'source-atop' : 'source-over'
    g.drawImage(this.temp, x, y, w, h, x, y, w, h)
    g.restore()
  }

  endStroke() {
    const s = this.stroke
    if (!s) return
    const box = clampRect(s.box)
    if (box) {
      const l = this.layer
      // the stroke joins its layer exactly as `composite` showed it while it was drawn: nothing to redraw
      this.pixelsStep(l, box, g => this.applyStroke(g, l, box), false)
    }
    this.stroke = null
  }

  cancelStroke() {
    const s = this.stroke
    if (!s) return
    this.stroke = null
    const box = clampRect(s.box)
    if (box) this.hurt(box)
  }

  // ── Fill and pick (atlas px) ──────────────────────────────────────────────
  /** Flood fill on the active layer, bounded by what shows on every visible layer and by the
   *  edges of the face (each face of each block fills on its own) */
  /** pattern: lay stripes, dots or a checker of `colour` and `pattern.second` instead of one colour; its
   *  unit is in atlas px and counts from the face's corner, so it lines up with the on-chain pixels */
  fill(x: number, y: number, colour: string, tolerance: number, pattern?: FillPattern) {
    x = Math.floor(x)
    y = Math.floor(y)
    if (x < 0 || y < 0 || x >= W || y >= H) return false
    this.composite('all', false)
    const ref = pixelsOf(this.comp, 0, 0, W, H)
    this.maskPx ??= pixelsOf(this.mask, 0, 0, W, H) // the mask never changes
    const mk = this.maskPx
    const at = (y * W + x) * 4
    if (mk[at + 3] < 128) return false
    const [r0, g0, b0, a0] = [ref[at], ref[at + 1], ref[at + 2], ref[at + 3]]
    const tol = tolerance * tolerance * 4 * 255 * 255
    const near = (i: number) => {
      const p = i * 4
      if (mk[p + 3] < 128) return false
      const dr = ref[p] - r0, dg = ref[p + 1] - g0, db = ref[p + 2] - b0, da = ref[p + 3] - a0
      return dr * dr + dg * dg + db * db + da * da <= tol
    }
    const hit = new Uint8Array(W * H)
    const stack = [y * W + x]
    let minX = x, minY = y, maxX = x, maxY = y
    while (stack.length) {
      const i = stack.pop()!
      if (hit[i]) continue
      const yy = (i / W) | 0
      let l = i
      while (l % W > 0 && !hit[l - 1] && near(l - 1)) l--
      let r = i
      while (r % W < W - 1 && !hit[r + 1] && near(r + 1)) r++
      for (let k = l; k <= r; k++) {
        hit[k] = 1
        if (yy > 0 && !hit[k - W] && near(k - W)) stack.push(k - W)
        if (yy < H - 1 && !hit[k + W] && near(k + W)) stack.push(k + W)
      }
      minX = Math.min(minX, l % W); maxX = Math.max(maxX, r % W)
      minY = Math.min(minY, yy); maxY = Math.max(maxY, yy)
    }
    const x0 = Math.max(0, minX - 1), y0 = Math.max(0, minY - 1)
    const x1 = Math.min(W, maxX + 2), y1 = Math.min(H, maxY + 2)
    const w = x1 - x0, h = y1 - y0
    const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
    const [cr, cg, cb] = rgb(colour)
    const [sr, sg, sb] = pattern ? rgb(pattern.second) : [cr, cg, cb]
    // the face the fill starts on: the pattern counts from its corner
    const face = FACES.find(f => x >= f.rect.x - 6 && x < f.rect.x + f.rect.w + 6 && y >= f.rect.y - 6 && y < f.rect.y + f.rect.h + 6)
    const ox = face?.rect.x ?? 0, oy = face?.rect.y ?? 0
    const first = (gx: number, gy: number) => {
      if (!pattern) return true
      // the gutter around the face repeats its edge (no seam where the texture is filtered)
      if (face) { gx = Math.min(Math.max(gx, ox), ox + face.rect.w - 1); gy = Math.min(Math.max(gy, oy), oy + face.rect.h - 1) }
      const u = pattern.unit, i = Math.floor((gx - ox) / u), j = Math.floor((gy - oy) / u)
      if (pattern.kind === 'stripes') return Math.floor((i + j) / 2) % 2 === 0 // diagonal, two units wide
      if (pattern.kind === 'checker') return (i + j) % 2 === 0
      // dots: a round dot in each cell of two units
      const cx = (Math.floor((gx - ox) / (2 * u)) + 0.5) * 2 * u, cy = (Math.floor((gy - oy) / (2 * u)) + 0.5) * 2 * u
      return Math.hypot(gx - ox + 0.5 - cx, gy - oy + 0.5 - cy) > u * 0.62
    }
    const l = this.layer
    this.pixelsStep(l, [x0, y0, x1, y1], g => {
      const t = makeCanvas(w, h)
      const tg = t.getContext('2d')!
      const im = tg.createImageData(w, h)
      for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
        const gx = x0 + xx, gy = y0 + yy, i = gy * W + gx
        // grow one pixel so anti-aliased edges leave no halo
        let on = hit[i] === 1
        if (!on && mk[i * 4 + 3] >= 128) on = (gx > 0 && hit[i - 1] === 1) || (gx < W - 1 && hit[i + 1] === 1) || (gy > 0 && hit[i - W] === 1) || (gy < H - 1 && hit[i + W] === 1)
        if (!on) continue
        const p = (yy * w + xx) * 4
        if (first(gx, gy)) { im.data[p] = cr; im.data[p + 1] = cg; im.data[p + 2] = cb } else { im.data[p] = sr; im.data[p + 1] = sg; im.data[p + 2] = sb }
        im.data[p + 3] = 255
      }
      tg.putImageData(im, 0, 0)
      g.save()
      g.globalCompositeOperation = l.alphaLock ? 'source-atop' : 'source-over'
      g.drawImage(t, x0, y0)
      g.restore()
    })
    return true
  }

  /** The colour of the skin at an atlas point, as it shows */
  pick(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= W || y >= H) return null
    this.composite('all', false)
    const d = pixelsOf(this.comp, Math.floor(x), Math.floor(y), 1, 1)
    const hex = (v: number) => v.toString(16).padStart(2, '0')
    return `#${hex(d[0])}${hex(d[1])}${hex(d[2])}`
  }

  // ── Composite ─────────────────────────────────────────────────────────────
  /** Redraw `comp` (or a region of it): the paper, the layers, the stroke in progress */
  composite(region: Rect | 'all' = 'all', withStroke = true) {
    const r: Rect | null = region === 'all' ? [0, 0, W, H] : clampRect(region)
    if (!r) return
    const [x, y, w, h] = [r[0], r[1], r[2] - r[0], r[3] - r[1]]
    const g = ctx(this.comp)
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    // only the region: 'source-in' and 'destination-in' would clear the whole canvas outside it (K PAINT
    // bakes all of comp while a stroke is drawn)
    clipTo(g, x, y, w, h)
    g.globalAlpha = 1
    g.clearRect(x, y, w, h)
    g.globalCompositeOperation = 'source-over'
    g.drawImage(this.mask, x, y, w, h, x, y, w, h)
    if (this.paper !== '#ffffff') {
      g.globalCompositeOperation = 'source-in' // the paper takes the mask's shape
      g.fillStyle = this.paper
      g.fillRect(x, y, w, h)
    }
    g.globalCompositeOperation = 'source-over'
    this.layers.forEach((l, i) => {
      if (!l.visible) return
      let src = l.canvas
      if (withStroke && this.stroke && i === this.active) {
        const lg = ctx(this.live)
        lg.save()
        lg.setTransform(1, 0, 0, 1, 0, 0)
        clipTo(lg, x, y, w, h)
        lg.globalAlpha = 1
        lg.clearRect(x, y, w, h)
        lg.globalCompositeOperation = 'source-over'
        lg.drawImage(l.canvas, x, y, w, h, x, y, w, h)
        lg.restore()
        this.applyStroke(lg, l, r)
        src = this.live
      }
      g.globalAlpha = l.opacity
      g.globalCompositeOperation = l.blend
      g.drawImage(src, x, y, w, h, x, y, w, h)
    })
    // the skin's shape: nothing outside it
    g.globalAlpha = 1
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(this.mask, x, y, w, h, x, y, w, h)
    g.restore()
  }

  // ── Save and open ─────────────────────────────────────────────────────────
  async serialize(): Promise<SavedDoc> {
    const layers = await Promise.all(this.layers.map(async l => ({
      id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blend: l.blend, alphaLock: l.alphaLock,
      png: await new Promise<Blob>((ok, no) => l.canvas.toBlob(b => (b ? ok(b) : no(new Error('Could not save the layer.'))), 'image/png')),
    })))
    return { v: 2, w: W, h: H, active: this.active, layers }
  }

  async load(s: SavedDoc) {
    if (s.v !== 2 || s.w !== W || s.h !== H || !Array.isArray(s.layers) || !s.layers.length) throw new Error('This is not a K Canvas project for this K1N0.')
    const layers: Layer[] = []
    for (const sl of s.layers.slice(0, MAX_LAYERS)) {
      const c = makeCanvas()
      const bmp = await createImageBitmap(sl.png)
      const g = ctx(c)
      g.drawImage(bmp, 0, 0, W, H)
      bmp.close()
      g.globalCompositeOperation = 'destination-in'
      g.drawImage(this.mask, 0, 0)
      g.globalCompositeOperation = 'source-over'
      layers.push({
        id: typeof sl.id === 'string' ? sl.id : newId(),
        name: String(sl.name || 'Layer').slice(0, 40),
        visible: sl.visible !== false,
        opacity: Math.max(0, Math.min(1, Number(sl.opacity))) || 0,
        blend: BLENDS.some(b => b.value === sl.blend) ? sl.blend : 'source-over',
        alphaLock: !!sl.alphaLock,
        canvas: c,
        rev: 1,
      })
    }
    this.layers = layers
    this.active = Math.max(0, Math.min(layers.length - 1, Number(s.active) || 0))
    this.past = []
    this.future = []
    this.bytes = 0
    this.changed()
  }

  reset() {
    this.layers = []
    this.active = 0
    this.addLayer('Layer 1', false)
    this.past = []
    this.future = []
    this.bytes = 0
    this.changed()
  }
}

export interface SavedDoc {
  v: 2
  w: number
  h: number
  active: number
  layers: { id: string; name: string; visible: boolean; opacity: number; blend: Blend; alphaLock: boolean; png: Blob }[]
}

function clampRect(r: Rect): Rect | null {
  const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1]))
  const x1 = Math.min(W, Math.ceil(r[2])), y1 = Math.min(H, Math.ceil(r[3]))
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null
}

/** Limit a context's drawing to a rectangle (until its restore) */
function clipTo(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
}

/** Add a region to a short list: it joins a region it overlaps or nearly touches; past 24 the list folds
 *  into the regions' union (one region is always right, only slower) */
export function addRect(list: Rect[], r: Rect): Rect[] {
  const near = (a: Rect, b: Rect) => a[0] <= b[2] + 16 && b[0] <= a[2] + 16 && a[1] <= b[3] + 16 && b[1] <= a[3] + 16
  const join = (a: Rect, b: Rect): Rect => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
  let cur = r
  const rest: Rect[] = []
  for (const e of list) { if (near(e, cur)) cur = join(e, cur); else rest.push(e) }
  rest.push(cur)
  return rest.length > 24 ? [rest.reduce(join)] : rest
}
