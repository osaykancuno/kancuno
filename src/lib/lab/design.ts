// The K design: one JSON document that every K.LAB tool reads and writes.
import { BRAND, CANVAS, FIGURE_BOX, HEAD_DEFAULT, K1N0_PALETTE, onBar } from './base'
import { CAM_DEFAULT, type Cam } from './orbit'
import type { KImage } from './image'
import type { Look } from './onchain'
import type { KSeven } from './seven'
import type { Stuff } from './stuff'


export type PatternKind = 'stripes' | 'dots' | 'checker' | 'scan' | 'grid'
export type Fill =
  | { kind: 'solid'; a: string }
  | { kind: 'gradient'; a: string; b: string; angle: number }
  | { kind: 'pattern'; pattern: PatternKind; a: string; b: string; scale: number }

export interface PartStyle {
  visible: boolean
  fill: Fill
  line: boolean // draw as an outline (neon tube) instead of a solid shape
}

export type PartId = 'bg' | 'body' | 'head'

export const ANIM_LOOPS = ['pulse', 'bounce', 'float', 'wave', 'blink', 'spin', 'rain', 'glitch', 'scan'] as const
export type AnimLoop = (typeof ANIM_LOOPS)[number]

export interface KDesign {
  v: 1
  name: string
  form: 'vector' | 'pixel'
  view: '3d' | 'flat' // 3D: the clay figure of the site; flat: the 2D mark (SVG)
  bg: PartStyle
  body: PartStyle
  head: PartStyle & { cubes: string[]; useFill: boolean } // per-square colours unless useFill
  fx: {
    glow: number // 0..1 neon glow
    glitch: number // 0..1 RGB split + slices
    pixel: number // 0..1 pixelate
    grain: number // 0..1 texture
    scan: number // 0..1 CRT scanlines
    depth: number // 0..1 shadow strength (3D) / offset shadow (flat)
    seed: number
  }
  grid: { size: number; gap: number; cells: string[] } // Pixel Forge: size*size cells, '' = empty
  anim: { loops: AnimLoop[]; period: number } // K Motion, period in seconds
  cam: Cam // 3D view: where the visitor turned the K to (exports keep it)
  img: KImage | null // Image Wrap: a picture printed on the 3D K (vector form only), or the room behind it
  seven?: KSeven | null // Image Wrap: a picture or a word of its own on each block of the head
  stuff?: Stuff | null // K Editor: what the figure is made of, in the Lab only (stuff.ts); absent: clay
  /** The effects of the NFT (renderer update 5) in the Lab's own engine, for any colours: a background
   *  effect (BG_FX), an effect per block (HEAD_FX: the 7 head squares, then the X), a motion of the whole
   *  K1N0 (MOTIONS) and a finish (FINISHES). The speed is anim.period. Absent: all off. */
  art?: KArtFx
  /** K1N0 mode: the on-chain look (an effect per colour, speed, 3D view) this design mints with.
   *  Set: the design is exactly a K1N0 (four colours on the black K). null/absent: free remix. */
  look?: Look | null
}

export interface KArtFx { bg: number; fx: number[]; motion: number; finish: number }
const ART_NONE: KArtFx = { bg: 0, fx: [0, 0, 0, 0, 0, 0, 0, 0], motion: 0, finish: 0 }
/** The on-chain speeds as Lab loop periods (seconds), Slow to Fast, as the NFT plays them */
export const SPEED_PERIODS = [4.8, 3.2, 2.4, 1.6]
/** A K1N0's look as the NFT's effects (centre, front left, front right = head squares 3, 5, 6) */
function artFromLook(l: Look): KArtFx {
  return { bg: l.fx[0], fx: [0, 0, 0, l.fx[1], 0, l.fx[2], l.fx[3], 0], motion: l.motion ?? 0, finish: l.finish ?? 0 }
}
/** The NFT's effects a design shows in every tool: its own (Open remix) or its K1N0 look (K1N0 mode) */
export const artOf = (d: KDesign): KArtFx => d.art ?? (d.look ? artFromLook(d.look) : ART_NONE)
/** A design standing still (a stopped preview, a PNG, a thumbnail): a scan is light that passes, and one that does not
 *  move is only a white line across the picture */
