'use client'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { clipNow, findClip, turn } from '@/lib/lab/clip'
import { clipOf, moves, roomOf, shapeOf, stillOf, type KDesign, type PartId } from '@/lib/lab/design'
import { renderSvg, svgDataUrl } from '@/lib/lab/render'
import { renderFrame } from '@/lib/lab/export'
import type { Glitch } from '@/lib/lab/glitch'
import type { KRenderer } from '@/lib/lab/k3d'
import { KS_MAX, KS_MIN, type KImage } from '@/lib/lab/image'
import { attachDrag, attachGrip, attachOrbit, CAM_DEFAULT, camEq, keyCam, type Cam } from '@/lib/lab/orbit'

// Live prefers-reduced-motion (follows changes while the page is open)
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduce(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduce
}

// Loop clock: runs only while asked, on screen and with the tab visible
function useLoopTime(ref: React.RefObject<HTMLElement | null>, run: boolean): number {
  const [t, setT] = useState(0)
  const [onScreen, setOnScreen] = useState(true)
  const [tabVisible, setTabVisible] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    io.observe(el)
    const vis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', vis)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', vis) }
  }, [ref])
  const playing = run && onScreen && tabVisible
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = 0
    const start = performance.now() - t * 1000 // resume where it stopped
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (now - last < 1000 / 30) return // 30 fps is plenty for the loops
      last = now
      setT((now - start) / 1000)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])
  return t
}

const bgColour = (d: KDesign) => (d.bg.visible && !roomOf(d) ? d.bg.fill.a : undefined)

/** The stage of a tool takes the shape of the picture behind K1N0 (.lab-stage in lab.css); a square without one */
export const stageOf = (d: KDesign): { 'data-room'?: string; style?: React.CSSProperties } =>
  (roomOf(d) ? { 'data-room': '', style: { '--shape': Math.round(shapeOf(d) * 1e4) / 1e4 } as React.CSSProperties } : {})

/** The video of a design (Image Wrap) plays while `run`, from where it was told to start */
export function useClip(d: KDesign, run: boolean) {
  const id = clipOf(d), from = d.img?.from ?? 0
  useEffect(() => {
    if (!id || !run) return
    let alive = true, timer = 0
    void findClip(id).then(c => {
      if (!c || !alive) return
      turn(c, from)
      void c.el.play().catch(() => undefined)
      timer = window.setInterval(() => turn(c, from), 100)
    })
    return () => { alive = false; clearInterval(timer); clipNow(id)?.el.pause() }
  }, [id, from, run])
}

/** Where K1N0 stands in the picture behind it */
export type Spot = Pick<KImage, 'kx' | 'ky' | 'ks'>

interface PreviewProps {
  design: KDesign
  uid?: string
  selected?: PartId | null
  onPick?: (part: PartId | 'pixels') => void
  animate?: boolean
  paused?: boolean
  forceMotion?: boolean // the visitor pressed Play: animate even under reduced motion
  time?: number // fixed time (scrubbing), overrides the clock
  moving?: boolean // with `time`: it is the clock of something playing (K Motion, Sound), not a moment held still
  label?: string
  // 3D only. With onCam the view is part of the design (tools: exports keep it);
  // orbit alone turns the view locally (the landing hero).
  orbit?: boolean
  onCam?: (c: Cam) => void
  glitch?: Glitch | null // K Motion, Glitch: over the finished picture
  levels?: ArrayLike<number> | null // K Motion, Sound: how high each block is at this moment
  /** a picture behind K1N0: with onSpot a drag moves K1N0 in it ('move') or turns it, two fingers or the wheel size it */
  hand?: 'move' | 'turn'
  onSpot?: (s: Partial<Spot>) => void
  /** a picture worn by K1N0: with 'move' a drag, two fingers and the wheel place the picture instead of turning K1N0 */
  onGrip?: ((dx: number, dy: number, k: number) => void) | null
}

