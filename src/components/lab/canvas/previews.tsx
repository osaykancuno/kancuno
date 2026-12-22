'use client'
// K Canvas: the small pictures in its panels.
import { useEffect, useRef } from 'react'
import { drawDab, stampOf, type Brush } from '@/lib/lab/paint/brushes'
import type { PaintDoc } from '@/lib/lab/paint/engine'

// A small picture of each layer (the flat skin), redrawn when it changes
export function LayerThumb({ doc, index, rev }: { doc: PaintDoc; index: number; rev: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const l = doc.layers[index]
    if (!c || !l) return
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.globalAlpha = 0.25
    g.drawImage(doc.mask, 0, 0, c.width, c.height)
    g.globalAlpha = 1
    g.drawImage(l.canvas, 0, 0, c.width, c.height)
  }, [doc, index, rev])
  return <canvas ref={ref} className="kc-layer__thumb" width={44} height={Math.max(8, Math.round((44 * doc.h) / doc.w))} aria-hidden="true" />
}

// A stroke of each brush, as its preview
export function BrushSample({ b }: { b: Brush }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    const stamp = stampOf(b, '#fff6dc')
    const size = Math.min(16, Math.max(3, b.size * 0.4))
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      const p = Math.sin(t * Math.PI)
      drawDab(g, b, stamp, { x: 8 + t * 84, y: 14 + Math.sin(t * Math.PI * 2) * 6, size: size * (b.minSize + (1 - b.minSize) * p), alpha: Math.min(1, b.flow * 2.5) * (b.minFlow + (1 - b.minFlow) * p), rot: b.shape === 'grain' || b.shape === 'spray' ? i : 0 })
    }
    g.globalAlpha = 1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, b.size, b.flow, b.hardness])
  return <canvas ref={ref} className="kc-brush__sample" width={100} height={28} aria-hidden="true" />
}
