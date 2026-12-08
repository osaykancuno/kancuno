import type { Metadata } from 'next'
import { Suspense } from 'react'
import EchoView from '@/components/lab/EchoView'
import './echo.css'

export const metadata: Metadata = {
  title: 'Echo',
  description: 'K1N0 echoes the collections you carry: pick up to three and each lights a block of its head. Read a wallet or add them by hand, no wallet needed. Save the echo on your K1N0 for the gas only.',
  alternates: { canonical: '/klab/echo' },
}

export default function EchoPage() {
  return (
    <Suspense fallback={<div className="lab-tool"><p className="lab-note">Loading…</p></div>}>
      <EchoView />
    </Suspense>
  )
}