// Live preview of a design: the 3D clay K (default) or the flat mark, by design.view.
export function KPreview(props: PreviewProps) {
  const { design, animate = false, paused = false, forceMotion = false, time, moving = false, glitch } = props
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const now = useDeferredValue(design) // controls stay responsive while the preview catches up
  const run = animate && !paused && (!reduce || forceMotion) && time === undefined && (moves(now) || !!glitch)
  const still = time === undefined ? !run : !moving
  const d = useMemo(() => (still ? stillOf(now) : now), [still, now])
  const clock = useLoopTime(ref, run)
  useClip(design, animate && !paused && (!reduce || forceMotion) && time === undefined)
  const t = time ?? (animate && (!reduce || forceMotion) ? clock : 0)
  return (
    <div ref={ref} className="lab-art" data-room={roomOf(d) ? '' : undefined} role={d.view === '3d' && (props.orbit || props.onCam) ? 'group' : 'img'} aria-label={props.label ?? `${design.name}, a K1N0 design`} style={{ background: bgColour(d) }}>
      {d.view === '3d'
        ? <K3D design={d} t={t} selected={props.selected} onPick={props.onPick} orbit={props.orbit || !!props.onCam} onCam={props.onCam} glitch={glitch} levels={props.levels} hand={props.hand} onSpot={props.onSpot} onGrip={props.onGrip} />
        : glitch ? <KFlatGlitch design={d} t={t} glitch={glitch} />
        : <KFlat design={d} t={t} uid={props.uid} selected={props.selected} onPick={props.onPick} />}
    </div>
  )
}