export function stillOf(d: KDesign): KDesign {
  const a = artOf(d), beam = a.bg === 12, loop = d.anim.loops.includes('scan')
  return beam || loop ? { ...d, art: beam ? { ...a, bg: 0 } : d.art, anim: loop ? { ...d.anim, loops: d.anim.loops.filter(l => l !== 'scan') } : d.anim } : d
}
/** One loop in seconds: a K1N0 plays at its look's speed, a free remix at its own period */
export const periodOf = (d: KDesign) => (d.look ? SPEED_PERIODS[d.look.speed] ?? d.anim.period : d.anim.period)
/** Change the NFT's effects of a design: a K1N0 keeps them in its look (what the contract can hold),
 *  a free remix in art */
export function withArt(d: KDesign, fn: (a: KArtFx) => void): KDesign {
  const a = { ...artOf(d), fx: artOf(d).fx.slice() }
  fn(a)
  if (d.look) return { ...d, look: { ...d.look, fx: [a.bg, a.fx[3], a.fx[5], a.fx[6]] as Look['fx'], motion: a.motion, finish: a.finish } }
  return { ...d, art: a }
}
/** What Image Wrap does to a design: one thing at a time. K1N0 wears a picture, or stands in front of it, or its seven
 *  blocks have one each, or a word each. Everything that draws or saves asks here. */
export type Wrapped = 'on' | 'back' | 'pics' | 'words' | null
export const wrapped = (d: KDesign): Wrapped => d.seven?.on ?? (d.img ? (d.img.back ? 'back' : 'on') : null)
/** The picture behind K1N0, where there is one: only the 3D view has a room */
export const roomOf = (d: KDesign): KImage | null => (d.view === '3d' && wrapped(d) === 'back' ? d.img : null)
/** The short video a design plays, worn or behind */
export const clipOf = (d: KDesign): string | null => (d.view === '3d' && !d.seven?.on && (d.img?.back || d.form === 'vector') ? d.img?.clip ?? null : null)
/** Width against height of what a design draws: a square, or the shape of the picture behind it */
export const shapeOf = (d: KDesign): number => { const r = roomOf(d); return r && r.w > 0 && r.h > 0 ? r.w / r.h : 1 }
/** The same in points, its longest side `long`; even numbers for a video */
export function frameOf(d: KDesign, long: number, even = false): { w: number; h: number } {
  const a = shapeOf(d), n = (v: number) => (even ? 2 * Math.max(8, Math.round(v / 2)) : Math.max(1, Math.round(v)))
  return a >= 1 ? { w: n(long), h: n(long / a) } : { w: n(long * a), h: n(long) }
}

/** Does anything of the NFT's effects move (so the preview must animate)? */
const artMoves = (a: KArtFx | undefined) => !!a && (a.motion > 0 || [2, 5, 12].includes(a.bg) || a.fx.some(v => [2, 3, 4, 5, 7, 8].includes(v)))
/** Does the design move at all (the Lab's loops or the NFT's effects)? */
export const moves = (d: KDesign) => d.anim.loops.length > 0 || artMoves(artOf(d)) || !!clipOf(d)

export const GRID_SIZES = [24, 32, 48, 64] as const
// Head pitch in cells per grid size (even, so the brick offset is a whole cell)
const PITCH: Record<number, number> = { 24: 4, 32: 4, 48: 6, 64: 8 }

const solid = (a: string): Fill => ({ kind: 'solid', a })
// Palette colours too dark to sit behind the ink X (it would vanish into them)
const DARK: readonly string[] = [BRAND.ink, '#1d2a6b', '#6b3e26']
/** The colour moved toward black (light colours) or white (dark ones) by k, for quiet backgrounds */
function shade(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16)
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  const light = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 140
  const to = light ? 0 : 255
  return '#' + rgb.map(c => Math.round(c + (to - c) * k).toString(16).padStart(2, '0')).join('')
}
const part = (fill: Fill, extra: Partial<PartStyle> = {}): PartStyle => ({ visible: true, line: false, fill, ...extra })

// The K as true pixel art on a size x size grid. Point-sampling the vector loses the
// 1-unit gaps between head squares, so the head is built on whole cells instead:
// squares (k-1) wide with a 1-cell gap, rows touching, the brick offset exactly k/2.
// Only the X is sampled from the vector form (4x4 supersampling per cell).
const gridCache = new Map<string, string[]>()
export function presetGrid(size: number, cubes: string[] = HEAD_DEFAULT, body: string = BRAND.ink): string[] {
  const key = `${size}|${cubes.join()}|${body}`
  let grid = gridCache.get(key)
  if (!grid) {
    grid = buildGrid(size, cubes, body)
    if (gridCache.size > 64) gridCache.clear()
    gridCache.set(key, grid)
  }
  return grid.slice()
}

