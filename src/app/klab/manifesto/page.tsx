import type { Metadata } from 'next'
import Link from 'next/link'
import { Zt } from '@/components/lab/Zt'
import { MANIFESTO, MANIFESTO_DESCRIPTION, MANIFESTO_END } from '@/lib/lab/manifesto'
import '../landing.css'

export const metadata: Metadata = {
  title: 'The K1N0 manifesto',
  description: MANIFESTO_DESCRIPTION,
  alternates: { canonical: '/klab/manifesto' },
  openGraph: { type: 'article', url: '/klab/manifesto', title: 'The K1N0 manifesto · THE K.LAB', description: MANIFESTO_DESCRIPTION, images: [{ url: '/klab/og-lab.png', width: 1200, height: 630, alt: 'THE K.LAB' }] },
  twitter: { card: 'summary_large_image', site: '@OsayKancuno', title: 'The K1N0 manifesto · THE K.LAB', description: MANIFESTO_DESCRIPTION, images: [{ url: '/klab/og-lab.png', alt: 'THE K.LAB' }] },
}

export default function ManifestoPage() {
  return (
    <article className="kl km" aria-labelledby="km-title">
      <header className="km-head">
        <p className="lab-label">THE K.LAB · Manifesto</p>
        <h1 id="km-title" className="km-title"><Zt>The K1N0 manifesto</Zt></h1>
      </header>
      {MANIFESTO.map((s, i) => (
        <div key={i} className="km-stanza">
          {MANIFESTO[i - 1]?.head !== s.head && <h2 className="lab-label km-stanza__head">{s.head}</h2>}
          {s.mark && <p className="km-mark" aria-hidden="true">{s.mark}</p>}
          {s.lines.map((l, j) => <p key={j} className="km-line"><Zt>{l}</Zt></p>)}
        </div>
      ))}
      <div className="km-stanza km-end">
        {MANIFESTO_END.map((l, j) => <p key={j} className="km-line">{l}</p>)}
        <p className="kl-prompt lab-label" aria-hidden="true">&gt; Culture belongs to the people who create it_</p>
      </div>
      <div className="kl-cta km-cta">
        <Link href="/klab/editor" className="lab-btn lab-btn--primary">Enter the Lab <span aria-hidden="true">→</span></Link>
        <Link href="/klab" className="lab-btn lab-btn--ghost">THE K.LAB</Link>
      </div>
    </article>
  )
}
