'use client'
// What is in KULTURA: the works, the K1N0 and the skins, who made what, and the K1N0 that come to light meanwhile.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { short } from '@/lib/lab/chain'
import { ask, says } from '@/lib/kultura/client'
import { kinOf, skinOf, type Kin, type KinRow, type Skin, type SkinRow, type Tie } from '@/lib/kultura/kin'
import type { WallWork } from '@/lib/kultura/types'

/** Someone who made something here. wallet: known for who made skins, or chose to show it */
export interface Maker { key: string; name: string; x: string; wallet: string; works: WallWork[]; skins: Skin[]; kin: Kin[] }
export interface Gallery {
  works: WallWork[] | null; kin: Kin[] | null; skins: Skin[] | null
  byId: Map<number, Kin>; makers: Map<string, Maker>
  makerOf(wallet: string): Maker | undefined
  holderOf(id: number): Maker | undefined
  errors: { works: string; kin: string; skins: string }
  /** a K1N0 of this visitor just changed: the page shows it before the server knows */
  change(id: number, what: Partial<Kin>): void
}
const ASK_EVERY = 12_000

export function useGallery(watching: boolean, onLight: (k: Kin) => void): Gallery {
  const [works, setWorks] = useState<WallWork[] | null>(null), [ties, setTies] = useState<Tie[]>([])
  const [kin, setKin] = useState<Kin[] | null>(null), [skins, setSkins] = useState<Skin[] | null>(null)
  const [errors, setErrors] = useState({ works: '', kin: '', skins: '' })
  const light = useRef(onLight), known = useRef(new Set<number>())
  light.current = onLight

  useEffect(() => {
    let on = true
    const failed = (what: keyof Gallery['errors']) => (e: unknown) => { if (on) setErrors(x => ({ ...x, [what]: says(e) })) }
    ask<{ works: WallWork[]; ties: Tie[] }>('GET', '/works').then(r => { if (on) { setWorks(r.works); setTies(r.ties) } }, e => { if (on) setWorks([]); failed('works')(e) })
    ask<{ kin: KinRow[] }>('GET', '/k1n0').then(r => { if (on) { const all = r.kin.map(kinOf).filter(k => k !== null); known.current = new Set(all.map(k => k.id)); setKin(all) } }, e => { if (on) setKin([]); failed('kin')(e) })
    ask<{ skins: SkinRow[] }>('GET', '/skins').then(r => { if (on) setSkins(r.skins.map(skinOf)) }, e => { if (on) setSkins([]); failed('skins')(e) })
    return () => { on = false }
  }, [])

  // while someone looks: the ones revealed since then
  const ready = kin !== null && !errors.kin
  useEffect(() => {
    if (!watching || !ready) return
    let on = true
    const look = async () => {
      if (document.hidden) return
      const r = await ask<{ n: number; kin: KinRow[] }>('GET', '/k1n0/new').catch(() => null)
      const fresh = on && r ? r.kin.map(kinOf).filter(k => k !== null).filter(k => !known.current.has(k.id)).reverse() : []
      if (!fresh.length) return
      fresh.forEach(k => known.current.add(k.id))
      setKin(all => [...fresh].reverse().concat(all ?? []))
      fresh.forEach(k => light.current(k))
      // more than one answer can tell: the whole list again, once in a while
      if (r && r.n > known.current.size && Date.now() - whole > 70_000) {
        whole = Date.now()
        const all = (await ask<{ kin: KinRow[] }>('GET', '/k1n0').catch(() => null))?.kin.map(kinOf).filter(k => k !== null)
        if (on && all) setKin(was => { const m = new Map([...all, ...(was ?? [])].map(k => [k.id, k])); known.current = new Set(m.keys()); return [...m.values()].sort((a, b) => b.born - a.born || b.id - a.id) })
      }
    }
    let whole = 0
    void look()
    const t = setInterval(() => void look(), ASK_EVERY)
    return () => { on = false; clearInterval(t) }
  }, [watching, ready])

  const byId = useMemo(() => new Map((kin ?? []).map(k => [k.id, k])), [kin])
  const makers = useMemo(() => {
    const all = new Map<string, Maker>(), one = (key: string, name: string, x: string) => { let m = all.get(key); if (!m) all.set(key, (m = { key, name, x, wallet: '', works: [], skins: [], kin: [] })); return m }
    for (const w of works ?? []) one(w.artist.key, w.artist.name, w.artist.x).works.push(w)
    const byWallet = new Map<string, Maker>()
    for (const t of ties) { const m = one(t.key, t.name, t.x); m.wallet = t.wallet; m.kin = t.kin.flatMap(id => byId.get(id) ?? []); byWallet.set(t.wallet, m) }
    for (const s of skins ?? []) { const m = byWallet.get(s.artist) ?? one(s.artist, short(s.artist), ''); m.wallet = s.artist; m.skins.push(s); byWallet.set(s.artist, m) }
    return all
  }, [works, ties, skins, byId])
  const wallets = useMemo(() => new Map([...makers.values()].filter(m => m.wallet).map(m => [m.wallet, m])), [makers])
  const holders = useMemo(() => new Map(ties.flatMap(t => t.kin.map(id => [id, t.key] as const))), [ties])
  const change = useCallback((id: number, what: Partial<Kin>) => setKin(all => all?.map(k => (k.id === id ? { ...k, ...what } : k)) ?? null), [])
  return useMemo(() => ({
    works, kin, skins, byId, makers, errors, change,
    makerOf: (w: string) => wallets.get(w), holderOf: (id: number) => makers.get(holders.get(id) ?? ''),
  }), [works, kin, skins, byId, makers, errors, change, wallets, holders])
}
