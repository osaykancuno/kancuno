'use client'
// The canvas of the room (lib/kultura/room.ts), loaded only here so that three.js stays out of the rest.
import { forwardRef, useEffect, useImperativeHandle, useRef, type KeyboardEvent } from 'react'
import type { Hung, Room, Shape, Space } from '@/lib/kultura/room'

export interface RoomHandle { shuffle(): void; zoom(by: number): void; home(): void; light(h: Hung): boolean }
interface Props {
  works: Hung[]
  /** how much room there is around them; read when the works change */
  space?: Space
  shape: Shape
  motion: boolean
  label: string
  onPoint?(index: number | null, x: number, y: number): void
  onOpen?(index: number): void
  /** the page goes on under the room: the wheel scrolls it */
  scrolls?: boolean
  /** this browser cannot draw it, or lost it */
  onFail(): void
}

const RoomCanvas = forwardRef<RoomHandle, Props>(function RoomCanvas({ works, space, shape, motion, scrolls, label, onPoint, onOpen, onFail }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const room = useRef<Room | null>(null)
  const now = useRef({ works, space, shape, motion, onPoint, onOpen, onFail })
  useEffect(() => { now.current = { works, space, shape, motion, onPoint, onOpen, onFail } })

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    let alive = true, ro: ResizeObserver | null = null
    const lost = (e: Event) => { e.preventDefault(); now.current.onFail() }
    el.addEventListener('webglcontextlost', lost)
    import('@/lib/kultura/room').then(({ createRoom }) => {
      if (!alive) return
      const r = createRoom(el, { onPoint: (i, x, y) => now.current.onPoint?.(i, x, y), onOpen: i => now.current.onOpen?.(i) }, {
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, phone: matchMedia('(max-width: 760px), (pointer: coarse)').matches, shape: now.current.shape, scrolls,
      })
      if (!r) return now.current.onFail()
      room.current = r
      r.setMotion(now.current.motion)
      if (now.current.works.length || now.current.space?.lights) r.setWorks(now.current.works, now.current.space)
      ro = new ResizeObserver(() => { if (el.clientWidth && el.clientHeight) r.resize(el.clientWidth, el.clientHeight) })
      ro.observe(el)
      el.dataset.ready = ''
    }, () => { if (alive) now.current.onFail() })
    return () => { alive = false; ro?.disconnect(); el.removeEventListener('webglcontextlost', lost); room.current?.dispose(); room.current = null }
  }, [scrolls])

  useEffect(() => { room.current?.setWorks(works, now.current.space) }, [works])
  useEffect(() => { room.current?.setShape(shape) }, [shape])
  useEffect(() => { room.current?.setMotion(motion) }, [motion])
  useImperativeHandle(ref, () => ({ shuffle: () => room.current?.shuffle(), zoom: d => room.current?.zoomBy(d), home: () => room.current?.home(), light: h => room.current?.light(h) ?? false }), [])

  const key = (e: KeyboardEvent) => {
    const turn = { ArrowLeft: [0.03, 0], ArrowRight: [-0.03, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] }[e.key]
    if (turn) room.current?.nudge(turn[0], turn[1])
    else if (e.key === '+' || e.key === '=') room.current?.zoomBy(0.12)
    else if (e.key === '-') room.current?.zoomBy(-0.12)
    else if (e.key === 'Home' || e.key === '0') room.current?.home()
    else return
    e.preventDefault()
  }
  return <canvas ref={canvas} className="ku-canvas" role="img" aria-label={label} tabIndex={0} onKeyDown={key} />
})
export default RoomCanvas
