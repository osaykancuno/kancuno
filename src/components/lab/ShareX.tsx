'use client'
// "Share on X" for a K1N0: a post with its page, whose link preview is its own card (src/app/klab/card).
import { useEffect } from 'react'
import { cardPath } from '@/lib/lab/meta'

/** `warm`: draw the card now (right after a reveal), so X finds it ready when the link is posted */
export default function ShareX({ id, text, small, warm }: { id: number; text: string; small?: boolean; warm?: boolean }) {
  useEffect(() => { if (warm && id > 0) new Image().src = cardPath(id) }, [warm, id])
  return (
    <a className={`lab-btn share-x${small ? ' lab-btn--sm' : ''}`} target="_blank" rel="noopener noreferrer"
      href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(`https://k1n0.art/token?id=${id}`)}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
      Share on X<span className="lab-sr"> (opens in a new tab)</span>
    </a>
  )
}
