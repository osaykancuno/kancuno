'use client'
// T.03 K Motion: K1N0 moves by itself (Loop), under your finger (Touch), with your music (Sound) or breaks up (Glitch). Two tools until 2026-12-23,
// Animation Bench and Touch Field; only the side in use draws, so there is one WebGL context.
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { AnimationBench } from './AnimationBench'

const waiting = () => <><div className="lab-tool__stagewrap"><div className="lab-stage" /></div><div className="lab-controls" style={{ minHeight: '100svh' }} /></> // as tall as what comes: the footer does not jump
const TouchField = dynamic(() => import('./TouchField'), { loading: waiting })
const SoundSide = dynamic(() => import('./SoundSide'), { loading: waiting })
const MODES = {
  loop: { label: 'Loop', says: 'It moves by itself. Save a GIF or a video.' },
  touch: { label: 'Touch', says: 'Move over it: the blocks make way. Record a clip.' },
  sound: { label: 'Sound', says: 'It dances to your track: a block for each part of the sound. Save it with the music.' },
  glitch: { label: 'Glitch', says: 'It breaks up, then it is whole again. Pick a kind and save it.' },
}
type Mode = keyof typeof MODES

export default function KMotion() {
  const [mode, setMode] = useState<Mode>('loop')
  useEffect(() => { const m = new URLSearchParams(location.search).get('mode'); if (m === 'touch' || m === 'glitch' || m === 'sound') setMode(m) }, [])
  const choose = (m: Mode) => { setMode(m); history.replaceState(history.state, '', location.pathname + (m === 'loop' ? '' : '?mode=' + m)) }
  return (
    <div className="lab-tool lab-near km">
    <header className="lab-tool__head">
      <span className="lab-label">T.03</span>
      <h1 className="lab-tool__title">K Motion</h1>
      <div className="lab-seg km-modes" role="group" aria-label="How K1N0 moves">
        {(Object.keys(MODES) as Mode[]).map(m => <button key={m} type="button" aria-pressed={mode === m} onClick={() => choose(m)}>{MODES[m].label}</button>)}
      </div>
      <p className="lab-note">{MODES[mode].says}</p>
    </header>
    {mode === 'touch' ? <TouchField /> : mode === 'sound' ? <SoundSide /> : <AnimationBench glitches={mode === 'glitch'} />}
    </div>
  )
}
