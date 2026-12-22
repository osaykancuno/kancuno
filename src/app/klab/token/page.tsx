import type { Metadata } from 'next'
import { cardPath, labMeta, soonMeta } from '@/lib/lab/meta'
import { ONCHAIN } from '@/lib/lab/chain'
import ComingSoon from '@/components/lab/ComingSoon'
import { MAX_SUPPLY } from '@/lib/lab/onchain'
import { Suspense } from 'react'
import TokenView from '@/components/lab/TokenView'
import '../token.css'

const ABOUT = 'A K1N0 from THE K.LAB with its own colour combination, fully on-chain on Ethereum. See it in 3D, change its look if you hold it, remix it.'

// The link preview of /token?id=N is that K1N0's own card. No chain read here: the page never waits for
// it, and the card of a number not minted yet is THE K.LAB's.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }): Promise<Metadata> {
  if (!ONCHAIN.open) return soonMeta()
  const { id } = await searchParams
  if (typeof id !== 'string' || !/^\d{1,4}$/.test(id) || Number(id) > MAX_SUPPLY) return labMeta('K1N0', ABOUT, '/token', 'token')
  const n = Number(id)
  return labMeta(`K1N0 #${n}`, ABOUT, `/token?id=${n}`, { url: cardPath(n), width: 1200, height: 630, alt: `K1N0 #${n}, drawn by its contract` })
}

export default function TokenPage() {
  if (!ONCHAIN.open) return <ComingSoon />
  return (
    <Suspense fallback={<div className="lab-tool"><p className="lab-note">Loading…</p></div>}>
      <TokenView />
    </Suspense>
  )
}
