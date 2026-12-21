// K PAINT, the on-chain form of a K Canvas artwork on a K1N0: the Lab bakes it, shows exactly what
// is stored, and its holder saves it with KLabPaint (a KLab extension of update 6).
//
// The rules (user decisions, 2026-12-17): paint only on the black base (the X and the four black
// head blocks), only with the three colours of the K1N0's own blocks plus ink (user, 2026-12-21: the
// background chosen at the reveal stays as it is; a K1N0 starts black and its holder brings it to light); 70 px per block face (user, 2026-12-21: was 35),
// the same detail as the K1N0's image, so the paint, the 3D piece and the image on marketplaces match.
// Every face of the base (atlas.ts, bottoms excluded) is reduced to PAINT_DENSITY px per world unit
// and each pixel becomes one of four SLOTS: ink, centre, front left, front right.
// Slots, not colours: the same paint shows in each K1N0's own colours, so an artist's skin fits any
// K1N0 and a K1N0 never shows a colour that is not its own.
// Encoding: faces in FACES order, rows top to bottom, in runs of one slot: a byte slot (3 bits) << 5 |
// n, where n 0-30 is a run of n+1 px and n = 31 is followed by v, 1-3 bytes of 7 bits (lowest first, the
// top bit set when another follows), for a run of 32+v px: a whole face of one slot is one run.
// Slots are 0-3 only (4-6 are kept for the colours a merged K1N0 gains). A first byte of 0xFF is reserved for a later format (more slots, for merged K1N0
// with more colours, user 2026-12-21): this encoder never writes it (its first byte is a slot 0-3 run).
// A K1N0 with no paint stores nothing: it is the clay. Every paint is saved with its image (image.ts):
// what the K1N0's image shows, made here once so its metadata never redraws it.
import { DENSITY, FACES, type Face } from './atlas'

export const PAINT_DENSITY = 70 // px per world unit (KLabPaint.HOLDER_DENSITY): a head block's top is 70 × 70 px
export const INK = '#0f0d0a'
export const SLOT_NAMES = ['Ink', 'Centre', 'Front left', 'Front right'] as const

/** A face at on-chain size */
export interface PaintFace { face: Face; w: number; h: number }
/** Face sizes in px for a density, with the contract's integer maths (KLabPaint.faceSize): sizes in
 *  thousandths of a world unit, rounded half up, so the Lab and the chain never differ by a pixel. */
export const faceSizeAt = (face: Face, density: number): [number, number] => [
  Math.max(1, Math.floor((Math.round(face.eu * 2000) * density + 500) / 1000)),
  Math.max(1, Math.floor((Math.round(face.ev * 2000) * density + 500) / 1000)),
]
export const paintFacesAt = (density: number): PaintFace[] => FACES.map(face => { const [w, h] = faceSizeAt(face, density); return { face, w, h } })
export const PAINT_FACES: PaintFace[] = paintFacesAt(PAINT_DENSITY)
export const PAINT_PIXELS = PAINT_FACES.reduce((n, f) => n + f.w * f.h, 0)

export interface Baked {
  /** one slot (0-4) per on-chain pixel, faces in order */
  slots: Uint8Array
  /** the runs (the format above; empty when nothing is painted) */
  runs: Uint8Array
  /** their size in bytes */
  bytes: number
  /** how much of the base is painted (not ink), 0-1 */
  painted: number
  /** the atlas as it would look on-chain, at the drawing's size (for the 3D view) */
  preview: HTMLCanvasElement
  /** the faces of the preview this bake redrew (atlas px, with their gutters), null for all of it */
  changed: [number, number, number, number][] | null
}

/** The slot nearest to a colour (weighted: the eye sees green most, blue least) */
function nearestSlot(pal: [number, number, number][], R: number, G: number, B: number): number {
  let best = 0
  let bestD = Infinity
  for (let s = 0; s < pal.length; s++) {
    const dr = R - pal[s][0], dg = G - pal[s][1], db = B - pal[s][2]
    const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db
    if (dist < bestD) { bestD = dist; best = s }
  }
  return best
}

const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

