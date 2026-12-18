'use client'
// A K1N0 exactly as its NFT shows it: the 3D piece the KLabViewer contract puts in the token
// (same page, generated from the same file), in a sandboxed frame. Drag to turn it.
// `paint`: its K PAINT (paintB64), drawn by the viewer of update 6, loaded only when there is one.
import { useEffect, useMemo, useState } from 'react'
import { viewerHtml } from '@/lib/lab/k1n0-viewer'

export default function K1N0Piece({ data, label, paint = '', className = 'k1-piece' }: { data: string; label: string; paint?: string; className?: string }) {
  const [viewer3, setViewer3] = useState<{ html: typeof import('@/lib/lab/k1n0-viewer3').viewerHtml } | null>(null)
  useEffect(() => {
    if (!paint || viewer3) return
    let alive = true
    import('@/lib/lab/k1n0-viewer3').then(m => { if (alive) setViewer3({ html: m.viewerHtml }) }, () => undefined)
    return () => { alive = false }
  }, [paint, viewer3])
  const html = useMemo(() => (paint && viewer3 ? viewer3.html(data + 'ffff', paint) /* ffff: on the site, no token number after the data */ : viewerHtml(data)), [data, paint, viewer3])
  return <iframe className={className} title={label} srcDoc={html} sandbox="allow-scripts" />
}
