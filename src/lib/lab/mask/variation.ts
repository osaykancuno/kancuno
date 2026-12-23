// What can change on the mask: the colours of its three blocks and the graphic style, among those of the
// NFT's 16 with which every block stays clear on a face and the black ones stay black (chosen by looking at
// all of them worn, 2026-12-23). No effects and no motion: it is always the original K1N0.
import { FINISHES, INK, K1N0, NAMES } from '../onchain'

/** centre, front left, front right (numbers of the 16 colours) and the style */
export interface Variation { c: [number, number, number]; fin: number }
/** Clay, Neon, Deep, Pixel, Sketch, Stained glass, Engraving */
export const STYLES = [0, 1, 3, 7, 11, 13, 15] as const
export const ORIGINAL: Variation = { c: [2, 15, 15], fin: 0 }
export const colourOf = (i: number) => K1N0[i]

/** Four letters for a link: k1n0.art/mask?m=2ff0 */
export const codeOf = (v: Variation) => [...v.c, v.fin].map(n => n.toString(16)).join('')
export function fromCode(t: string | null): Variation | null {
  if (!t || !/^[0-9a-f]{4}$/.test(t)) return null
  const [a, b, c, fin] = [...t].map(x => parseInt(x, 16))
  return [a, b, c].includes(INK) ? null : { c: [a, b, c], fin: (STYLES as readonly number[]).includes(fin) ? fin : 0 }
}

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const COLOURS = K1N0.map((_, i) => i).filter(i => i !== INK) // a black block would disappear among the others
/** Another one, never with the style or the colours just worn */
export function randomVariation(now: Variation): Variation {
  const fin = pick(STYLES.filter(i => i !== now.fin))
  const centre = pick(COLOURS.filter(i => i !== now.c[0])), left = pick(COLOURS.filter(i => i !== centre && i !== now.c[1]))
  // two fronts alike, as on the original, half of the times
  return { c: [centre, left, Math.random() < 0.5 ? left : pick(COLOURS.filter(i => i !== centre))], fin }
}
export const words = (v: Variation) => `${FINISHES[v.fin]}: ${NAMES[v.c[0]]}, ${v.c[1] === v.c[2] ? NAMES[v.c[1]] : `${NAMES[v.c[1]]}, ${NAMES[v.c[2]]}`}`