function buildGrid(size: number, cubes: string[], body: string): string[] {
  const out: string[] = new Array(size * size).fill('')
  const k = PITCH[size] ?? Math.max(2, 2 * Math.round(size / 16)) // head pitch in cells
  const w = k - 1 // square side in cells
  const fx = k / 12 // cells per canvas unit, horizontally
  const fy = (3 * w) / 30 // cells per canvas unit, vertically (head height 30 → 3 squares)
  const top = Math.round((size - FIGURE_BOX.h * fy) / 2)
  const headLeft = Math.round((size - (3 * k - 1)) / 2)
  const cx = headLeft + (3 * k - 1) / 2 // the X is centred under the head, as in the artwork
  const set = (x: number, y: number, c: string) => {
    if (x >= 0 && y >= 0 && x < size && y < size) out[y * size + x] = c
  }
  // X: supersampled coverage
  const S = 4
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      let hit = 0
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const ux = CANVAS / 2 + (gx + (sx + 0.5) / S - cx) / fx
          const uy = FIGURE_BOX.y + (gy + (sy + 0.5) / S - top) / fy
          if (onBar(ux, uy)) hit++
        }
      }
      if (hit / (S * S) >= 0.42) set(gx, gy, body)
    }
  }
  // Head: two, three, two
  const cols = [[1, 3], [0, 2, 4], [1, 3]] // in half-pitch steps
  let i = 0
  cols.forEach((row, r) => {
    row.forEach(c => {
      const x0 = headLeft + (c * k) / 2
      const y0 = top + r * w
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) set(x0 + x, y0 + y, cubes[i])
      i++
    })
  })
  return out
}


export function defaultDesign(): KDesign {
  return {
    v: 1,
    name: 'Original K1N0',
    form: 'vector',
    view: '3d',
    bg: part(solid(BRAND.cream)),
    body: part(solid(BRAND.ink)),
    head: { ...part(solid(BRAND.ink)), cubes: [...HEAD_DEFAULT], useFill: false },
    fx: { glow: 0, glitch: 0, pixel: 0, grain: 0, scan: 0, depth: 0, seed: 8362 },
    grid: { size: 32, gap: 0, cells: presetGrid(32) },
    anim: { loops: [], period: 2.4 },
    cam: { ...CAM_DEFAULT },
    img: null,
    // the mark of THE K.LAB: grid on the cream field, the lime front blocks glowing
    look: { ...ORIGINAL_LOOK, fx: [...ORIGINAL_LOOK.fx] },
  }
}

/** The look of the starting K1N0 (palette effects: background Grid, front blocks Glow) */
export const ORIGINAL_LOOK: Look = { fx: [6, 0, 1, 1], speed: 1, yaw: 0, pitch: 74, zoom: 100 }

type Patch = {
  name: string
  form?: KDesign['form']
  view?: KDesign['view']
  bg?: Partial<PartStyle>
  body?: Partial<PartStyle>
  head?: Partial<KDesign['head']>
  fx?: Partial<KDesign['fx']>
  anim?: Partial<KDesign['anim']>
  grid?: Partial<KDesign['grid']>
  art?: Partial<KArtFx>
}

export function makeDesign(p: Patch): KDesign {
  const d = defaultDesign()
  const head = { ...d.head, ...p.head }
  return {
    ...d,
    name: p.name,
    form: p.form ?? d.form,
    view: p.view ?? d.view,
    bg: { ...d.bg, ...p.bg },
    body: { ...d.body, ...p.body },
    head,
    fx: { ...d.fx, ...p.fx },
    anim: { ...d.anim, ...p.anim },
    grid: p.grid ? { ...d.grid, ...p.grid } : { ...d.grid, cells: presetGrid(d.grid.size, head.cubes, (p.body?.fill?.kind === 'solid' && p.body.fill.a) || BRAND.ink) },
    art: p.art ? { ...ART_NONE, ...p.art, fx: (p.art.fx ?? ART_NONE.fx).slice() } : undefined,
    look: null, // themes are free remixes
  }
}

