'use client'
// K PAINT: the K1N0 to paint. The Lab's design, or one the visitor holds (logged in).
import { useEffect, useMemo, useState } from 'react'
import type { KDesign } from '@/lib/lab/design'
import { coloursFrom, coloursFromDesign, K1N0 } from '@/lib/lab/onchain'
import { INK } from '@/lib/lab/paint/onchain'
import { dataOf, ownedBy } from '@/lib/lab/chain'
import type { Mode, Source } from './shared'

export function useSources(d: KDesign, mode: Mode, account: string | null) {
  const designSource = useMemo<Source>(() => ({ label: 'Your design in the Lab', colours: coloursFromDesign(d).colours, id: null }), [d])
  const [held, setHeld] = useState<Source[] | null>(null)
  const [source, setSource] = useState<Source | null>(null)
  const src = source ?? designSource
  // K PAINT's four colours: ink, then the K1N0's centre, front left and front right blocks. Its background
  // stays as revealed (user, 2026-12-21): it is the backdrop, never paint.
  const palette = useMemo(() => [INK, ...src.colours.slice(1).map(c => K1N0[c])], [src])
  const backdrop = K1N0[src.colours[0]]

  // the K1N0 the visitor holds (logged in), to paint one of them
  useEffect(() => {
    setHeld(null)
    if (mode !== 'kpaint' || !account) return
    let alive = true
    ownedBy(account).then(async ids => {
      // read in parallel, a few at a time (a public RPC limits bursts); a large collection shows its first 120
      const list: Source[] = []
      const some = ids.slice(0, 120)
      for (let i = 0; i < some.length && alive; i += 12) {
        const part = await Promise.all(some.slice(i, i + 12).map(async id => ({ label: `K1N0 #${id}`, colours: coloursFrom('0x' + (await dataOf(id)).slice(2, 10)), id })))
        list.push(...part)
      }
      if (alive) setHeld(list)
    }, () => { if (alive) setHeld([]) })
    return () => { alive = false }
  }, [mode, account])
  // another account (or none): a K1N0 chosen from the previous one is no longer theirs to paint
  useEffect(() => { setSource(null) }, [account])

  return { designSource, held, src, setSource, palette, backdrop }
}
