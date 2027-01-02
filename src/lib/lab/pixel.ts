// K1N0 in pixels (Pixel Forge): the logo's own proportions, blocks 3 to 2 with a gap, lying on the X. It is the one thing
// of the drawing nobody draws: it stands in the middle of the grid, always the same, with one empty cell all around it so
// that no drawing can run into it. Artists create around it. Plain numbers, no browser.
import { BRAND, CANVAS, FIGURE_BOX, onBar } from './base'

/** the blocks as the logo has them: column and row, on a figure 11 wide */
const BLOCKS = [[2, 0], [6, 0], [0, 3], [4, 3], [8, 3], [2, 6], [6, 6]] as const
/** what a cell of the grid is: 0-6 a block of the head, 7 the X, QUIET empty for ever, FREE the artist's */
export const FREE = -1, QUIET = 8
const scaleOf = (size: number) => (size >= 44 ? 2 : 1)
/** the column K1N0 is centred on: a drawing is mirrored around it */
export const axisOf = (size: number) => Math.floor((size - 11 * scaleOf(size)) / 2) + (11 * scaleOf(size) - 1) / 2

const SMALL = ['..xxxxxxx..', '...xxxxx...', '...xxxxx...', '..xxxxxxx..', '.xxxx.xxxx.', 'xxxx...xxxx', '.xx.....xx.'] // the X under the head, at one cell a block's third
/** the X at two cells: bars 24 by 5.6 that cross 5.6 under the head, as in public/klab/logo.svg */
function onX(x: number, y: number): boolean {
  const dx = x - 11, dy = y - 21.6, h = Math.SQRT1_2
  return [1, -1].some(s => {
    const a = Math.abs((dx + s * dy) * h), b = Math.abs((dy - s * dx) * h)
    return a <= 12 && b <= 2.8 && !(a > 11 && b > 1.8 && (a - 11) ** 2 + (b - 1.8) ** 2 > 1)
  })
}
const maps = new Map<number, Int8Array>()
export function figureMap(size: number): Int8Array {
  const had = maps.get(size)
  if (had) return had
  const k = scaleOf(size), x0 = Math.floor((size - 11 * k) / 2), y0 = Math.floor((size - 16 * k) / 2), out = new Int8Array(size * size).fill(FREE)
  const at = (x: number, y: number) => (y + y0) * size + x + x0
  const head = (x: number, y: number) => BLOCKS.some(([bx, by]) => x >= bx * k - 1 && x < (bx + 3) * k + 1 && y >= by * k - 1 && y < (by + 2) * k + 1)
  for (let y = 0; y < 16 * k; y++) for (let x = 0; x < 11 * k; x++) {
    if (k === 1) { if (SMALL[y - 9]?.[x] === 'x') out[at(x, y)] = 7; continue }
    if (y < 11 || head(x, y)) continue
    let hit = 0
    for (let i = 0; i < 64; i++) if (onX(x + ((i % 8) + 0.5) / 8, y + ((i >> 3) + 0.5) / 8)) hit++
    if (hit >= 32) out[at(x, y)] = 7
  }
  BLOCKS.forEach(([bx, by], i) => { for (let y = by * k; y < (by + 2) * k; y++) for (let x = bx * k; x < (bx + 3) * k; x++) out[at(x, y)] = i })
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
  const map = figureMap(from), k = scaleOf(from) / scaleOf(to), cx = axisOf(from) + 0.5, nx = axisOf(to) + 0.5
  return Array.from({ length: to * to }, (_, i) => {
    const x = Math.floor(((i % to) + 0.5 - nx) * k + cx), y = Math.floor((Math.floor(i / to) + 0.5 - to / 2) * k + from / 2), j = y * from + x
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