function KFlat({ design, t, uid = 'kp', selected, onPick }: { design: KDesign; t: number; uid?: string; selected?: PartId | null; onPick?: (p: PartId | 'pixels') => void }) {
  // The renderer escapes every value, so the markup is safe to inject
  const svg = useMemo(() => renderSvg(design, { uid, t, selected, interactive: !!onPick }), [design, uid, t, selected, onPick])
  return (
    <div
      className="lab-art__flat"
      // pointerdown, not click: the SVG is replaced every frame while animating
      onPointerDown={onPick ? e => {
        const el = (e.target as Element).closest('[data-part]')
        const p = el?.getAttribute('data-part') as PartId | 'pixels' | null
        if (p) onPick(p)
      } : undefined}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

// The flat mark with a glitch over it: drawn as the exports draw it, one frame at a time
function KFlatGlitch({ design, t, glitch }: { design: KDesign; t: number; glitch: Glitch }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const want = useRef({ design, t, glitch })
  want.current = { design, t, glitch }
  const busy = useRef(false)
  useEffect(() => {
    if (busy.current) return // the frame being drawn looks again at the end
    busy.current = true
    const next = async () => {
      for (let done: unknown = null; done !== want.current && canvas.current; ) {
        const w = want.current
        const el = canvas.current
        const px = Math.min(1024, Math.round((el.clientWidth || 512) * Math.min(window.devicePixelRatio || 1, 1.75)))
        const c = await renderFrame(w.design, w.t, px, undefined, w.glitch).catch(() => null)
        if (c && canvas.current) { el.width = el.height = px; el.getContext('2d')?.drawImage(c, 0, 0) }
        done = w
      }
      busy.current = false
    }
    next()
  }, [design, t, glitch])
  return <canvas ref={canvas} className="lab-art__3d" data-ready="" style={{ cursor: 'default', touchAction: 'auto' }} />
}

interface K3DProps {
  design: KDesign
  t: number
  selected?: PartId | null
  onPick?: (p: PartId | 'pixels') => void
  orbit?: boolean
  onCam?: (c: Cam) => void
  glitch?: Glitch | null
  levels?: ArrayLike<number> | null
  hand?: 'move' | 'turn'
  onSpot?: (s: Partial<Spot>) => void
  onGrip?: PreviewProps['onGrip']
}

function K3D({ design, t, selected, onPick, orbit = false, onCam, glitch, levels, hand = 'turn', onSpot, onGrip }: K3DProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const r = useRef<KRenderer | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const latest = useRef({ design, t, selected, onPick, onCam, glitch, levels, hand, onSpot, onGrip })
  latest.current = { design, t, selected, onPick, onCam, glitch, levels, hand, onSpot, onGrip }
  // the same for its place in a picture, while it is dragged
  const spot = useRef<Spot | null>(null)
  const shape = shapeOf(design)
  const fitRef = useRef<() => void>(() => undefined)
  // The view being dragged (or, without onCam, the visitor's own view): it wins over design.cam
  const view = useRef<Cam | null>(null)
  const seenCam = useRef<Cam>(design.cam ?? CAM_DEFAULT)

  const draw = () => {
    const L = latest.current
    r.current?.render(L.design, L.t, { selected: L.selected, cam: view.current, glitch: L.glitch, spot: spot.current, levels: L.levels })
  }

  // a view that is already the design's is not a change (it would clear Redo)
  const commitCam = (c: Cam) => { if (!camEq(c, latest.current.design.cam ?? CAM_DEFAULT)) latest.current.onCam?.(c) }
  // In a picture K1N0 is sized, not brought nearer: what the orbit calls zoom changes its square, and the view keeps its own
  const spotNow = (): Spot | null => spot.current ?? roomOf(latest.current.design)
  const sized = (c: Cam, from: Spot): Cam => {
    spot.current = { kx: from.kx, ky: from.ky, ks: Math.min(KS_MAX, Math.max(KS_MIN, from.ks * c.zoom)) }
    return { ...c, zoom: latest.current.design.cam?.zoom ?? 1 }
  }
  const commitSpot = () => {
    const s = spot.current, was = roomOf(latest.current.design)
    if (!s || !was) return
    const n = (v: number) => Math.round(v * 1000) / 1000
    if (n(s.kx) !== n(was.kx) || n(s.ky) !== n(was.ky) || n(s.ks) !== n(was.ks)) latest.current.onSpot?.({ kx: n(s.kx), ky: n(s.ky), ks: n(s.ks) })
    else spot.current = null
  }

  useEffect(() => {
    let alive = true
    let ro: ResizeObserver | null = null
    import('@/lib/lab/k3d').then(({ KRenderer }) => {
      if (!alive || !canvas.current) return
      try {
        const k = new KRenderer(canvas.current)
        r.current = k
        k.onAsset = draw // the Image Wrap picture decoded: draw it
        const fit = () => {
          const el = canvas.current, box = el?.parentElement
          if (!el || !box) return
          // the whole picture behind K1N0, as large as the stage holds it; without one the square
          const room = roomOf(latest.current.design), a = shapeOf(latest.current.design)
          const w = room ? Math.min(box.clientWidth, box.clientHeight * a) || 512 : el.clientWidth || 512
          el.style.width = room ? `${w}px` : ''
          el.style.height = room ? `${w / a}px` : ''
          // 1.75x is sharp on retina and far cheaper than 2x for the bloom and shadow passes
          const px = Math.min(1600 / Math.max(w, w / a), Math.min(window.devicePixelRatio || 1, 1.75))
          k.setSize(w * px, room ? (w / a) * px : w * px)
          draw()
        }
        fitRef.current = fit
        ro = new ResizeObserver(fit)
        ro.observe(canvas.current.parentElement ?? canvas.current)
        fit()
        setReady(true)
      } catch {
        setFailed(true) // no WebGL: fall back to the flat mark
      }
    }, () => { if (alive) setFailed(true) }) // the 3D part did not arrive: the flat mark too
    return () => { alive = false; ro?.disconnect(); r.current?.dispose(); r.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    // The store's camera changed (our own commit, undo, a preset, reset): it takes over again
    const dc = design.cam ?? CAM_DEFAULT
    if (latest.current.onCam && !camEq(dc, seenCam.current)) {
      seenCam.current = dc
      view.current = null
    }
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, t, selected, glitch, levels, ready])
  useEffect(() => { fitRef.current() }, [shape])
  const place = roomOf(design)
  const placeKey = place ? `${place.kx}|${place.ky}|${place.ks}` : ''
  useEffect(() => {
    spot.current = null // the store has it now (our own drag, a slider, Undo)
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeKey])

  // Drag to turn around the K, wheel or pinch to zoom, double-click to reset; a click still picks
  useEffect(() => {
    const el = canvas.current
    if (!el || !ready || !orbit) return
    const gripping = () => latest.current.hand === 'move' && !!latest.current.onGrip && !roomOf(latest.current.design)
    let base: Spot | null = null // the size K1N0 had when the gesture began
    const now = () => view.current ?? latest.current.design.cam ?? CAM_DEFAULT
    const o = attachOrbit(el, {
      get: () => { base = latest.current.onSpot ? spotNow() : null; return base ? { ...now(), zoom: 1 } : now() },
      preview: c => { view.current = base ? sized(c, base) : c; draw() },
      commit: c => {
        view.current = base ? sized(c, base) : c
        draw()
        commitCam(view.current)
        if (base) commitSpot()
        base = null // a double click, which begins with no gesture, sizes nothing
      },
      accept: latest.current.onSpot ? (e, count) => latest.current.hand === 'turn' || e.button === 2 || e.shiftKey || (roomOf(latest.current.design) ? count >= 2 : !latest.current.onGrip) : undefined,
      tap: e => {
        const pick = latest.current.onPick
        const p = pick && r.current?.pick(e.clientX, e.clientY)
        if (pick && p) pick(p)
      },
      wheel: () => !!latest.current.onCam && !gripping(),
    })
    const drop = latest.current.onSpot ? attachDrag(el, {
      accept: e => latest.current.hand === 'move' && !!roomOf(latest.current.design) && e.button !== 2 && !e.shiftKey,
      move: (dx, dy) => {
        const s = spotNow()
        if (!s) return
        spot.current = { ks: s.ks, kx: Math.min(1, Math.max(0, s.kx + dx / el.clientWidth)), ky: Math.min(1, Math.max(0, s.ky + dy / el.clientHeight)) }
        draw()
      },
      end: commitSpot,
    }) : undefined
    const grip = latest.current.onSpot ? attachGrip(el, {
      accept: e => gripping() && e.button !== 2 && !e.shiftKey,
      change: (dx, dy, k) => latest.current.onGrip?.(dx, dy, k),
    }) : undefined
    return () => { o.detach(); drop?.(); grip?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, orbit])

  if (failed) return <KFlat design={design} t={t} selected={selected} onPick={onPick} />
  return (
    <canvas
      ref={canvas}
      className="lab-art__3d"
      data-ready={ready ? '' : undefined}
      data-orbit={orbit ? (onCam ? 'tool' : 'view') : undefined}
      tabIndex={orbit ? 0 : undefined}
      role={orbit ? 'application' : undefined}
      data-hand={orbit && onSpot && (place || onGrip) ? hand : undefined}
      aria-label={!orbit ? undefined : onGrip && !place && hand === 'move' ? 'Drag to move your picture on K1N0. Arrow keys move it, plus and minus size it.' : onSpot && place ? `Drag to ${hand === 'move' ? 'move K1N0 in the picture. Arrow keys move it' : 'turn K1N0. Arrow keys turn it'}, plus and minus size it.` : 'Drag to turn around K1N0. Arrow keys turn, plus and minus zoom, 0 resets the view.'}
      onKeyDown={orbit ? e => {
        const s = onSpot ? spotNow() : null
        if (s && !e.ctrlKey && !e.metaKey) {
          const arrows: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }
          const go = hand === 'move' && !e.shiftKey ? arrows[e.key] : undefined, size = '+=-_'.includes(e.key) ? ('+='.includes(e.key) ? 1.08 : 1 / 1.08) : 0
          if (go || size) {
            e.preventDefault()
            spot.current = { kx: Math.min(1, Math.max(0, s.kx + (go?.[0] ?? 0))), ky: Math.min(1, Math.max(0, s.ky + (go?.[1] ?? 0))), ks: Math.min(KS_MAX, Math.max(KS_MIN, s.ks * (size || 1))) }
            draw()
            commitSpot()
            return
          }
        }
        if (onGrip && !s && hand === 'move' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
          const step: Record<string, [number, number, number]> = { ArrowLeft: [-0.01, 0, 1], ArrowRight: [0.01, 0, 1], ArrowUp: [0, -0.01, 1], ArrowDown: [0, 0.01, 1], '+': [0, 0, 1.06], '=': [0, 0, 1.06], '-': [0, 0, 1 / 1.06], _: [0, 0, 1 / 1.06] }
          if (step[e.key]) { e.preventDefault(); onGrip(...step[e.key]); return }
        }
        const c = keyCam(view.current ?? latest.current.design.cam ?? CAM_DEFAULT, e.key)
        if (!c) return
        e.preventDefault()
        view.current = c
        draw()
        commitCam(c)
      } : undefined}
      onPointerDown={onPick && !orbit ? e => {
        const p = r.current?.pick(e.clientX, e.clientY)
        if (p) onPick(p)
      } : undefined}
    />
  )
}

// Thumbnail as an <img>. 3D thumbs are rendered client-side by one shared offscreen renderer
// (the server sends only a coloured tile, which keeps the HTML light).
export function KThumb({ design, alt, size = 240 }: { design: KDesign; alt?: string; size?: number }) {
  const flat = useMemo(() => (design.view === 'flat' ? svgDataUrl(renderSvg(design, { uid: 'th', size })) : ''), [design, size])
  const [src, setSrc] = useState('')
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (design.view !== '3d') return
    let alive = true
    const el = ref.current
    const go = () => import('@/lib/lab/k3d').then(m => m.renderThumb(design, size * 2)).then(u => { if (alive) setSrc(u) }).catch(() => {
      if (alive) setSrc(svgDataUrl(renderSvg(design, { uid: 'th', size })))
    })
    if (!el || typeof IntersectionObserver === 'undefined') { go(); return () => { alive = false } }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); go() } }, { rootMargin: '200px' })
    io.observe(el)
    return () => { alive = false; io.disconnect() }
  }, [design, size])
  const shown = flat || src
  return (
    <span ref={ref} className="lab-thumb" style={{ background: bgColour(design) }} data-loading={shown ? undefined : ''}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {shown && <img src={shown} width={size} height={size} alt={alt ?? design.name} decoding="async" />}
      {!shown && alt ? <span className="lab-sr">{alt}</span> : null}
    </span>
  )
}