// Starting points (themes). Names are generic on purpose: the Lab is about the K, not other communities.
export const PRESETS: KDesign[] = [
  defaultDesign(),
  makeDesign({
    name: 'Night K1N0',
    bg: { fill: solid(BRAND.ink) },
    body: { fill: solid(BRAND.yellow) },
    head: { cubes: [BRAND.yellow, BRAND.yellow, BRAND.yellow, BRAND.purple, BRAND.yellow, BRAND.pink, BRAND.pink] },
  }),
  makeDesign({
    name: 'Neon K1N0',
    bg: { fill: solid('#07060b') },
    body: { line: true, fill: solid('#ff4fd8') },
    head: { line: true, cubes: ['#3ff2ff', '#3ff2ff', '#3ff2ff', '#ff4fd8', '#3ff2ff', BRAND.yellow, BRAND.yellow] },
    art: { fx: [2, 2, 2, 2, 2, 2, 2, 2] }, // the neon tubes pulse
  }),
  makeDesign({
    name: 'Minimal',
    bg: { fill: solid(BRAND.cream) },
    body: { fill: solid(BRAND.ink) },
    head: { cubes: [BRAND.ink, BRAND.ink, BRAND.ink, BRAND.yellow, BRAND.ink, BRAND.ink, BRAND.ink] },
  }),
  makeDesign({
    name: 'Cyber',
    bg: { fill: { kind: 'gradient', a: '#1b1430', b: '#07060b', angle: 90 } },
    body: { fill: { kind: 'gradient', a: '#3ff2ff', b: '#2f6bff', angle: 120 } },
    head: { cubes: ['#2f6bff', '#2f6bff', '#2f6bff', '#ff4fd8', '#2f6bff', '#3ff2ff', '#3ff2ff'] },
    art: { bg: 12, fx: [0, 0, 0, 8, 0, 8, 8, 8], finish: 1 }, // a scan beam, glitching blocks, neon edges
  }),
  makeDesign({
    name: 'Coffee',
    bg: { fill: solid('#d9b38c') },
    body: { fill: solid('#3a2116') },
    head: { cubes: ['#3a2116', '#3a2116', '#3a2116', '#fff6dc', '#3a2116', '#6b3e26', '#6b3e26'] },
    art: { finish: 4, motion: 3 }, // grain on the clay, breathing like steam
  }),
  // The clay K with pixel rain falling around it (the pixel form strays too far from the figure)
  makeDesign({
    name: 'Pixel Rain',
    bg: { fill: solid(BRAND.purple) },
    head: { cubes: [BRAND.ink, BRAND.ink, BRAND.ink, BRAND.yellow, BRAND.ink, '#3ff2ff', '#3ff2ff'] },
    art: { bg: 5, motion: 1 },
  }),
  makeDesign({
    name: '1-Bit',
    bg: { fill: { kind: 'pattern', pattern: 'checker', a: '#ffffff', b: '#e6e6e6', scale: 4 } },
    body: { fill: solid('#111111') },
    head: { cubes: ['#111111', '#111111', '#111111', '#ffffff', '#111111', '#111111', '#111111'] },
    art: { finish: 7 },
  }),
  makeDesign({
    name: 'Blueprint',
    bg: { fill: { kind: 'pattern', pattern: 'grid', a: '#2f6bff', b: '#5d8dff', scale: 5 } },
    body: { line: true, fill: solid('#ffffff') },
    head: { line: true, cubes: Array(7).fill('#ffffff') },
  }),
  makeDesign({
    name: 'Sunset',
    bg: { fill: { kind: 'gradient', a: '#ff7a1a', b: '#ff4fd8', angle: 90 } },
    body: { fill: solid('#1b1430') },
    head: { useFill: true, fill: { kind: 'gradient', a: BRAND.yellow, b: '#ff3b30', angle: 90 } },
    art: { fx: [4, 4, 4, 4, 4, 4, 4, 0], finish: 3, bg: 9 },
    anim: { loops: ['spin'] },
  }),
]

