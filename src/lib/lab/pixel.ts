// K1N0 in pixels (Pixel Forge): the logo's own proportions, lying on the X. It is the one thing
// of the drawing nobody draws: it stands in the middle of the grid, always the same, with one empty cell all around it so
// that no drawing can run into it. Artists create around it. Plain numbers, no browser.
import { BRAND, CANVAS, FIGURE_BOX, onBar } from './base'

/** what a cell of the grid is: 0-6 a block of the head, 7 the X, QUIET empty for ever, FREE the artist's */
export const FREE = -1, QUIET = 8
/** a block is w by h cells, about 3 to 2, and one cell apart from the next (user, 2027-01-02: not too much white between
 *  them); w is odd, so that the rows stand half a block aside, as bricks do. `tall` is the whole figure, the X with it */
interface Size { w: number; h: number; tall: number }
const sizeOf = (size: number): Size => (size >= 44 ? { w: 7, h: 5, tall: 34 } : size >= 32 ? { w: 5, h: 3, tall: 24 } : { w: 3, h: 2, tall: 16 })
const wide = (s: Size) => 3 * s.w + 2
const left = (size: number) => Math.floor((size - wide(sizeOf(size))) / 2), above = (size: number) => Math.floor((size - sizeOf(size).tall) / 2)
/** the column K1N0 is centred on: a drawing is mirrored around it */
export const axisOf = (size: number) => left(size) + (wide(sizeOf(size)) - 1) / 2

/** the X of the logo (public/klab/logo.svg): bars 24 by 5.6 with round corners, which cross 5.6 under the head */
function onX(x: number, y: number): boolean {
  return [1, -1].some(s => {
    const a = Math.abs((x + s * y) * Math.SQRT1_2), b = Math.abs((y - s * x) * Math.SQRT1_2)
    return a <= 12 && b <= 2.8 && !(a > 11 && b > 1.8 && (a - 11) ** 2 + (b - 1.8) ** 2 > 1)
  })
}
const maps = new Map<number, Int8Array>()
export function figureMap(size: number): Int8Array {
  const had = maps.get(size)
  if (had) return had
  const s = sizeOf(size), { w, h } = s, p = (w + 1) / 2, unit = wide(s) / 21, x0 = left(size), y0 = above(size), out = new Int8Array(size * size).fill(FREE)
  const at = (x: number, y: number) => (y + y0) * size + x + x0
  const blocks = [[p, 0], [p + w + 1, 0], [0, h + 1], [w + 1, h + 1], [2 * w + 2, h + 1], [p, 2 * h + 2], [p + w + 1, 2 * h + 2]]
  const head = (x: number, y: number) => blocks.some(([bx, by]) => x >= bx - 1 && x < bx + w + 1 && y >= by - 1 && y < by + h + 1)
  for (let y = 2 * h + 2; y < s.tall; y++) for (let x = 0; x < wide(s); x++) {
    if (head(x, y)) continue
    let hit = 0
    for (let i = 0; i < 64; i++) if (onX((x + ((i % 8) + 0.5) / 8 - wide(s) / 2) / unit, (y + ((i >> 3) + 0.5) / 8 - 3 * h - 2) / unit - 5.6)) hit++
    if (hit >= 32) out[at(x, y)] = 7
  }
  blocks.forEach(([bx, by], i) => { for (let y = by; y < by + h; y++) for (let x = bx; x < bx + w; x++) out[at(x, y)] = i })
  // the quiet cells: one all around, and everything between the blocks
  const solid = out.slice()
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (solid[y * size + x] !== FREE) continue
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < size && Y < size && solid[Y * size + X] !== FREE) out[y * size + x] = QUIET }
  }
  maps.set(size, out)
  return out
}

/** a drawing brought to another size: K1N0 is what everything is measured from, so a hat stays on its head. When it takes
 *  more of the new grid, what is beyond the edge is cut */
export function resized(cells: readonly string[], from: number, to: number): string[] {
  const map = figureMap(from), a = sizeOf(from), b = sizeOf(to), k = wide(a) / wide(b), cx = axisOf(from) + 0.5, nx = axisOf(to) + 0.5, cy = above(from) + a.tall / 2, ny = above(to) + b.tall / 2
  return Array.from({ length: to * to }, (_, i) => {
    const x = Math.floor(((i % to) + 0.5 - nx) * k + cx), y = Math.floor((Math.floor(i / to) + 0.5 - ny) * k + cy), j = y * from + x
    return x >= 0 && y >= 0 && x < from && y < from && map[j] === FREE ? cells[j] ?? '' : ''
  })
}

const light = (hex: string) => { const v = parseInt(hex.slice(1), 16); return (((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) / 255 }
/** a drawing with K1N0 in its place, whatever was there. On a dark background its black parts are cream, as in the logo */
export function withFigure(cells: readonly string[], size: number, cubes: readonly string[], body: string, ground?: string): string[] {
  const map = figureMap(size), dark = !!ground && light(ground) < 0.25
  const tone = (c: string) => (dark && light(c) < 0.25 ? BRAND.cream : c)
  return Array.from(map, (p, i) => (p === FREE ? cells[i] ?? '' : p === QUIET ? '' : p === 7 ? tone(body) : p === 3 || p > 4 ? cubes[p] : tone(cubes[p])))
}

/** Grids drawn until 2 January 2027 held a larger K1N0 that could be painted over: its cells go, what was around it stays */
export function withoutOldFigure(cells: readonly string[], size: number): string[] {
  const k = ({ 24: 4, 32: 4, 48: 6, 64: 8 } as Record<number, number>)[size] ?? 4, w = k - 1, fx = k / 12, fy = w / 10
  const top = Math.round((size - FIGURE_BOX.h * fy) / 2), left = Math.round((size - (3 * k - 1)) / 2), cx = left + (3 * k - 1) / 2
  return cells.map((c, i) => {
    const x = i % size, y = Math.floor(i / size)
    const inHead = [[1, 3], [0, 2, 4], [1, 3]].some((row, r) => y >= top + r * w && y < top + (r + 1) * w && row.some(q => x >= left + (q * k) / 2 && x < left + (q * k) / 2 + w))
    let hit = 0
    for (let n = 0; n < 16; n++) if (onBar(CANVAS / 2 + (x + ((n % 4) + 0.5) / 4 - cx) / fx, FIGURE_BOX.y + (y + ((n >> 2) + 0.5) / 4 - top) / fy)) hit++
    return inHead || hit / 16 >= 0.42 ? '' : c
  })
}
