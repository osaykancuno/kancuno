import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { LabProvider } from '@/lib/lab/store'
import { SessionProvider } from '@/lib/lab/session'
import LabHeader from '@/components/lab/LabHeader'
import FocusPill from '@/components/lab/FocusPill'
import InAppNote from '@/components/lab/InAppNote'
import SaveSheet from '@/components/lab/SaveSheet'
import { Zt } from '@/components/lab/Zt'
import { shareImage } from '@/lib/lab/meta'
import { COLLECTION_URL, ONCHAIN } from '@/lib/lab/chain'
import './lab.css'

const SHARE = shareImage('lab')
const TITLE = 'THE K.LAB · KANCUNO'
const DESCRIPTION =
  'K1N0 is an open character with no owner, public domain under CC0. One symbol, infinite variations: create, remix and animate your own K1N0 in the browser, no wallet needed.'

export const metadata: Metadata = {
  metadataBase: new URL('https://k1n0.art'),
  title: { default: TITLE, template: '%s · THE K.LAB' },
  description: DESCRIPTION,
  applicationName: 'THE K.LAB',
  manifest: '/klab/klab.webmanifest',
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: 'THE K.LAB', url: '/', title: TITLE, description: DESCRIPTION, images: [SHARE] },
  twitter: { card: 'summary_large_image', site: '@OsayKancuno', creator: '@OsayKancuno', title: TITLE, description: DESCRIPTION, images: [{ url: SHARE.url, alt: SHARE.alt }] },
}

// the browser's own bar takes the Lab's black (kancuno.com's is yellow)
export const viewport: Viewport = { themeColor: '#0f0d0a' }

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <LabProvider>
      <SessionProvider>
      <div className="lab">
        <a className="lab-skip" href="#lab-main">Skip to content</a>
        <LabHeader />
        <main id="lab-main" className="lab-main"><InAppNote />{children}</main>
        <footer className="lab-foot">
          <span className="lab-label"><Zt>THE K.LAB · started by K4NCUN0 · K1N0 is CC0</Zt></span>
          <span className="lab-label">{ONCHAIN.open ? 'Create off-chain. Reveal on-chain only if you want.' : 'Create in your browser, no wallet needed.'}</span>
          <span className="lab-foot__links">
            <Link className="lab-label" href="/manifesto">Manifesto</Link>
            {ONCHAIN.open && <a className="lab-label" href={COLLECTION_URL} target="_blank" rel="noopener noreferrer">OpenSea ↗<span className="lab-sr"> (the K1N0 collection, opens in a new tab)</span></a>}
            <Link className="lab-label" href="https://www.kancuno.com">kancuno.com</Link>
          </span>
        </footer>
        <FocusPill />
        <SaveSheet />
      </div>
      </SessionProvider>
    </LabProvider>
  )
}
