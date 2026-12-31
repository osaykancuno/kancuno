import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import EchoView from '@/components/lab/EchoView'
import './ekho.css'

export const metadata: Metadata = labMeta('Ekho', `K1N0 echoes the collections you carry: pick up to three and each lights a block of its head. Read a wallet or add them by hand, no wallet needed.`, '/ekho', 'ekho')

export default function EkhoPage() {
  return <EchoView />
}
