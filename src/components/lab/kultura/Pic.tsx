'use client'
// A small picture drawn on the spot (a K1N0, a skin), when it is about to be seen.
import { useEffect, useRef } from 'react'
import type { Put } from '@/lib/kultura/pictures'

export default function Pic({ id, draw, size = 200 }: { /** what it shows: drawn again when it changes */ id: string; draw(): Promise<Put>; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef(draw)
  now.current = draw
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let on = true
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      now.current().then(put => { const g = on ? el.getContext('2d') : null; if (g) { put(g, el.width); el.dataset.in = '' } }).catch(() => undefined)
    }, { rootMargin: '300px' })
    io.observe(el)
    return () => { on = false; io.disconnect() }
  }, [id])
  return <canvas ref={ref} className="ku-pic" width={size} height={size} aria-hidden="true" />
}
