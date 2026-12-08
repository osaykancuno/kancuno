import type { Metadata } from 'next'
import AuraView from '@/components/lab/AuraView'
import '../wrap/wrap.css'
import './aura.css'

export const metadata: Metadata = {
  title: 'Aura',
  description: 'Keep your PFP: K1N0 stands next to it. Put your K1N0 on a corner of your picture with a ring and a soft halo, or export it as a transparent badge. Made in your browser.',
  alternates: { canonical: '/klab/aura' },
}

export default function AuraPage() {
  return <AuraView />
}
