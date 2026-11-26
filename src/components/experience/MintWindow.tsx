'use client'

import { useSyncExternalStore } from 'react'
import type { Experiment } from './content'

type Mint = NonNullable<Experiment['mint']>
type Phase = 'soon' | 'open' | 'closed'

const phaseOf = (m: Mint, now: number): Phase =>
  now < Date.parse(m.opens) ? 'soon' : now < Date.parse(m.closes) ? 'open' : 'closed'

// Re-check once a minute, so the line flips at opening and closing time without a reload
const subscribe = (cb: () => void) => {
  const id = window.setInterval(cb, 60_000)
  return () => window.clearInterval(id)
}

/**
 * The mint window of an experiment, worded for the visitor's moment:
 * before it opens, while it is open, after it closes. The page is prerendered,
 * so the server renders an empty line and the browser fills it in (no hydration mismatch).
 */
export default function MintWindow({ mint, className }: { mint: Mint; className?: string }) {
  const phase = useSyncExternalStore(subscribe, () => phaseOf(mint, Date.now()), () => null)
  const text = phase === null ? ' ' : mint.label[phase]
  return <span className={className} data-phase={phase ?? undefined}>{text}</span>
}