let reader: HTMLCanvasElement | null = null // the drawing's pixels, read where a bake needs them
let out: HTMLCanvasElement | null = null // cells of one face, baked
let preview: HTMLCanvasElement | null = null
/** a holder's paint, face by face, as last baked: a stroke re-bakes only what it touches */
let cache: { key: string; comp: HTMLCanvasElement; slots: Uint8Array[]; painted: number[] } | null = null

/** The drawing's pixels in a region, read through a canvas of their own (the drawing stays on the GPU) */
function pixelsAt(comp: HTMLCanvasElement, x: number, y: number, w: number, h: number): Uint8ClampedArray {
  reader ??= document.createElement('canvas')
  if (reader.width < w || reader.height < h) { reader.width = Math.max(reader.width, w); reader.height = Math.max(reader.height, h) }
  const g = reader.getContext('2d', { willReadFrequently: true })!
  g.globalCompositeOperation = 'copy'
  g.drawImage(comp, x, y, w, h, 0, 0, w, h)
  return g.getImageData(0, 0, w, h).data
}

type Box = [number, number, number, number]

/** Bake a composited drawing (atlas size, the base's paper and every layer) into K PAINT.
 *  palette: the four slot colours [ink, centre, front left, front right] (the background is never paint).
 *  density: px per world unit (a holder's paint: PAINT_DENSITY; an artist's skin: up to 300, the
 *  drawing's own detail). The preview (the atlas as it would look on-chain) is drawn for a holder's paint.
 *  boxes: for a holder's paint, the parts of the drawing that changed since the last bake (atlas px):
 *  only the cells under them are baked again ([] = nothing new). encode false: skip the runs (bytes 0),
 *  for the view during a stroke.
 *  Every on-chain pixel is the colour most of its K × K samples have (never an average, which turns the
 *  edge between two colours into a third one); sample i of a face row is drawing pixel
 *  rect.x + floor((i + 0.5) * rect.w / (w × K)), the same in every kind of bake, so a stroke's preview and
 *  the paint that is saved can never differ.
 *  grid: draw the on-chain pixels' grid over the preview (a guide on screen only: never in the paint, its
 *  measure or an export). view false: only the paint (to save or show it as the NFT): the 3D view's preview
 *  and its cache stay as they are. */
