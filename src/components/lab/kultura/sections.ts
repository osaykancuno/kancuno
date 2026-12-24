// The sections of KULTURA and what hangs in each.
import type { Kin, Skin } from '@/lib/kultura/kin'
import type { WallWork } from '@/lib/kultura/types'

export type Section = 'all' | 'k1n0' | 'skins' | 'works'
/** Something on the wall. key: a work's id, 'k12' for a K1N0, 's3' for a skin */
export type Piece = { key: string } & ({ kind: 'work'; work: WallWork } | { kind: 'k1n0'; kin: Kin } | { kind: 'skin'; skin: Skin; by: string })
export const isSection = (s: string | null): s is Section => s === 'all' || s === 'k1n0' || s === 'skins' || s === 'works'

export const nameOf = (p: Piece) => (p.kind === 'work' ? p.work.title : p.kind === 'skin' ? p.skin.name : `K1N0 #${p.kin.id}`)
/** In another order */
export function stirred<T>(all: T[]): T[] {
  const a = [...all]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] }
  return a
}
/** A little of each kind in turn, so that none hides the others, as long as there is more than one kind */
export function mixed(most: number, ...kinds: Piece[][]): Piece[] {
  const few = kinds.map(k => k.length).sort((a, b) => a - b).slice(0, -1).reduce((a, b) => a + b, 0)
  const want = Math.min(most, Math.max(120, few * 3)), left = kinds.map(k => [...k].reverse()), out: Piece[] = []
  while (out.length < want && left.some(k => k.length)) for (const k of left) { const p = k.pop(); if (p) out.push(p) }
  return out.slice(0, want)
}
