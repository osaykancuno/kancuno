// K PAINT, the on-chain form of a K Canvas artwork on a K1N0 (phase A: the Lab bakes it and shows
// exactly what would be stored; phase B stores it with the K PAINT extension and renderer update 6).
//
// The rules (user decisions, 2026-12-17): paint only on the black base (the X and the four black
// head blocks), only with the K1N0's own colours plus ink, about 35 px per block face.
// Every face of the base (atlas.ts, bottoms excluded) is reduced to PAINT_DENSITY px per world unit
// and each pixel becomes one of five SLOTS: ink, background, centre, front left, front right.
// Slots, not colours: the same paint shows in each K1N0's own colours, so an artist's skin fits any
// K1N0 and a K1N0 never shows a colour that is not its own.
// Encoding: faces in FACES order, rows top to bottom, in runs of one slot: a byte slot (3 bits) << 5 |
// n, where n 0-30 is a run of n+1 px and n = 31 is followed by a byte m for a run of 32+m px (up to 287).
// A K1N0 with no paint stores nothing: it is the clay. Size and gas are estimates until the K PAINT
// extension exists.
import { FACES, type Face } from './atlas'

export const PAINT_DENSITY = 35 // px per world unit: a head block's top is 35 × 35 px
export const INK = '#0f0d0a'
export const SLOT_NAMES = ['Ink', 'Background', 'Centre', 'Front left', 'Front right'] as const

/** A face at on-chain size */
export interface PaintFace { face: Face; w: number; h: number }
export const PAINT_FACES: PaintFace[] = FACES.map(face => ({
  face,
  w: Math.max(1, Math.round(face.eu * 2 * PAINT_DENSITY)),
  h: Math.max(1, Math.round(face.ev * 2 * PAINT_DENSITY)),
}))
export const PAINT_PIXELS = PAINT_FACES.reduce((n, f) => n + f.w * f.h, 0)

export interface Baked {
  /** one slot (0-4) per on-chain pixel, faces in order */
  slots: Uint8Array
  /** the encoded size in bytes (runs of one slot) */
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
 *  palette: the five slot colours [ink, background, centre, front left, front right]. */
export function bake(comp: HTMLCanvasElement, palette: string[]): Baked {
  const pal = palette.map(rgbOf)
  small ??= document.createElement('canvas')
  preview ??= document.createElement('canvas')
  if (preview.width !== comp.width || preview.height !== comp.height) { preview.width = comp.width; preview.height = comp.height }
  const pg = preview.getContext('2d')!
  pg.clearRect(0, 0, preview.width, preview.height)
  pg.drawImage(comp, 0, 0) // gutters and anything outside the faces stay as drawn
  const slots = new Uint8Array(PAINT_PIXELS)
  let at = 0
  let bytes = 0
  let painted = 0
  let prev = -1
  let run = 0
  for (const { face, w, h } of PAINT_FACES) {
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
      ;[d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]] = [...pal[best], 255]
      // runs of one slot across rows and faces in order: 1 byte up to 31 px, 2 bytes up to 287
      if (best === prev && run < 287) run++
      else { if (run) bytes += run <= 31 ? 1 : 2; prev = best; run = 1 }
    }
    sg.putImageData(img, 0, 0)
    // back to the drawing's size, hard-edged, over the face and its gutter (no seam on the clay)
    pg.imageSmoothingEnabled = false
    pg.drawImage(small, 0, 0, w, h, r.x, r.y, r.w, r.h)
    pg.drawImage(small, 0, 0, 1, h, r.x - 6, r.y, 6, r.h) // left gutter: the first column
    pg.drawImage(small, w - 1, 0, 1, h, r.x + r.w, r.y, 6, r.h)
    pg.drawImage(small, 0, 0, w, 1, r.x, r.y - 6, r.w, 6)
    pg.drawImage(small, 0, h - 1, w, 1, r.x, r.y + r.h, r.w, 6)
  }
  if (run) bytes += run <= 31 ? 1 : 2
  // nothing painted: nothing to store, the K1N0 is its clay
  return { slots, bytes: painted ? bytes : 0, painted: painted / PAINT_PIXELS, preview }
}

/** Gas to store `bytes` of paint (SSTORE2-style: a contract holding the data, plus the call):
 *  an estimate for phase A, until the K PAINT extension is written and measured. */
export function paintGas(bytes: number): number {
  return 21_000 + 32_000 + 25_000 + bytes * (200 + 16)
}