export function bake(comp: HTMLCanvasElement, palette: string[], density = PAINT_DENSITY, boxes: Box[] | null = null, encode = true, grid = false, view = true): Baked {
  const pal = palette.map(rgbOf)
  const faces = density === PAINT_DENSITY ? PAINT_FACES : paintFacesAt(density)
  const pixels = faces.reduce((n, f) => n + f.w * f.h, 0)
  const drawPreview = view && density === PAINT_DENSITY
  out ??= document.createElement('canvas')
  preview ??= document.createElement('canvas')
  const key = palette.join() + '|' + comp.width + 'x' + comp.height + (grid ? '|grid' : '')
  const partial = drawPreview && !!boxes && cache?.key === key && cache.comp === comp
  if (drawPreview && !partial) cache = { key, comp, slots: faces.map(f => new Uint8Array(f.w * f.h)), painted: faces.map(() => 0) }
  if (drawPreview && (preview.width !== comp.width || preview.height !== comp.height)) { preview.width = comp.width; preview.height = comp.height }
  const pg = preview.getContext('2d')!
  if (drawPreview && !partial) {
    pg.clearRect(0, 0, preview.width, preview.height)
    pg.drawImage(comp, 0, 0) // anything outside the faces stays as drawn
  }
  const og = out.getContext('2d')!
  const K = density * 2 <= DENSITY ? 2 : 1
  const slots = !drawPreview || encode ? new Uint8Array(pixels) : null
  let at = 0
  let painted = 0
  const changed: Box[] | null = partial ? [] : null

  /** bake cells [cx0, cx1) × [cy0, cy1) of a face into its slots (and the preview) */
  const cells = (fi: number, fslots: Uint8Array, cx0: number, cy0: number, cx1: number, cy1: number) => {
    const { face, w, h } = faces[fi]
    const r = face.rect
    const cw = cx1 - cx0, ch = cy1 - cy0
    // the drawing pixels of the samples, and the region that holds them
    const sx = new Int32Array(cw * K), sy = new Int32Array(ch * K)
    for (let i = 0; i < cw * K; i++) sx[i] = r.x + Math.floor(((cx0 * K + i + 0.5) * r.w) / (w * K))
    for (let i = 0; i < ch * K; i++) sy[i] = r.y + Math.floor(((cy0 * K + i + 0.5) * r.h) / (h * K))
    const ax = sx[0], ay = sy[0], aw = sx[sx.length - 1] - ax + 1, ah = sy[sy.length - 1] - ay + 1
    const src = pixelsAt(comp, ax, ay, aw, ah)
    let lastRGB = -1, lastSlot = 0
    const slotAt = (px: number, py: number) => {
      const o = ((py - ay) * aw + (px - ax)) * 4
      const rgb = src[o] << 16 | src[o + 1] << 8 | src[o + 2]
      if (rgb !== lastRGB) { lastRGB = rgb; lastSlot = nearestSlot(pal, src[o], src[o + 1], src[o + 2]) }
      return lastSlot
    }
    const img = drawPreview ? og.createImageData(cw, ch) : null
    const d = img?.data
    let delta = 0
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      let best: number
      if (K === 1) best = slotAt(sx[x], sy[y])
      else {
        // four samples: the colour most of them have, the first one on a tie
        const x2 = x * 2, y2 = y * 2
        const a = slotAt(sx[x2], sy[y2]), b = slotAt(sx[x2 + 1], sy[y2])
        const c = slotAt(sx[x2], sy[y2 + 1]), e = slotAt(sx[x2 + 1], sy[y2 + 1])
        best = a
        let n = 1 + (b === a ? 1 : 0) + (c === a ? 1 : 0) + (e === a ? 1 : 0)
        if (n < 3) {
          const nb = b !== a ? 1 + (c === b ? 1 : 0) + (e === b ? 1 : 0) : 0
          if (nb > n) { best = b; n = nb }
          const nc = c !== a && c !== b ? 1 + (e === c ? 1 : 0) : 0
          if (nc > n) best = c
        }
      }
      const i = (cy0 + y) * w + cx0 + x
      delta += (best !== 0 ? 1 : 0) - (fslots[i] !== 0 ? 1 : 0)
      fslots[i] = best
      if (d) {
        const col = pal[best], q = (y * cw + x) * 4
        d[q] = col[0]
        d[q + 1] = col[1]
        d[q + 2] = col[2]
        d[q + 3] = 255
      }
    }
    if (!img) return delta
    if (out!.width < cw || out!.height < ch) { out!.width = Math.max(out!.width, cw); out!.height = Math.max(out!.height, ch) }
    og.putImageData(img, 0, 0)
    // back to the drawing's size, hard-edged; where the cells reach the face's edge, over its gutter too
    const X = (cx: number) => r.x + (cx * r.w) / w, Y = (cy: number) => r.y + (cy * r.h) / h
    const x0 = X(cx0), x1 = X(cx1), y0 = Y(cy0), y1 = Y(cy1)
    pg.imageSmoothingEnabled = false
    pg.drawImage(out!, 0, 0, cw, ch, x0, y0, x1 - x0, y1 - y0)
    if (cx0 === 0) pg.drawImage(out!, 0, 0, 1, ch, r.x - 6, y0, 6, y1 - y0)
    if (cx1 === w) pg.drawImage(out!, cw - 1, 0, 1, ch, r.x + r.w, y0, 6, y1 - y0)
    if (cy0 === 0) pg.drawImage(out!, 0, 0, cw, 1, x0, r.y - 6, x1 - x0, 6)
    if (cy1 === h) pg.drawImage(out!, 0, ch - 1, cw, 1, x0, r.y + r.h, x1 - x0, 6)
    if (grid) {
      // thin lines between the on-chain pixels, inside the face; clipped to the cells just drawn, so a line
      // at their border gets only its inner half here and never darkens where it was drawn before
      pg.save()
      pg.beginPath()
      pg.rect(x0, y0, x1 - x0, y1 - y0)
      pg.clip()
      pg.fillStyle = 'rgba(128, 120, 110, 0.5)'
      for (let cx = Math.max(1, cx0); cx <= Math.min(w - 1, cx1); cx++) pg.fillRect(X(cx) - 0.35, y0, 0.7, y1 - y0)
      for (let cy = Math.max(1, cy0); cy <= Math.min(h - 1, cy1); cy++) pg.fillRect(x0, Y(cy) - 0.35, x1 - x0, 0.7)
      pg.restore()
    }
    changed?.push([Math.floor(x0) - 6, Math.floor(y0) - 6, Math.ceil(x1) + 6, Math.ceil(y1) + 6])
    return delta
  }

  faces.forEach(({ face, w, h }, fi) => {
    const r = face.rect
    const fslots = drawPreview ? cache!.slots[fi] : new Uint8Array(w * h)
    if (!partial) {
      const delta = cells(fi, fslots, 0, 0, w, h)
      if (drawPreview) cache!.painted[fi] += delta
      else painted += delta
    } else {
      // only the cells under a change (and one around): the samples are a whole bake's, so the result is too
      for (const b of boxes!) {
        if (r.x - 6 > b[2] || r.x + r.w + 6 < b[0] || r.y - 6 > b[3] || r.y + r.h + 6 < b[1]) continue
        const cx0 = Math.max(0, Math.floor(((b[0] - r.x) * w) / r.w) - 1), cx1 = Math.min(w, Math.ceil(((b[2] - r.x) * w) / r.w) + 1)
        const cy0 = Math.max(0, Math.floor(((b[1] - r.y) * h) / r.h) - 1), cy1 = Math.min(h, Math.ceil(((b[3] - r.y) * h) / r.h) + 1)
        if (cx1 > cx0 && cy1 > cy0) cache!.painted[fi] += cells(fi, fslots, cx0, cy0, cx1, cy1)
      }
    }
    if (slots) slots.set(fslots, at)
    at += w * h
  })
  if (drawPreview) painted = cache!.painted.reduce((n, v) => n + v, 0)
  // nothing painted: nothing to store, the K1N0 is its clay
  const runs = painted && encode && slots ? encodePaint(slots) : new Uint8Array(0)
  return { slots: slots ?? new Uint8Array(0), runs, bytes: runs.length, painted: painted / pixels, preview, changed }
}

