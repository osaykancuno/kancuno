'use client'
// The K1N0 of who is logged in, among the ones on the wall.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from '@/lib/lab/session'
import { ask } from '@/lib/kultura/client'
import type { Kin } from '@/lib/kultura/kin'

export interface Mine { /** they hold a K1N0, or are an approved artist */ inside: boolean; kin: Kin[]; /** which ones is not known yet */ reading: boolean; /** the one that tries skins on */ one: Kin | null; choose(id: number): void }
export function useMine(byId: Map<number, Kin>): Mine {
  const { account, access } = useSession(), inside = access === 'holder'
  const [ids, setIds] = useState<{ who: string; ids: number[] }>({ who: '', ids: [] }), [chosen, choose] = useState(-1)
  const [tried, setTried] = useState({ who: '', times: 0 }), again = tried.who === account ? tried.times : 0
  useEffect(() => {
    if (!inside || !account) return
    let on = true, t: ReturnType<typeof setTimeout> | undefined
    ask<{ ids: number[] }>('GET', '/k1n0/of/' + account).then(r => { if (on) setIds({ who: account, ids: r.ids }) }, () => { if (on && again < 3) t = setTimeout(() => setTried({ who: account, times: again + 1 }), 5000) })
    return () => { on = false; clearTimeout(t) }
  }, [inside, account, again])
  const kin = useMemo(() => (inside && ids.who === account ? ids.ids.flatMap(id => byId.get(id) ?? []) : []), [inside, ids, account, byId])
  const pick = useCallback((id: number) => choose(id), [])
  const reading = inside && ids.who !== account && again < 3
  return useMemo(() => ({ inside, kin, reading, one: kin.find(k => k.id === chosen) ?? kin[0] ?? null, choose: pick }), [inside, kin, reading, chosen, pick])
}
