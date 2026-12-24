'use client'
// A dark room with K1N0 asleep in it, and words in front: the on-chain side of the Lab before the launch
// (ComingSoon.tsx) and its door after it (Door.tsx). The visitor's pointer is a weak light that finds a part of
// K1N0, never the whole; without a pointer the light wanders on its own (CSS), and stands still with reduced motion.
import { useEffect, useRef, type ReactNode } from 'react'
import { dataHex, INK } from '@/lib/lab/onchain'
import K1N0Piece from './K1N0Piece'
import { Zt } from './Zt'
import '@/app/klab/soon.css'

// the original K1N0 on an ink floor: only its three coloured blocks answer the light
const ASLEEP = dataHex([INK, 2, 15, 15], { fx: [0, 2, 2, 2], speed: 0, yaw: -18, pitch: 62, zoom: 104, motion: 3 }, 1, '')

export default function DarkRoom({ label, title, className = '', children }: { label: string; title: string; className?: string; children: ReactNode }) {
  const room = useRef<HTMLElement>(null)
  const dark = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = room.current, veil = dark.current
    if (!el || !veil) return
    const light = veil.firstElementChild as HTMLElement
    let raf = 0
    let at = { x: 0, y: 0 } // where the wandering light was when the pointer took it
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (el.dataset.held === undefined) {
          el.dataset.held = '' // the wandering stops where it is, and goes on from there afterwards
          const m = new DOMMatrix(getComputedStyle(light).transform)
          at = { x: m.m41, y: m.m42 }
        }
        const r = el.getBoundingClientRect()
        veil.style.translate = `${e.clientX - r.left - r.width / 2 - at.x}px ${e.clientY - r.top - r.height / 2 - at.y}px`
      })
    }
    const leave = () => { cancelAnimationFrame(raf); veil.style.translate = ''; delete el.dataset.held }
    el.addEventListener('pointermove', move, { passive: true })
    el.addEventListener('pointerleave', leave)
    el.addEventListener('pointercancel', leave) // a finger that starts scrolling the page
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); el.removeEventListener('pointercancel', leave) }
  }, [])

  return (
    <section ref={room} className={`soon ${className}`} aria-labelledby="soon-title">
      {/* scenery: it cannot be clicked, focused or read out */}
      <div className="soon__piece" aria-hidden="true" inert>
        <K1N0Piece data={ASLEEP} label="K1N0 asleep in the dark" />
      </div>
      <div ref={dark} className="soon__dark" aria-hidden="true"><i /></div>
      <div className="soon__words">
        <p className="lab-label"><Zt>{label}</Zt></p>
        <h1 id="soon-title" className="soon__title"><Zt>{title}</Zt></h1>
        {children}
      </div>
    </section>
  )
}