/** KLabPaint's limits: a holder's paint, its image, and the two together (bytes) */
export const MAX_PAINT_BYTES = 16_000
export const MAX_IMAGE_BYTES = 20_000
export const MAX_TOTAL_BYTES = 32_000
export const fitsOnChain = (paint: number, image: number) => paint <= MAX_PAINT_BYTES && image <= MAX_IMAGE_BYTES && paint + image <= MAX_TOTAL_BYTES

/** Gas to save a paint and its image (`bytes`, the two together): KLabPaint.paint, measured on
 *  Hardhat (the data kept as contract code, about 217 gas a byte) */
export function paintGas(bytes: number): number {
  return 140_000 + bytes * 217
}

/** The K PAINT bytes of baked slots (the format above): what KLabPaint.paint stores */
const MAX_RUN = 32 + (1 << 21) - 1
export function encodePaint(slots: Uint8Array): Uint8Array {
  const out: number[] = []
  let i = 0
  while (i < slots.length) {
    const s = slots[i]
    let n = 1
    while (i + n < slots.length && slots[i + n] === s && n < MAX_RUN) n++
    if (n <= 31) out.push(s << 5 | (n - 1))
    else {
      out.push(s << 5 | 31)
      let v = n - 32
      for (let k = 0; k < 2 && v >= 128; k++, v >>>= 7) out.push((v & 127) | 128)
      out.push(v)
    }
    i += n
  }
  return Uint8Array.from(out)
}

/** The 3D piece's paint (KLabViewer3's P): density (uint16) then the runs, in base64 */
export const paintB64 = (density: number, bytes: Uint8Array) => {
  let s = String.fromCharCode(density >> 8, density & 255)
  for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096))
  return btoa(s)
}
