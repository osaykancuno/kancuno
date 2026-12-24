'use client'
// A K1N0 exactly as its NFT shows it: the 3D piece the KLabViewer contract puts in the token
// (same page, generated from the same file), in a sandboxed frame. Drag to turn it.
// `paint`: its K PAINT (paintB64), drawn by the viewer of update 6. Until update 6 is live, a K1N0
// without paint is drawn by the viewer of update 5, as its NFT is; from then on, update 6 draws them all.
import { useEffect, useMemo, useState } from 'react'
import { KPAINT } from '@/lib/lab/chain'
import { viewerHtml } from '@/lib/lab/k1n0-viewer'

export default function K1N0Piece({ data, label, paint = '', className = 'k1-piece' }: { data: string; label: string; paint?: string; className?: string }) {
  const [viewer3, setViewer3] = useState<{ html: typeof import('@/lib/lab/k1n0-viewer3').viewerHtml } | null>(null)
  const [failed, setFailed] = useState(false)
  const six = !!paint || KPAINT.live
  useEffect(() => {
    if (!six || viewer3) return
    let alive = true
    import('@/lib/lab/k1n0-viewer3').then(m => { if (alive) setViewer3({ html: m.viewerHtml }) }, () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [six, viewer3])
  const html = useMemo(() => (six && viewer3 ? viewer3.html(data + 'ffff', paint) /* ffff: on the site, no token number after the data */ : viewerHtml(data)), [data, paint, six, viewer3])
  if (paint && !viewer3 && !failed) return <div className={className} role="img" aria-label={label} /> // never a moment without its paint
  return <iframe className={className} title={label} srcDoc={html} sandbox="allow-scripts" />
}
