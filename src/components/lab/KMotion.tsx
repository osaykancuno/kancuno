'use client'
// T.03 K Motion: K1N0 moves by itself (Loop) or under your finger (Touch). Two tools until 2026-12-23,
// Animation Bench and Touch Field; only the side in use draws, so there is one WebGL context.
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { AnimationBench } from './AnimationBench'

const TouchField = dynamic(() => import('./TouchField'), { loading: () => <><div className="lab-tool__stagewrap"><div className="lab-stage" /></div><div className="lab-controls" style={{ minHeight: '100svh' }} /></> }) // as tall as what comes: the footer does not jump
type Mode = 'loop' | 'touch'

export default function KMotion() {
  const [mode, setMode] = useState<Mode>('loop')
  useEffect(() => { if (new URLSearchParams(location.search).get('mode') === 'touch') setMode('touch') }, [])
  const choose = (m: Mode) => { setMode(m); history.replaceState(history.state, '', location.pathname + (m === 'touch' ? '?mode=touch' : '')) }
  return (
    <div className="lab-tool">
    <header className="lab-tool__head">
      <span className="lab-label">T.03</span>
      <h1 className="lab-tool__title">K Motion</h1>
      <div className="lab-seg km-modes" role="group" aria-label="How K1N0 moves">
        <button type="button" aria-pressed={mode === 'loop'} onClick={() => choose('loop')}>Loop</button>
        <button type="button" aria-pressed={mode === 'touch'} onClick={() => choose('touch')}>Touch</button>
      </div>
      <p className="lab-note">{mode === 'loop' ? 'It moves by itself. Save a GIF or a video.' : 'Move over it: the blocks make way. Record a clip.'}</p>
    </header>
    {mode === 'loop' ? <AnimationBench /> : <TouchField />}
    </div>
  )
}
