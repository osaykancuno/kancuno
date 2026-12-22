'use client'
// T.10 Focus: a dark room with the face of K1N0 in it, to keep an artist company while they work. The centre
// block says which frequency is on, the two in front play, pause and change it. The music is made live in
// this browser (src/lib/lab/focus) and goes on while the visitor moves to the other tools.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { FREQUENCIES } from '@/lib/lab/focus/frequencies'
import { focus, focusStore, SESSIONS } from '@/lib/lab/focus/player'
import { DONE, PHRASES } from '@/lib/lab/focus/phrases'
import type { FaceScene, Spots, Tune } from '@/lib/lab/focus/face'
import { K1N0 } from '@/lib/lab/onchain'
import { Zt } from './Zt'

const tuneOf = (i: number): Tune => ({ lines: FREQUENCIES[i].lines, colours: FREQUENCIES[i].colours.map(c => K1N0[c]) as Tune['colours'] })
const ROWS = [['melody', 'Melodies'], ['place', 'Places']] as const
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export default function FocusView() {
  const s = useSyncExternalStore(focusStore.subscribe, focusStore.get, focusStore.server)
  const f = FREQUENCIES[s.index]
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<FaceScene | null>(null)
  const dial = useRef<HTMLDivElement>(null)
  const spots = useRef<(HTMLButtonElement | null)[]>([])
  const [flat, setFlat] = useState(false) // no 3D in this browser: the same controls, as plain blocks
  const [mute, setMute] = useState(false) // no Web Audio
  const [line, setLine] = useState(0)
  const [left, setLeft] = useState(0)
  const dialled = (i: number) => dial.current?.querySelectorAll<HTMLElement>('.fo-freq')[i]

  useEffect(() => {
    let alive = true, ro: ResizeObserver | null = null
    const place = (all: Spots) => all.forEach((p, i) => {
      const b = spots.current[i]
      if (b) { b.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; b.style.width = `${p.w.toFixed(1)}px`; b.style.height = `${p.h.toFixed(1)}px` }
    })
    import('@/lib/lab/focus/face').then(({ FaceScene }) => {
      if (!alive || !canvas.current) return
      const sc = new FaceScene(canvas.current, focus.bands, place)
      scene.current = sc
      const now = focusStore.get()
      sc.tune(tuneOf(now.index)); sc.play(now.playing)
      ro = new ResizeObserver(() => sc.resize())
      ro.observe(canvas.current)
    }).catch(() => { if (alive) setFlat(true) })
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') scene.current?.pointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1) }
    const up = () => scene.current?.hold(-1)
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
    return () => {
      alive = false
      ro?.disconnect(); scene.current?.dispose(); scene.current = null
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
    }
  }, [])
  useEffect(() => { scene.current?.tune(tuneOf(s.index)) }, [s.index])
  useEffect(() => { scene.current?.play(s.playing) }, [s.playing])
  // on a phone each row of the dial slides: the frequency that is on stays in sight
  useEffect(() => {
    const b = dialled(s.index), d = b?.parentElement
    if (d && b) d.scrollTo({ left: b.offsetLeft - d.offsetLeft - (d.clientWidth - b.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [s.index])

  // a new phrase now and then; a random one first, so two visits do not open the same
  useEffect(() => {
    setLine(Math.floor(Math.random() * PHRASES.length))
    const t = setInterval(() => setLine(n => (n + 1 + Math.floor(Math.random() * (PHRASES.length - 1))) % PHRASES.length), 22_000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (!s.endsAt) { setLeft(0); return }
    const tick = () => setLeft(s.endsAt - Date.now())
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [s.endsAt])

  const toggle = () => { if (!focus.toggle()) setMute(true) }
  const words = s.finished ? DONE : PHRASES[line]
  const spot = (i: number) => ({
    ref: (b: HTMLButtonElement | null) => { spots.current[i] = b },
    onPointerDown: () => scene.current?.hold(i),
    onPointerEnter: () => scene.current?.point(i), onPointerLeave: () => scene.current?.point(-1),
    onFocus: () => scene.current?.point(i), onBlur: () => scene.current?.point(-1),
  })

  return (
    <div className="fo" data-playing={s.playing || undefined} data-flat={flat || undefined} style={{ '--fo-room': K1N0[f.colours[2]], '--fo-a': K1N0[f.colours[0]], '--fo-b': K1N0[f.colours[1]] } as React.CSSProperties}>
      <div className="fo-stage">
      <canvas ref={canvas} className="fo-canvas" aria-hidden="true" />
      <header className="fo-head">
        <span className="lab-label">T.10</span>
        <h1 className="fo-title">Focus</h1>
        <p className="lab-note">A quiet room to make things in.</p>
      </header>

      <div className="fo-face" role="group" aria-label="The face of K1N0: what is playing and its controls">
        <button type="button" {...spot(0)} onClick={toggle} className="fo-spot fo-spot--name" aria-label={`${f.name}, ${f.kind}. ${s.playing ? 'Pause' : 'Play'}`}><span>{f.name}</span></button>
        <button type="button" {...spot(1)} onClick={toggle} className="fo-spot" aria-label={s.playing ? 'Pause' : 'Play'}><span>{s.playing ? '❚❚' : '▶'}</span></button>
        <button type="button" {...spot(2)} onClick={focus.next} className="fo-spot" aria-label="Next frequency"><span>▶❚</span></button>
      </div>
      </div>

      <div className="fo-foot">
        <p key={words} className="fo-line"><span><Zt>{words}</Zt></span></p>
        <div ref={dial} className="fo-dial" role="radiogroup" aria-label="Frequency" onKeyDown={e => {
          // a radio group: the arrows move between frequencies, one tab stop for the whole dial
          const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
          if (!d) return
          e.preventDefault()
          const n = (s.index + d + FREQUENCIES.length) % FREQUENCIES.length
          focus.tune(n)
          dialled(n)?.focus()
        }}>
          {ROWS.map(([group, title]) => (
            <div key={group} className="fo-group">
              <span className="lab-label" aria-hidden="true">{title}</span>
              <div className="fo-row">
                {FREQUENCIES.map((q, i) => q.group === group && (
                  <button key={q.id} type="button" role="radio" aria-checked={i === s.index} tabIndex={i === s.index ? 0 : -1} className="fo-freq" onClick={() => focus.tune(i)} style={{ '--c': K1N0[q.colours[0]] } as React.CSSProperties}>
                    <strong>{q.name}</strong><span>{q.kind}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="fo-set">
          <label className="fo-vol"><span className="lab-label">Volume</span>
            <input type="range" min={0} max={100} step={1} value={Math.round(s.volume * 100)} onChange={e => focus.volume(Number(e.target.value) / 100)} aria-valuetext={`${Math.round(s.volume * 100)}%`} />
          </label>
          <div className="lab-seg fo-time" role="group" aria-label="Session">
            {SESSIONS.map(m => <button key={m} type="button" aria-pressed={s.session === m} onClick={() => focus.session(m)}>{m ? `${m} min` : 'No timer'}</button>)}
          </div>
          {left > 0 && <span className="fo-left" aria-label="Time left">{clock(left)}</span>}
        </div>
        {mute && <p className="lab-error" role="alert">This browser cannot make sound here. Try another one.</p>}
        <p className="lab-note fo-note"><Zt>Every frequency is made live in your browser, never the same twice. It keeps playing while you work: </Zt><Link href="/canvas">K Canvas</Link>, <Link href="/editor">K Editor</Link>, <Link href="/pixel">Pixel Forge</Link>.</p>
      </div>
    </div>
  )
}
