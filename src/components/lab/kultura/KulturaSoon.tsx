'use client'
// Until KULTURA opens: its announcement, in the room itself. The blocks have colours and no works yet, and
// go from K1N0 to the globe to the wall. A visitor can already turn them.
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { SHAPES_SOON } from '@/lib/kultura/soon'
import type { Hung } from '@/lib/kultura/room'
import { K1N0 } from '@/lib/lab/onchain'
import { Zt } from '../Zt'
import RoomCanvas from './RoomCanvas'

const COLOURS = [0, 2, 15, 3, 4].map(i => K1N0[i])

export default function KulturaSoon() {
  const [step, setStep] = useState(0)
  const [motion, setMotion] = useState(false)
  const [flat, setFlat] = useState(false)
  useEffect(() => { setMotion(!matchMedia('(prefers-reduced-motion: reduce)').matches) }, [])
  useEffect(() => {
    if (!motion) return
    const t = setInterval(() => { if (!document.hidden) setStep(s => s + 1) }, 9000)
    return () => clearInterval(t)
  }, [motion])
  const works = useMemo<Hung[]>(() => Array.from({ length: 34 }, (_, i) => ({ id: String(i), w: [1, 4, 3, 1][i % 4], h: [1, 3, 4, 1][i % 4], colour: COLOURS[(i * 7) % 5], src: '' })), [])
  return (
    <section className="ku ku--soon" aria-labelledby="ku-title">
      {!flat && <div className="ku-room"><RoomCanvas works={works} shape={SHAPES_SOON[step % SHAPES_SOON.length]} motion={motion} scrolls label="An empty room of dark and coloured blocks, waiting for the first works" onFail={() => setFlat(true)} /></div>}
      <div className="ku-soon">
        <p><span className="lab-soon">Coming soon</span></p>
        <h1 id="ku-title" className="ku-title">KULTURA</h1>
        <p className="ku-soon__line"><Zt>A room for the art of the people who hold a K1N0.</Zt></p>
        <p className="lab-note">Artists leave their works in many places. KULTURA brings them together: up to three works for each artist, shown here and opened where the artist keeps them. Everyone can come in and look. The rights stay with who made them.</p>
        <div className="lab-row">
          <a className="lab-btn lab-btn--primary" href="https://x.com/OsayKancuno" target="_blank" rel="noopener noreferrer">Follow on X <span aria-hidden="true">↗</span><span className="lab-sr"> (opens in a new tab)</span></a>
          <Link className="lab-btn" href="/editor">Enter the Lab <span aria-hidden="true">→</span></Link>
          {!flat && <button type="button" className="ku-quiet" onClick={() => setMotion(m => !m)}>{motion ? 'Pause motion' : 'Play motion'}</button>}
        </div>
      </div>
    </section>
  )
}
