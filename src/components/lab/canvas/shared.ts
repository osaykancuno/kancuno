// K Canvas: the names, settings and small colour helpers its parts share.
import type { KDesign } from '@/lib/lab/design'
import type { Brush } from '@/lib/lab/paint/brushes'
import type { Colours } from '@/lib/lab/onchain'

export type Tool = 'brush' | 'eraser' | 'fill' | 'pick' | 'orbit'
export const TOOLS: { id: Tool; name: string; key: string; icon: string }[] = [
  { id: 'brush', name: 'Brush', key: 'B', icon: 'M4 20c3 0 5-2 5-4.5S7.5 12 6 13s-2 4-2 7zm4.5-6.5L19 3l2 2L10.5 15.5' },
  { id: 'eraser', name: 'Eraser', key: 'E', icon: 'M8 20h12M4.5 14.5l8-8 6 6-6.5 6.5H8.5zM9 10l6 6' },
  { id: 'fill', name: 'Fill', key: 'G', icon: 'M5 11l6-6 8 8-6 6zM19 15s2 2.3 2 3.5a2 2 0 01-4 0c0-1.2 2-3.5 2-3.5zM11 5L8 2' },
  { id: 'pick', name: 'Eyedropper', key: 'I', icon: 'M14 4l6 6-2 2-6-6zM13 7l-8 8v4h4l8-8' },
  { id: 'orbit', name: 'Turn K1N0', key: 'H', icon: 'M12 4a8 8 0 018 8M12 20a8 8 0 01-8-8M20 12l-2.5-2.5M20 12l2-3M4 12l2.5 2.5M4 12l-2 3M12 9a3 3 0 100 6 3 3 0 000-6z' },
]
export const PANELS = [
  { value: 'brush', label: 'Brush' },
  { value: 'colour', label: 'Colour' },
  { value: 'layers', label: 'Layers' },
  { value: 'k1n0', label: 'K1N0' },
] as const
export type Panel = (typeof PANELS)[number]['value']
export type BrushSettings = Pick<Brush, 'size' | 'opacity' | 'flow' | 'hardness'>
export const HEX = /^#[0-9a-f]{6}$/i
export type Mode = 'free' | 'kpaint'
export const SIDES = ['right', 'back', 'left'] as const
/** the brushes K PAINT offers: solid ones (the soft, grainy and sprayed ones have no on-chain form) */
export const KPAINT_BRUSHES = ['ink', 'marker', 'nib', 'pixel']
export const MODE_KEY = 'klab:canvas-mode'
export const BG_KEY = 'klab:canvas-bg' // the free canvas's background (user, 2026-12-21: any colour, it is the free tool)
/** The K1N0 whose colours K PAINT uses: the Lab's design, or one the visitor holds */
export interface Source { label: string; colours: Colours; id: number | null }
export const hexToRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
/** The palette colour nearest to `hex` (K PAINT takes only its four) */
export function nearest(hex: string, pal: string[]): string {
  const [r, g, b] = hexToRgb(hex)
  let best = pal[0], bd = Infinity
  for (const p of pal) { const [R, G, B] = hexToRgb(p); const d = 2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (b - B) ** 2; if (d < bd) { bd = d; best = p } }
  return best
}

export function blockColours(d: KDesign): string[] {
  return d.head.cubes.map(c => (d.head.useFill && d.head.fill.kind === 'solid' ? d.head.fill.a : c))
}
