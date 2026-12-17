// K PAINT, the on-chain form of a K Canvas artwork on a K1N0: the Lab bakes it, shows exactly what
// is stored, and its holder saves it with KLabPaint (a KLab extension of update 6).
//
// The rules (user decisions, 2026-12-17): paint only on the black base (the X and the four black
// head blocks), only with the K1N0's own colours plus ink, about 35 px per block face.
// Every face of the base (atlas.ts, bottoms excluded) is reduced to PAINT_DENSITY px per world unit
// and each pixel becomes one of five SLOTS: ink, background, centre, front left, front right.
// Slots, not colours: the same paint shows in each K1N0's own colours, so an artist's skin fits any
// K1N0 and a K1N0 never shows a colour that is not its own.
// Encoding: faces in FACES order, rows top to bottom, in runs of one slot: a byte slot (3 bits) << 5 |
// n, where n 0-30 is a run of n+1 px and n = 31 is followed by v, 1-3 bytes of 7 bits (lowest first, the
// top bit set when another follows), for a run of 32+v px: a whole face of one slot is one run.
// A K1N0 with no paint stores nothing: it is the clay. Every paint is saved with its image (image.ts):
// what the K1N0's image shows, made here once so its metadata never redraws it.
import { FACES, type Face } from './atlas'

export const PAINT_DENSITY = 35 // px per world unit: a head block's top is 35 × 35 px
export const INK = '#0f0d0a'
export const SLOT_NAMES = ['Ink', 'Background', 'Centre', 'Front left', 'Front right'] as const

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
}

const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

let small: HTMLCanvasElement | null = null
let preview: HTMLCanvasElement | null = null

/** Bake a composited drawing (atlas size, the base's paper and every layer) into K PAINT.
 *  palette: the five slot colours [ink, background, centre, front left, front right].
 *  density: px per world unit (a holder's paint: PAINT_DENSITY; an artist's skin: up to 300, the
 *  drawing's own detail). The preview (the atlas as it would look on-chain) is drawn for a holder's paint. */
export function bake(comp: HTMLCanvasElement, palette: string[], density = PAINT_DENSITY): Baked {
  const pal = palette.map(rgbOf)
  const faces = density === PAINT_DENSITY ? PAINT_FACES : paintFacesAt(density)
  const pixels = faces.reduce((n, f) => n + f.w * f.h, 0)
  const drawPreview = density === PAINT_DENSITY
  small ??= document.createElement('canvas')
  preview ??= document.createElement('canvas')
  if (drawPreview && (preview.width !== comp.width || preview.height !== comp.height)) { preview.width = comp.width; preview.height = comp.height }
  const pg = preview.getContext('2d')!
  if (drawPreview) {
    pg.clearRect(0, 0, preview.width, preview.height)
    pg.drawImage(comp, 0, 0) // gutters and anything outside the faces stay as drawn
  }
  const slots = new Uint8Array(pixels)
  let at = 0
  let painted = 0
  for (const { face, w, h } of faces) {
    const r = face.rect
    small.width = w
    small.height = h
    const sg = small.getContext('2d', { willReadFrequently: true })!
    sg.imageSmoothingEnabled = true
    sg.imageSmoothingQuality = 'high'
    sg.drawImage(comp, r.x, r.y, r.w, r.h, 0, 0, w, h) // area average: what a pixel mostly is
    const img = sg.getImageData(0, 0, w, h)
    const d = img.data
    for (let i = 0; i < w * h; i++) {
      const R = d[i * 4], G = d[i * 4 + 1], B = d[i * 4 + 2]
      let best = 0
      let bestD = Infinity
      for (let s = 0; s < pal.length; s++) {
        const dr = R - pal[s][0], dg = G - pal[s][1], db = B - pal[s][2]
        // weighted: the eye sees green most, blue least
        const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db
        if (dist < bestD) { bestD = dist; best = s }
      }
      slots[at++] = best
      if (best !== 0) painted++
      if (drawPreview) {
        const c = pal[best]
        d[i * 4] = c[0]
        d[i * 4 + 1] = c[1]
        d[i * 4 + 2] = c[2]
        d[i * 4 + 3] = 255
      }
    }
    if (!drawPreview) continue
    sg.putImageData(img, 0, 0)
    // back to the drawing's size, hard-edged, over the face and its gutter (no seam on the clay)
    pg.imageSmoothingEnabled = false
    pg.drawImage(small, 0, 0, w, h, r.x, r.y, r.w, r.h)
    pg.drawImage(small, 0, 0, 1, h, r.x - 6, r.y, 6, r.h) // left gutter: the first column
    pg.drawImage(small, w - 1, 0, 1, h, r.x + r.w, r.y, 6, r.h)
    pg.drawImage(small, 0, 0, w, 1, r.x, r.y - 6, r.w, 6)
    pg.drawImage(small, 0, h - 1, w, 1, r.x, r.y + r.h, r.w, 6)
  }
  // nothing painted: nothing to store, the K1N0 is its clay
  const runs = painted ? encodePaint(slots) : new Uint8Array(0)
  return { slots, runs, bytes: runs.length, painted: painted / pixels, preview }
}

/** KLabPaint's limits: a holder's paint, its image, and the two together (bytes) */
export const MAX_PAINT_BYTES = 12_000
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
