// The permanent rarity of a K1N0, the same rules as KLabRenderer4 (renderer update 6,
// contracts/src/KLabRenderer4.sol: head(), numberKind()). Keep the two in step.
import type { Colours } from './onchain'

/** On once update 6 is the live renderer (the traits are on-chain and on OpenSea). Until then the Lab
 *  says nothing about rarity, so it never promises a trait the NFT does not show. */
export const RARITY_LIVE = process.env.NEXT_PUBLIC_KLAB_RARITY === '1'

export type HeadKind = 'Monochrome' | 'Twin fronts' | 'Echo centre' | 'Tri-colour'
export type NumberKind = 'Origin' | 'Signature' | 'First light' | 'Repdigit' | 'Round' | 'Palindrome'

/** How many K1N0 can ever have each head (all colour combinations allowed by the contract) */
export const HEAD_MAX: Record<HeadKind, number> = { Monochrome: 225, 'Twin fronts': 3150, 'Echo centre': 6300, 'Tri-colour': 40950 }
/** How many numbers of each kind exist among #1-#8362 (#0 is the only Origin) */
export const NUMBER_COUNT: Record<NumberKind, number> = { Origin: 1, Signature: 1, 'First light': 100, Repdigit: 16, Round: 8, Palindrome: 148 }

/** What the three coloured blocks of the head are */
export function headKind(c: Colours): HeadKind {
  const [, ce, l, r] = c
  if (ce === l && l === r) return 'Monochrome'
  if (l === r) return 'Twin fronts'
  if (ce === l || ce === r) return 'Echo centre'
  return 'Tri-colour'
}

/** The kind of number, or null for a number with no Number trait */
export function numberKind(id: number): NumberKind | null {
  if (id === 0) return 'Origin'
  if (id === 8362) return 'Signature'
  if (id <= 100) return 'First light'
  const s = String(id)
  if (/^(\d)\1+$/.test(s)) return 'Repdigit'
  if (id % 1000 === 0) return 'Round'
  if (s === [...s].reverse().join('')) return 'Palindrome'
  return null
}

/** One line for the Lab: "Twin fronts: one of at most 3,150" (null for the common Tri-colour) */
export function headLine(c: Colours): string | null {
  const k = headKind(c)
  return k === 'Tri-colour' ? null : `${k} head: one of at most ${HEAD_MAX[k].toLocaleString('en')} K1N0`
}

/** One line for a number: "Repdigit: one of 16 numbers" (null for an ordinary number) */
export function numberLine(id: number): string | null {
  const k = numberKind(id)
  if (!k) return null
  const n = NUMBER_COUNT[k]
  return n === 1 ? `${k}: the only one` : `${k}: one of ${n} numbers`
}
