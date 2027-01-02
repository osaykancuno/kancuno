'use client'
import { useEffect, useRef } from 'react'
import { composeImage, loadImage, type KImage } from '@/lib/lab/image'
import { BAR_POLYS, BASE_CUBES, BODY_BOX3D, FIG_BOX3D, HEAD_BOX3D, HEAD_POLYS, type Box, type Pt } from '@/lib/lab/layout3d'

export const regionOf = (o: KImage): Box => (o.target === 'head' ? HEAD_BOX3D : o.target === 'body' ? BODY_BOX3D : FIG_BOX3D)

// The print region seen from above, with the K's blocks outlined: drag to move, wheel to zoom
export default function Framing({ img, colours, onPan, onZoom }: { img: KImage; colours: string[]; onPan: (x: number, y: number) => void; onZoom: (z: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null)
  const latest = useRef(img)
  latest.current = img
  const box = img.mode === 'print' ? regionOf(img) : { x: 0, y: 0, w: 1, h: 1 }
  const W = 360
  const H = Math.round((W * box.h) / box.w)

  useEffect(() => {
    let alive = true
    const c = ref.current
    if (!c) return
    loadImage(img.src).then(pic => {
      if (!alive) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      c.width = W * dpr
      c.height = H * dpr
      const g = c.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.drawImage(composeImage(pic, img, W, H, '#17140f'), 0, 0, W, H)
      if (img.mode !== 'print') return
      // a veil over what falls outside the K, the blocks that wear the picture outlined
      const map = (p: Pt): Pt => [((p[0] - box.x) / box.w) * W, ((p[1] - box.y) / box.h) * H]
      const polys = [...(img.target !== 'body' ? BASE_CUBES.map(i => HEAD_POLYS[i]) : []), ...(img.target !== 'head' ? BAR_POLYS : [])]
      const blocks = new Path2D()
      for (const poly of polys) {
        poly.map(map).forEach(([x, y], i) => (i ? blocks.lineTo(x, y) : blocks.moveTo(x, y)))
        blocks.closePath()
      }
      const veil = document.createElement('canvas')
      veil.width = c.width
      veil.height = c.height
      const v = veil.getContext('2d')!
      v.setTransform(dpr, 0, 0, dpr, 0, 0)
      v.fillStyle = 'rgba(15, 13, 10, 0.72)'
      v.fillRect(0, 0, W, H)
      v.globalCompositeOperation = 'destination-out' // the blocks (their union) stay clear
      v.fill(blocks)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.drawImage(veil, 0, 0)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.strokeStyle = '#fbc500'
      g.lineWidth = 1.5
      g.stroke(blocks)
      // its three colours, over the picture and never under it
      if (img.target !== 'body') [3, 5, 6].forEach(i => {
        g.beginPath()
        HEAD_POLYS[i].map(map).forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)))
        g.closePath()
        g.fillStyle = colours[i]
        g.fill()
      })
    }, () => undefined)
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, W, H, colours.join()])

  // wheel zoom needs a non-passive listener, or the page scrolls too
  const zoomRef = useRef(onZoom)
  zoomRef.current = onZoom
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomRef.current(Math.max(0.3, Math.min(5, Math.round(latest.current.zoom * Math.exp(-e.deltaY * 0.0012) * 100) / 100)))
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  }, [])

  return (
    <canvas
      ref={ref}
      className="iw-frame"
      style={{ aspectRatio: `${W} / ${H}` }}
      role="img"
      aria-label="Where the picture sits on K1N0, seen from above. Drag to move it, scroll to zoom."
      onPointerDown={e => {
        if (drag.current) return // one finger at a time
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: latest.current.x, oy: latest.current.y }
      }}
      onPointerMove={e => {
        const s = drag.current
        if (!s || s.id !== e.pointerId) return
        const r = e.currentTarget.getBoundingClientRect()
        const clamp = (v: number) => Math.max(-1.5, Math.min(1.5, Math.round(v * 100) / 100))
        onPan(clamp(s.ox + ((e.clientX - s.x) / r.width) * 2), clamp(s.oy + ((e.clientY - s.y) / r.height) * 2))
      }}
      onPointerUp={e => { if (drag.current?.id === e.pointerId) drag.current = null }}
      onPointerCancel={e => { if (drag.current?.id === e.pointerId) drag.current = null }}
    />
  )
}
