'use client'
// The 3D world behind THE K.LAB landing. Every <section data-stage="…"> of the page is a station:
// scrolling moves the camera from one to the next. Elements with data-trick (the tool cards)
// make K1N0 show what that tool does; elements with data-phase (the three layers of "What is")
// move K1N0 from sketch to chain. The page stays fully readable without it (no WebGL, reduced motion).
import { useEffect, useRef, useState } from 'react'
import type { LabStage as Stage, Trick } from '@/lib/lab/stage'
import { TITLE_MS } from './BlockTitle'

const MOTION_KEY = 'klab:motion'
// the words first: starting the 3D world takes a phone a second or more, and meanwhile nothing else is drawn. It waits for
// the page to be on screen and for its title to build itself (at once with reduced motion)
const wordsFirst = (still: boolean) => new Promise<void>(ok => requestAnimationFrame(() => setTimeout(ok, still ? 0 : TITLE_MS + 50)))

export default function LabStage() {
  const ref = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [ready, setReady] = useState(false)
  const [motion, setMotion] = useState(true)
  const [gl, setGl] = useState(true)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let alive = true
    let stage: Stage | null = null
    let raf = 0
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    // motion starts off when the visitor paused it before, or asks the system for less motion
    let saved: string | null = null
    try { saved = localStorage.getItem(MOTION_KEY) } catch { /* private mode */ }
    const startMotion = saved ? saved === 'on' : !mq.matches
    setMotion(startMotion)

    const offs: (() => void)[] = []
    const on = (t: EventTarget, type: string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opts)
      offs.push(() => t.removeEventListener(type, fn as EventListener, opts))
    }

    wordsFirst(mq.matches).then(() => import('@/lib/lab/stage')).then(({ createStage, STATIONS }) => {
      if (!alive) return
      const mobile = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches
      stage = createStage(canvas, { mobile, reduced: mq.matches && saved !== 'on' })
      if (!stage) { setGl(false); document.documentElement.dataset.klNogl = ''; return }
      stageRef.current = stage
      stage.setMotion(startMotion)

      // a lost GPU context leaves a black canvas: hide the world, the page reads on its own
      on(canvas, 'webglcontextlost', (e: Event) => { e.preventDefault(); setGl(false); document.documentElement.dataset.klNogl = '' })

      // the canvas is sized by CSS (it may be taller than innerHeight on phones): draw at its own size
      const resize = () => stage!.resize(canvas.clientWidth, canvas.clientHeight)
      resize()

      // scroll → stations: s = i in the middle of section i, ±0.5 across its edges.
      // Section edges are measured once per layout change, never on every scroll event.
      type Sec = { i: number; top: number; bottom: number }
      let secs: Sec[] = []
      const measure = () => {
        secs = Array.from(document.querySelectorAll<HTMLElement>('[data-stage]')).map(el => {
          const r = el.getBoundingClientRect()
          const top = r.top + window.scrollY
          return { i: STATIONS.indexOf(el.dataset.stage as (typeof STATIONS)[number]), top, bottom: top + r.height }
        }).filter(x => x.i >= 0).sort((a, b) => a.top - b.top)
      }
      let s = 0
      let phaseOverride: number | null = null
      const scroll = () => {
        raf = 0
        const vh = window.innerHeight
        const y = window.scrollY + vh / 2
        let sub = 0
        const sec = secs.find(x => y >= x.top && y < x.bottom)
        if (sec) {
          const { i, top, bottom } = sec
          const h = bottom - top
          const edge = Math.min(vh * 0.35, h / 2)
          const local = y - top
          s = local < edge && i > 0 ? i - 0.5 + 0.5 * (local / edge)
            : bottom - y < edge && i < STATIONS.length - 1 ? i + 0.5 - 0.5 * ((bottom - y) / edge)
              : i
          sub = Math.min(1, Math.max(0, (local - vh * 0.15) / Math.max(1, h - vh * 0.3)))
        } else if (secs.length && y >= secs[secs.length - 1].bottom) s = STATIONS.length - 1
        else if (secs.length && y < secs[0].top) s = 0
        // in a gap between sections s keeps its last value
        stage!.setScroll(s, phaseOverride ?? sub)
      }
      const queue = () => { if (!raf) raf = requestAnimationFrame(scroll) }
      measure()
      scroll()
      on(window, 'scroll', queue, { passive: true })
      on(window, 'resize', () => { resize(); measure(); queue() })
      const ro = new ResizeObserver(() => { measure(); queue() })
      document.querySelectorAll('[data-stage]').forEach(el => ro.observe(el))
      offs.push(() => ro.disconnect())

      // pointer → NDC; a finger counts only while it is down
      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse' && e.buttons === 0 && e.type === 'pointermove') return
        stage!.setPointer((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1, true)
      }
      const off = (e: PointerEvent) => { if (e.pointerType !== 'mouse') stage!.setPointer(0, 0, false) }
      on(window, 'pointermove', move, { passive: true })
      on(window, 'pointerdown', move, { passive: true })
      on(window, 'pointerup', off)
      on(window, 'pointercancel', off)
      on(document.documentElement, 'pointerleave', () => stage!.setPointer(0, 0, false))

      // tool cards and the three layers
      const trickOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-trick]')?.dataset.trick as Trick | undefined : undefined)
      const phaseOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-phase]')?.dataset.phase : undefined)
      const enter = (e: Event) => {
        const tr = trickOf(e.target)
        if (tr) stage!.setHover(tr)
        const ph = phaseOf(e.target)
        if (ph) { phaseOverride = Number(ph); queue() }
      }
      const leave = (e: Event) => {
        const to = (e as PointerEvent | FocusEvent).relatedTarget
        if (trickOf(e.target) && trickOf(to) !== trickOf(e.target)) stage!.setHover(trickOf(to) ?? null)
        if (phaseOf(e.target) !== undefined && phaseOf(to) === undefined) { phaseOverride = null; queue() }
      }
      on(document, 'pointerover', enter)
      on(document, 'focusin', enter)
      on(document, 'pointerout', leave)
      on(document, 'focusout', leave)

      // the demo: the card of the tool K1N0 is showing lights up
      const clearDemo = () => document.querySelectorAll('[data-trick][data-demo]').forEach(el => el.removeAttribute('data-demo'))
      stage.onDemo = t => {
        clearDemo()
        if (t) document.querySelector(`[data-trick="${t}"]`)?.setAttribute('data-demo', '')
      }
      offs.push(clearDemo)

      on(mq, 'change', () => stage!.setReduced(mq.matches))
      requestAnimationFrame(() => requestAnimationFrame(() => alive && setReady(true)))
    }, () => { if (alive) setGl(false) })

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      offs.forEach(f => f())
      stage?.dispose()
      stageRef.current = null
      delete document.documentElement.dataset.klNogl
    }
  }, [])

  useEffect(() => {
    stageRef.current?.setMotion(motion)
    document.documentElement.toggleAttribute('data-kl-paused', !motion) // the yellow band stops too (LandingFx)
    return () => document.documentElement.removeAttribute('data-kl-paused')
  }, [motion])
  // only the visitor's own choice is remembered
  const toggle = () => setMotion(m => {
    try { localStorage.setItem(MOTION_KEY, m ? 'off' : 'on') } catch { /* private mode */ }
    if (!m) stageRef.current?.setReduced(false) // asked for here: it wins over the system's setting
    return !m
  })

  return (
    <>
      <canvas ref={ref} className="kl-stage" data-ready={ready ? '' : undefined} aria-hidden="true" />
      {gl && (
        // one fixed name, its state in aria-pressed (pressed = motion paused)
        <button type="button" className="kl-motion lab-btn lab-btn--sm" aria-pressed={!motion} onClick={toggle}>
          <span aria-hidden="true">{motion ? '❚❚' : '▶'}</span> <span className="kl-motion__text">Pause motion</span>
        </button>
      )}
    </>
  )
}
