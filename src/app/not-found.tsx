import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Nothing here · K4NCUN0', robots: { index: false } }

// Any address that leads nowhere, on both sites: one line and the way back.
export default function NotFound() {
  return (
    <main className="nf">
      <svg viewBox="0 0 100 100" width="96" height="96" aria-hidden="true">
        {[[37, 10], [51, 10], [30, 24], [44, 24], [58, 24], [37, 38], [51, 38]].map(([x, y], i) => <rect key={i} x={x} y={y} width="12" height="12" rx="2" />)}
        <path d="M34 58l32 30M66 58L34 88" />
      </svg>
      <p className="nf__code">404</p>
      <h1>No light on this page.</h1>
      <p>The address leads nowhere, or it moved.</p>
      <p className="nf__go"><Link href="https://k1n0.art">THE K.LAB</Link><Link href="https://www.kancuno.com">kancuno.com</Link></p>
    </main>
  )
}
