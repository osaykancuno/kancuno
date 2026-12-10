'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import LabMark from './LabMark'
import { Zt } from './Zt'

export const LAB_TOOLS = [
  { href: '/editor', code: 'T.01', name: 'K Editor' },
  { href: '/pixel', code: 'T.02', name: 'Pixel Forge' },
  { href: '/animate', code: 'T.03', name: 'Animation Bench' },
  { href: '/svg', code: 'T.04', name: 'SVG Suite' },
  { href: '/touch', code: 'T.05', name: 'Touch Field' },
  { href: '/wrap', code: 'T.06', name: 'Image Wrap' },
  { href: '/echo', code: 'T.07', name: 'Echo' },
  { href: '/aura', code: 'T.08', name: 'Aura' },
  { href: '/canvas', code: 'T.09', name: 'K Canvas' },
] as const

export default function LabHeader() {
  // the same on k1n0.art (/editor) and on the app's own route (/klab/editor)
  const path = (usePathname() || '').replace(/^\/klab(?=\/|$)/, '') || '/'
  return (
    <header className="lab-head">
      <Link href="/" className="lab-brand" aria-label="THE K.LAB home">
        <span className="lab-brand__mark"><LabMark size={34} /></span>
        <span className="lab-brand__name">THE K.LAB</span>
      </Link>
      <nav className="lab-nav" aria-label="K.LAB tools">
        {LAB_TOOLS.map(t => (
          <Link key={t.href} href={t.href} className="lab-nav__link" aria-current={path === t.href ? 'page' : undefined}>
            {t.name}
          </Link>
        ))}
        <Link href="/mine" className="lab-nav__link lab-nav__mine" aria-current={path === '/mine' ? 'page' : undefined}>
          <span><Zt>My K1N0</Zt></span>
        </Link>
      </nav>
      <Link href="https://www.kancuno.com" className="lab-nav__home">kancuno.com <span aria-hidden="true">↗</span></Link>
    </header>
  )
}
