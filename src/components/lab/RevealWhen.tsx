'use client'
// The pass is sold before the reveal opens (user, 2026-12-24). Whether it is open is asked to the contract, so the
// button lights up by itself in the minute the artist opens it, and goes off by itself if they pause it.
import { useEffect, useState } from 'react'
import { PASS, revealState, type RevealState } from '@/lib/lab/chain'
import { LAUNCH, when } from '@/lib/lab/launch'

/** 'none' before there is a pass, 'checking' until the contract has answered */
export function useReveal(): RevealState | 'checking' {
  const [state, setState] = useState<RevealState | 'checking'>(PASS.live ? 'checking' : 'none')
  useEffect(() => {
    if (!PASS.live) return
    let alive = true, t = 0
    const ask = async () => {
      const s = await revealState().catch(() => null) // no answer: what is known stays
      if (!alive) return
      if (s) setState(s)
      const close = !!LAUNCH.reveal && Date.now() > Date.parse(LAUNCH.reveal) - 60_000
      t = window.setTimeout(ask, !s || (close && s !== 'open') ? 15_000 : 120_000)
    }
    void ask()
    return () => { alive = false; clearTimeout(t) }
  }, [])
  return state
}

/** When the reveal opens, while it is not open */
export default function RevealWhen({ state }: { state: RevealState | 'checking' }) {
  if (state === 'paused') return <p role="status">The reveal is paused for a moment. Your passes are safe in your wallet, and keep working.</p>
  if (state !== 'soon') return null
  if (!LAUNCH.reveal) return <p>The reveal opens later, for everyone at the same moment. The date will be announced on X.</p>
  if (Date.now() > Date.parse(LAUNCH.reveal)) return <p role="status">The reveal is about to open. Stay here: the button lights up by itself.</p>
  const at = new Date(LAUNCH.reveal), here = at.getTimezoneOffset() ? ` (${at.toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} where you are)` : ''
  return <p>The reveal opens on {when(LAUNCH.reveal)}{here}, for everyone at the same moment.</p>
}
