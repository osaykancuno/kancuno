'use client'
// What stands in for the on-chain side of the Lab while ONCHAIN.open is false (chain/config.ts):
// a dark room with K1N0 in it. The visitor's pointer is a weak light that finds a part of it, never
// the whole; without a pointer the light wanders on its own (CSS), and stands still with reduced motion.
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { dataHex, INK } from '@/lib/lab/onchain'
import K1N0Piece from './K1N0Piece'
import { Zt } from './Zt'
import '@/app/klab/soon.css'

// the original K1N0 on an ink floor: only its three coloured blocks answer the light
const ASLEEP = dataHex([INK, 2, 15, 15], { fx: [0, 2, 2, 2], speed: 0, yaw: -18, pitch: 62, zoom: 104, motion: 3 }, 1, '')

export default function ComingSoon() {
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
    <section ref={room} className="soon" aria-labelledby="soon-title">
      {/* scenery: it cannot be clicked, focused or read out */}
      <div className="soon__piece" aria-hidden="true" inert>
        <K1N0Piece data={ASLEEP} label="K1N0 asleep in the dark" />
      </div>
      <div ref={dark} className="soon__dark" aria-hidden="true"><i /></div>
      <div className="soon__words">
        <p className="lab-label"><Zt>K1N0 · On-chain</Zt></p>
        <h1 id="soon-title" className="soon__title">Coming soon</h1>
        <p className="soon__line"><Zt>Every K1N0 sleeps until someone switches on a light.</Zt></p>
        <p className="lab-note">The date will be announced on X. Until then the Lab is open: create, remix and export, no wallet needed.</p>
        <div className="lab-row">
          <Link className="lab-btn lab-btn--primary" href="/editor">Enter the Lab <span aria-hidden="true">→</span></Link>
          <a className="lab-btn" href="https://x.com/OsayKancuno" target="_blank" rel="noopener noreferrer">Follow on X ↗<span className="lab-sr"> (opens in a new tab)</span></a>
        </div>
      </div>
    </section>
  )
}

/** The same, in one line: next to a design in the tools, where the reveal will be */
export function SoonLine() {
  return (
    <Link href="/reveal" className="soon-line">
      <span className="soon-line__blocks" aria-hidden="true"><i /><i /><i /></span>
      <span className="soon-line__name"><Zt>K1N0 on-chain</Zt></span>
      <span className="lab-soon">Coming soon</span>
    </Link>
  )
}
