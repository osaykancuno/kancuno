'use client'
// What the logged-in wallet opens (chain/access.ts), asked at the login, when the page is looked at again and
// every two minutes: a K1N0 that is sold closes the door behind it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ONCHAIN, opensWith, type Opens } from './chain'

/** 'checking' until it is known, 'out' without a login, 'error' when Ethereum could not be read */
export type Access = Opens | 'checking' | 'out' | 'error'
const MORE: Record<Opens, number> = { none: 0, pass: 1, holder: 2 }
const LAG = 15_000 // how far behind a public node may be

export function useOpens(account: string | null) {
  // the last answer, and the wallet it is about: one for the wallet of a moment ago is never used
  const [last, setLast] = useState<{ who: string; opens: Opens | 'error' } | null>(null)
  const now = useRef(last), wallet = useRef(account)
  now.current = last; wallet.current = account
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (!ONCHAIN.open || !account) return
    let alive = true, at = 0
    const known = () => (now.current?.who === account && now.current.opens !== 'error' ? now.current.opens : null)
    const ask = async () => {
      at = Date.now()
      try {
        let opens = await opensWith(account)
        // less than before: a sale, or a node a few blocks behind. Nobody is sent out on one answer
        const k = known()
        if (alive && k && MORE[opens] < MORE[k]) { await new Promise(ok => setTimeout(ok, LAG)); if (alive) opens = await opensWith(account) }
        if (alive) setLast({ who: account, opens })
      } catch { if (alive && !known()) setLast({ who: account, opens: 'error' }) } // a door already open stays open
    }
    void ask()
    const again = () => { if (!document.hidden && Date.now() - at > 60_000) void ask() }
    const every = setInterval(again, 120_000)
    document.addEventListener('visibilitychange', again)
    return () => { alive = false; clearInterval(every); document.removeEventListener('visibilitychange', again) }
  }, [account, round])

  const recheck = useCallback(() => { setLast(null); setRound(n => n + 1) }, [])
  const revealed = useCallback((who: string) => { if (who === wallet.current) setLast({ who, opens: 'holder' }) }, [])
  const opens = last && last.who === account ? last.opens : null
  return useMemo(() => ({ opens, recheck, revealed }), [opens, recheck, revealed])
}
