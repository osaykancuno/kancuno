// The questions about the pass, under its page: for who is at the door and for who is already in.
import { faq } from '@/lib/lab/faq'
import { Zt } from './Zt'

export default function PassFaq() {
  const all = faq()
  return (
    <section className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title" className="faq__title">Questions</h2>
      <div className="faq__list">
        {all.map(([q, a], i) => (
          <details key={q} className="faq__one" open={i === 0}>
            <summary><span><Zt>{q}</Zt></span></summary>
            <p><Zt>{a}</Zt></p>
          </details>
        ))}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: all.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }).replace(/</g, '\\u003c') }} />
    </section>
  )
}
