import type { Metadata } from 'next'
import Link from 'next/link'
import { Zt } from '@/components/lab/Zt'
import ManifestoFx from '@/components/lab/ManifestoFx'
import { MANIFESTO, MANIFESTO_DESCRIPTION, MANIFESTO_END } from '@/lib/lab/manifesto'
import { shareImage } from '@/lib/lab/meta'
import './manifesto.css'

const SHARE = shareImage('manifesto')

export const metadata: Metadata = {
  title: 'The K1N0 manifesto',
  description: MANIFESTO_DESCRIPTION,
  alternates: { canonical: '/manifesto' },
  openGraph: { type: 'article', url: '/manifesto', title: 'The K1N0 manifesto · THE K.LAB', description: MANIFESTO_DESCRIPTION, images: [SHARE] },
  twitter: { card: 'summary_large_image', site: '@OsayKancuno', title: 'The K1N0 manifesto · THE K.LAB', description: MANIFESTO_DESCRIPTION, images: [{ url: SHARE.url, alt: SHARE.alt }] },
}

export default function ManifestoPage() {
  return (
    <article className="kl km" aria-labelledby="km-title">
      <ManifestoFx />
      <header className="km-head">
        <p className="lab-label">THE K.LAB · Manifesto</p>
        <h1 id="km-title" className="km-title"><Zt>The K1N0 manifesto</Zt></h1>
      </header>
      {MANIFESTO.map((s, i) => (
        <div key={i} className="km-stanza">
          {MANIFESTO[i - 1]?.head !== s.head && <h2 className="lab-label km-stanza__head">{s.head}</h2>}
          {s.mark && <p className="km-mark" aria-hidden="true">{s.mark}</p>}
          {s.lines.map((l, j) => <p key={j} className="km-line"><Zt>{l}</Zt></p>)}
          {s.head === 'What changes' && (
            <figure className="km-object">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/klab/process/blocks-a.webp" alt="The black K1N0 body with its three coloured blocks: two set in place, one lifted above its slot" width={1000} height={1000} loading="lazy" decoding="async" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/klab/process/blocks-b.webp" alt="The same black body with three blocks in other colours, set in place" width={1000} height={1000} loading="lazy" decoding="async" />
              <figcaption className="lab-label">The form stays. The blocks change.</figcaption>
            </figure>
          )}
        </div>
      ))}
      <div className="km-stanza km-end">
        {MANIFESTO_END.map((l, j) => <p key={j} className="km-line">{l}</p>)}
        <p className="kl-prompt lab-label" aria-hidden="true">&gt; Culture belongs to the people who create it_</p>
      </div>
      <div className="kl-cta km-cta">
        <Link href="/editor" className="lab-btn lab-btn--primary">Enter the Lab <span aria-hidden="true">→</span></Link>
        <Link href="/" className="lab-btn lab-btn--ghost">THE K.LAB</Link>
      </div>
    </article>
  )
}
