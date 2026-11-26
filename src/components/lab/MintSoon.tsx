'use client'
// Whether the K1N0 mint is open, read live from the contract (mintOpen) once per visit and shared
// by every mint button. Until Ethereum answers "open", the mint reads "Coming soon": the owner
// can pause it at any time (Owner page → Close it again) and the site follows with no deploy.
import { useEffect, useState } from 'react'
import { KLAB, readMintState } from '@/lib/lab/chain'

let cached: Promise<boolean> | null = null
const mintOpen = () => (cached ??= readMintState().then(s => s.open, () => { cached = null; return false }))

/** true only once the contract says the mint is open; false while closed, unknown or unreachable */
export function useMintOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!KLAB.live) return
    let alive = true
    mintOpen().then(o => { if (alive) setOpen(o) })
    return () => { alive = false }
  }, [])
  return open
}

export function MintSoon() {
  return useMintOpen() ? null : <span className="lab-soon">Coming soon</span>
}
