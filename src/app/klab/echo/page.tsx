import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { Suspense } from 'react'
import { ONCHAIN } from '@/lib/lab/chain'
import EchoView from '@/components/lab/EchoView'
import './echo.css'

export const metadata: Metadata = labMeta('Echo', `K1N0 echoes the collections you carry: pick up to three and each lights a block of its head. Read a wallet or add them by hand, no wallet needed.${ONCHAIN.open ? ' Save the echo on your K1N0 for the gas only.' : ''}`, '/echo', 'echo')

export default function EchoPage() {
  return (
    <Suspense fallback={<div className="lab-tool"><p className="lab-note">Loading…</p></div>}>
      <EchoView />
    </Suspense>
  )
}
