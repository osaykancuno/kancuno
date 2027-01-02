// Image Wrap, Five and Words: five pictures, one for each black block of the head and one for the X, or seven words, one
// for each block. The three colours of K1N0 always stay (user, 2027-01-02): a picture never covers them. Like a picture (image.ts) they live in the design, in this browser. No three.js here.
import { BRAND } from './base'
import { isSmallSrc } from './image'

export type SevenFont = 'grotesk' | 'mono' | 'serif'
export const SEVEN_FONTS: readonly { value: SevenFont; label: string }[] = [
  { value: 'grotesk', label: 'Grotesk' }, { value: 'mono', label: 'Mono' }, { value: 'serif', label: 'Serif' },
]
export interface Frame { x: number; y: number; zoom: number } // -1..1 from the middle; 1 = it just covers the block
export const FRAME: Frame = { x: 0, y: 0, zoom: 1 }
export const isHome = (f: Frame) => f.x === 0 && f.y === 0 && f.zoom === 1
export interface KSeven {
  on: 'pics' | 'words' | null // null: kept aside while a single picture is used
  pics: (string | null)[] // in the order of PIC_PLACES
  frames: Frame[] // how each picture sits on its block
  words: string[] // in the order of the head: back two, middle three, front two
  font: SevenFont
  ink: string // '' = what reads best on each block, or one colour for all
}
export const WORD_MAX = 24
/** where the five pictures go: the squares of the head that are not its colours (BASE_CUBES), then the X */
export const PIC_PLACES = [0, 1, 2, 4, 'x'] as const
export const sevenDefault = (): KSeven => ({ on: null, pics: Array(5).fill(null), frames: Array.from({ length: 5 }, () => ({ ...FRAME })), words: Array(7).fill(''), font: 'grotesk', ink: '' })

/** one line of plain text, as it is written on a block */
export const cleanWord = (w: unknown) => (typeof w === 'string' ? [...w.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')].slice(0, WORD_MAX).join('') : '')

export function parseSeven(v: unknown): KSeven | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const at = (a: unknown, i: number) => (Array.isArray(a) ? (a as unknown[])[i] : undefined)
  const d = sevenDefault()
  const s: KSeven = {
    on: o.on === 'pics' || o.on === 'words' ? o.on : null,
    pics: d.pics.map((_, i) => { const p = at(o.pics, i); return isSmallSrc(p) ? p : null }),
    frames: d.frames.map((_, i) => { const f = at(o.frames, i) as Partial<Frame> | undefined, n = (v: unknown, or: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : or); return { x: n(f?.x, 0, -1.5, 1.5), y: n(f?.y, 0, -1.5, 1.5), zoom: n(f?.zoom, 1, 0.3, 5) } }),
    words: d.words.map((_, i) => cleanWord(at(o.words, i))),
    font: SEVEN_FONTS.find(f => f.value === o.font)?.value ?? d.font,
    ink: typeof o.ink === 'string' && /^#[0-9a-f]{6}$/i.test(o.ink) ? o.ink.toLowerCase() : '',
  }
  return s.pics.some(Boolean) || s.words.some(Boolean) || s.on ? s : null
}

// ── A word on a block ─────────────────────────────────────────────────────────
const family = (f: SevenFont) => {
  const v = (name: string, or: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or
  if (f === 'mono') return { css: `${v('--font-jbmono', 'monospace')}, monospace`, weight: 700 }
  if (f === 'serif') return { css: 'Georgia, "Noto Serif", "Times New Roman", serif', weight: 700 }
  return { css: `${v('--font-archivo', 'sans-serif')}, sans-serif`, weight: 900 }
}
/** the letters may still be on their way: a word is drawn once they are here */
export const fontsReady = (s: KSeven): Promise<unknown> => {
  const { css, weight } = family(s.font)
  return document.fonts?.load(`${weight} 80px ${css}`, s.words.join('') || 'K1N0').catch(() => undefined) ?? Promise.resolve()
}

const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
}
/** ink or cream, whichever stands out more on that colour */
export const readsOn = (block: string) => {
  const l = light(block), by = (c: string) => { const m = light(c); return (Math.max(l, m) + 0.05) / (Math.min(l, m) + 0.05) }
  return by(BRAND.cream) >= by(BRAND.ink) ? BRAND.cream : BRAND.ink
}

/** The top of a block with its word: as large as it fits, on up to three lines when there are spaces */
export function drawWord(s: KSeven, word: string, block: string, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')!
  g.fillStyle = block
  g.fillRect(0, 0, px, px)
  const text = word.trim().replace(/\s+/g, ' ')
  if (!text) return c
  const { css, weight } = family(s.font)
  const room = px * 0.8, LEAD = 0.98
  const fit = (lines: string[]) => {
    g.font = `${weight} 100px ${css}`
    const wide = Math.max(...lines.map(l => g.measureText(l).width), 1)
    return Math.min((room / wide) * 100, room / (lines.length * LEAD), px * 0.5)
  }
  // every way to break it at its spaces, in one, two or three lines: the largest letters win
  const words = text.split(' ')
  let best = { lines: [text], size: fit([text]) }
  const tryIt = (lines: string[]) => { const size = fit(lines); if (size > best.size) best = { lines, size } }
  for (let i = 1; i < words.length; i++) {
    tryIt([words.slice(0, i).join(' '), words.slice(i).join(' ')])
    for (let j = i + 1; j < words.length; j++) tryIt([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')])
  }
  g.font = `${weight} ${best.size}px ${css}`
  g.fillStyle = s.ink || readsOn(block)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  best.lines.forEach((l, i) => {
    // centred on what the letters really fill, so a short word without tails sits in the middle
    const m = g.measureText(best.lines.length > 1 ? 'H' : l)
    const up = m.actualBoundingBoxAscent, down = best.lines.length > 1 ? 0 : m.actualBoundingBoxDescent
    g.fillText(l, px / 2, px / 2 + (up - down) / 2 + (i - (best.lines.length - 1) / 2) * best.size * LEAD)
  })
  return c
}