// Structural copy: every nested object/array the tools write to is fresh, strings are shared.
// Much cheaper than a JSON round trip on every slider tick (a 64x64 grid is 4096 cells).
const copyFill = (f: Fill): Fill => ({ ...f })
export const cloneDesign = (d: KDesign): KDesign => ({
  ...d,
  bg: { ...d.bg, fill: copyFill(d.bg.fill) },
  body: { ...d.body, fill: copyFill(d.body.fill) },
  head: { ...d.head, fill: copyFill(d.head.fill), cubes: d.head.cubes.slice() },
  fx: { ...d.fx },
  grid: { ...d.grid, cells: d.grid.cells.slice() },
  anim: { ...d.anim, loops: d.anim.loops.slice() },
  cam: { ...(d.cam ?? CAM_DEFAULT) },
  img: d.img ? { ...d.img } : null,
  seven: d.seven ? { ...d.seven, pics: d.seven.pics.slice(), frames: d.seven.frames.map(f => ({ ...f })), words: d.seven.words.slice() } : null,
  art: d.art ? { ...d.art, fx: d.art.fx.slice() } : undefined,
  look: d.look ? { ...d.look, fx: [...d.look.fx] as Look['fx'] } : null,
})

// Random remix that keeps the K recognisable: the silhouette and the head pattern never change.
// Colours go anywhere on K1N0 (the X and every block, as the NFT's finishes do), but only four of them,
// as a K1N0: a background and three accents, with ink often holding the X and the back blocks.
// Effects come from the whole NFT set, as the mark in the 3D piece picks them.
export function remix(d: KDesign, rand: () => number = Math.random): KDesign {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]
  const ink = BRAND.ink
  const pal = K1N0_PALETTE.filter(c => c !== ink)
  // the background is never a dark colour that would swallow an ink block
  const bgc = pick(pal.filter(c => !DARK.includes(c)))
  const acc1 = pick(pal.filter(c => c !== bgc))
  const acc2 = pick(pal.filter(c => c !== bgc && c !== acc1))
  const acc3 = pick(pal.filter(c => c !== bgc && c !== acc1 && c !== acc2))
  // gradients and patterns only shade the background colour, so they never compete with the figure
  const bgFill: Fill = rand() < 0.5 ? solid(bgc) : rand() < 0.5
    ? { kind: 'gradient', a: bgc, b: shade(bgc, 0.22), angle: pick([0, 45, 90, 135]) }
    : { kind: 'pattern', pattern: pick(['stripes', 'dots', 'scan', 'grid'] as const), a: bgc, b: shade(bgc, 0.12), scale: pick([4, 6, 8]) }
  // half the time the classic K1N0 (ink X and back blocks), else the colours move around the figure
  const classic = rand() < 0.5
  const body = classic ? ink : pick([ink, acc1, acc2, acc3])
  const others = classic ? [ink] : [ink, ink, acc1, acc2, acc3]
  const cubes = [0, 1, 2, 3, 4, 5, 6].map(i => (i === 3 ? acc2 : i >= 5 ? acc1 : pick(others)))
  if (!classic && rand() < 0.5) [cubes[5], cubes[6]] = [acc1, acc3] // two different front blocks
  const out = cloneDesign(d)
  out.look = null // a free remix: any colour anywhere, the NFT's effects
  out.name = 'Remix ' + Math.floor(rand() * 9000 + 1000)
  out.bg = { ...out.bg, visible: true, fill: bgFill }
  out.body = { ...out.body, visible: true, line: false, fill: solid(body) }
  out.head = { ...out.head, visible: true, line: false, useFill: false, cubes }
  out.fx = {
    ...out.fx,
    glow: 0, glitch: 0, // the NFT's effects below take their place
    pixel: 0, // pixelation is a choice in the editor, never a random one
    grain: 0, scan: 0,
    depth: rand() < 0.3 ? 0.5 : 0,
    seed: Math.floor(rand() * 1e6),
  }
  // one rule with THE K.LAB mark in the NFT and the token page: every effect a holder can choose (Blink
  // too), a quarter of the blocks plain
  const blockFx = () => (rand() < 0.25 ? 0 : 1 + Math.floor(rand() * 8))
  out.art = {
    bg: Math.floor(rand() * 13),
    fx: Array.from({ length: 8 }, blockFx),
    motion: rand() < 0.45 ? 0 : 1 + Math.floor(rand() * 3),
    finish: rand() < 0.25 ? 0 : 1 + Math.floor(rand() * 15),
  }
  out.anim = { ...out.anim, period: pick(SPEED_PERIODS) }
  return out
}
