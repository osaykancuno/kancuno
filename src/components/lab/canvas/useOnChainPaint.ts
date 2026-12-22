'use client'
// K PAINT on-chain: the size and gas of what is painted, and saving it on the chosen K1N0 (KLabPaint, a
// K1N0's holder only, for the gas only). Until K PAINT is live only the measuring is used.
import { useCallback, useEffect, useRef, useState } from 'react'
import { bake, fitsOnChain, PAINT_DENSITY, type Baked } from '@/lib/lab/paint/onchain'
import type { PaintDoc } from '@/lib/lab/paint/engine'
import { paintImage } from '@/lib/lab/paint/image'
import { ensureChain, explain, isPainted, KPAINT, rpc, sendClear, sendPaint, waitTx, type WalletInfo } from '@/lib/lab/chain'
import type { Mode, Source } from './shared'

/** stale: a stroke is being drawn, its size is measured when it ends (Save waits for it) */
export interface PaintStats { bytes: number; image: number; painted: number; stale?: boolean }

export function useOnChainPaint({ doc, mode, src, palette, account, wallet, setStatus }: {
  doc: PaintDoc | null; mode: Mode; src: Source; palette: string[]; account: string | null; wallet: WalletInfo | null; setStatus: (s: string) => void
}) {
  const [stats, setStats] = useState<PaintStats | null>(null)
  const measuring = useRef(false)
  const measureSeq = useRef(0) // the image is compressed after the bake: only the latest one is shown
  /** a bake's on-chain size: the paint and the image saved with it */
  const measure = useCallback((b: Baked) => {
    measuring.current = false
    const n = ++measureSeq.current
    if (!b.painted) return setStats({ bytes: 0, image: 0, painted: 0 })
    paintImage(b.runs).then(img => { if (measureSeq.current === n) setStats({ bytes: b.bytes, image: img.length, painted: b.painted }) }, () => undefined)
  }, [])
  /** a stroke has started: the size on screen is of the paint before it */
  const measureLater = useCallback(() => {
    if (measuring.current) return
    measuring.current = true
    measureSeq.current++
    setStats(s => (s ? { ...s, stale: true } : s))
  }, [])
  // the chosen K1N0 has K PAINT on-chain: null while it is read, 'unknown' if it could not be read
  const [chainPainted, setChainPainted] = useState<boolean | 'unknown' | null>(null)
  const [saving, setSaving] = useState('')
  const [savedHash, setSavedHash] = useState('')
  const [chainError, setChainError] = useState('')
  const [confirmClay, setConfirmClay] = useState(false)
  const [gasPrice, setGasPrice] = useState<bigint | null>(null)
  // the gas price, once, for the cost estimate
  useEffect(() => {
    if (mode !== 'kpaint' || gasPrice !== null) return
    rpc<string>('eth_gasPrice', []).then(h => setGasPrice(BigInt(h)), () => undefined)
  }, [mode, gasPrice])

  // ── Saving on-chain (K PAINT): the holder of the chosen K1N0, for the gas only ──
  useEffect(() => {
    setChainPainted(null)
    setConfirmClay(false)
    setSavedHash('')
    setChainError('')
    if (mode !== 'kpaint' || !KPAINT.live || src.id === null) return
    let alive = true
    isPainted(src.id).then(p => { if (alive) setChainPainted(p) }, () => { if (alive) setChainPainted('unknown') })
    return () => { alive = false }
  }, [mode, src.id])
  const plain = (m: string) => Object.assign(new Error(m), { explained: true })
  const chosen = useRef<number | null>(null) // the K1N0 chosen now, for answers that come back later
  chosen.current = mode === 'kpaint' ? src.id : null
  const onChain = async (what: 'paint' | 'clay') => {
    if (!doc || src.id === null || saving) return
    const id = src.id
    const here = () => chosen.current === id // still this K1N0 on screen
    setChainError('')
    setSavedHash('')
    setConfirmClay(false)
    try {
      if (!account || !wallet) throw plain('Log in (top bar) with the wallet that holds this K1N0.')
      let runs: Uint8Array = new Uint8Array(0), image: Uint8Array = new Uint8Array(0)
      if (what === 'paint') {
        const b = bake(doc.comp, palette, PAINT_DENSITY, null, true, false, false)
        if (!b.painted) throw plain('Nothing painted yet: paint a stroke first.')
        runs = b.runs
        image = await paintImage(runs)
        if (!fitsOnChain(runs.length, image.length)) throw plain('Too detailed to save on-chain. Simplify it a little: fewer tiny marks, more flat areas.')
      }
      setSaving('Checking…')
      await ensureChain(wallet.provider)
      setSaving('Confirm in your wallet…')
      const h = what === 'paint' ? await sendPaint(wallet.provider, account, id, runs, image) : await sendClear(wallet.provider, account, id)
      if (here()) setSavedHash(h)
      setSaving(`Saving on K1N0 #${id}…`)
      await waitTx(h)
      if (here()) setChainPainted(what === 'paint')
      setStatus(what === 'paint' ? `Saved on K1N0 #${id}. Marketplaces show it at their next refresh.` : `K1N0 #${id} is back to its clay.`)
    } catch (e) {
      const m = explain(e)
      if (here()) {
        setChainError(m)
        isPainted(id).then(p => { if (here()) setChainPainted(p) }, () => undefined) // it may have landed anyway
      } else setStatus(`K1N0 #${id}: ${m}`)
    } finally {
      setSaving('')
    }
  }

  return { stats, setStats, measure, measureLater, chainPainted, setChainPainted, saving, savedHash, chainError, confirmClay, setConfirmClay, gasPrice, onChain }
}
export type OnChainPaint = ReturnType<typeof useOnChainPaint>
