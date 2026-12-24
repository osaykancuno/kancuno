import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { labMeta } from '@/lib/lab/meta'
import { KPAINT, ONCHAIN } from '@/lib/lab/chain'
import { Gate } from '@/components/lab/Door'
import ArtistView from '@/components/lab/ArtistView'
import '../mint.css'
import '../token.css'
import '../holders.css'

// closed, the page is a 404: its title and picture must not tell what is coming
export const metadata: Metadata = !ONCHAIN.open || !KPAINT.live ? {} : { robots: { index: false }, ...labMeta('Artist', 'An artist of THE K.LAB: the skins they made for K1N0, each worn in the K1N0’s own colours, and the K1N0 they hold.', '/artist', 'artist') }

export default function ArtistPage() {
  if (!ONCHAIN.open || !KPAINT.live) notFound() // skins arrive with K PAINT
  return <Suspense fallback={<div className="lab-tool"><p className="lab-note">Loading…</p></div>}><Gate need="holder"><ArtistView /></Gate></Suspense>
}
