'use client'
// K Canvas input: pen, mouse, touch, gestures and keys, straight to the document and the 3D view. The
// handlers read the latest settings from `live`, so changing a brush never re-binds them.
import { useEffect, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from 'react'
import { DENSITY } from '@/lib/lab/paint/atlas'
import type { Brush } from '@/lib/lab/paint/brushes'
import type { FillPattern, PaintDoc } from '@/lib/lab/paint/engine'
import type { KPaintView } from '@/lib/lab/paint/k3paint'
import { INK, PAINT_DENSITY } from '@/lib/lab/paint/onchain'
import { HEX, nearest, SIDES, TOOLS, type BrushSettings, type Mode as CanvasMode, type Tool } from './shared'

export interface LiveSettings {
  tool: Tool; brush: Brush; colour: string; second: string; streamline: number; tolerance: number; penOnly: boolean
  palette: string[]; fillStyle: 'solid' | FillPattern['kind']; patternSize: number
}
type Set<T> = Dispatch<SetStateAction<T>>

export function usePaintInput({
  doc, ready, viewRef, ringRef, view3, colours, live, modeRef, sideView, remember, setTool, setColour, setSecond, setSymmetry, setFaceLock, setTweaks,
}: {
  doc: PaintDoc | null
  ready: boolean
  viewRef: RefObject<HTMLCanvasElement | null>
  ringRef: RefObject<HTMLDivElement | null>
  view3: MutableRefObject<KPaintView | null>
  colours: string[] // the seven head blocks, for the eyedropper on the coloured ones
  live: MutableRefObject<LiveSettings>
  modeRef: MutableRefObject<CanvasMode>
  sideView: MutableRefObject<number>
  remember: (c: string) => void
  setTool: Set<Tool>
  setColour: Set<string>
  setSecond: Set<string>
  setSymmetry: Set<boolean>
  setFaceLock: Set<boolean>
  setTweaks: Set<Record<string, BrushSettings>>
}) {
  useEffect(() => {
    if (!doc || !ready) return
    const c = viewRef.current!
    const ring = ringRef.current!
    const pointers = new Map<number, { x: number; y: number; type: string }>()
    type Mode = 'none' | 'draw' | 'orbit' | 'pan' | 'gesture'
    let mode: Mode = 'none'
    let drawId = -1
    let lastXY: [number, number] = [0, 0]
    let smooth: { x: number; y: number; p: number } | null = null
    let gesture: { d: number; a: number; cx: number; cy: number; t: number; n: number; moved: number } | null = null
    let penSeen = false
    let penAt = -1e9 // when the pen last touched: a hand next to it is not a gesture
    let space = false

    // the view's place on the page, read when a pointer goes down and on scroll or resize: reading it on
    // every pen event (right after moving the brush ring) made the browser lay the page out again each time
    let rect = c.getBoundingClientRect()
    const reRect = () => { rect = c.getBoundingClientRect() }
    window.addEventListener('scroll', reRect, { capture: true, passive: true })
    window.addEventListener('resize', reRect, { passive: true })
    const rectRO = new ResizeObserver(reRect)
    rectRO.observe(c)
    const local = (e: { clientX: number; clientY: number }): [number, number] => [e.clientX - rect.left, e.clientY - rect.top]
    let ringSize = -1
    const pressureOf = (e: PointerEvent) => (e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.5) : 1)
    const showRing = (x: number, y: number, on: boolean) => {
      const L = live.current
      if (!on || (L.tool !== 'brush' && L.tool !== 'eraser')) { ring.style.display = 'none'; return }
      const s = L.brush.size
      ring.style.display = 'block'
      if (s !== ringSize) { ringSize = s; ring.style.width = ring.style.height = `${s}px` }
      ring.style.transform = `translate(${x - s / 2}px, ${y - s / 2}px)`
    }
    const centroid = () => {
      const ps = [...pointers.values()]
      const [a, b] = ps
      return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }
    }

    let tap: { id: number; x: number; y: number } | null = null // a touch on Fill or Pick, acted on at its lift
    const tapAt = (x: number, y: number) => {
      const v = view3.current
      if (!v) return
      const L = live.current
      if (L.tool === 'pick') {
        const h = v.hit(x, y)
        const got = h ? (h.base && h.uv ? doc.pick(...h.uv) : colours[h.cube] ?? null) : null
        const snap = got && HEX.test(got) && modeRef.current === 'kpaint' ? nearest(got, live.current.palette) : got
        if (snap && HEX.test(snap)) { setColour(snap); remember(snap) }
        return
      }
      if (L.tool === 'fill') {
        const h = v.hit(x, y)
        // a pattern lines up with the on-chain pixels when painting a K1N0 (one unit = one on-chain pixel)
        const unit = modeRef.current === 'kpaint' ? (L.patternSize * DENSITY) / PAINT_DENSITY : L.patternSize * 4
        const pattern = L.fillStyle === 'solid' ? undefined : { kind: L.fillStyle, second: L.second, unit }
        if (h?.base && h.uv && doc.fill(h.uv[0], h.uv[1], L.colour, L.tolerance, pattern)) remember(L.colour)
      }
    }

    const down = (e: PointerEvent) => {
      const v = view3.current
      if (!v) return
      c.dataset.pointer = '' // touched, not reached with the keyboard: no focus ring over the drawing
      c.focus({ preventScroll: true })
      reRect() // once per touch: the page above may have moved since (text, panels) without a scroll or resize
      const [x, y] = local(e)
      if (e.pointerType === 'pen') {
        // the pen comes first: a palm already resting on the screen lets go of whatever it had started
        for (const [id, p] of pointers) if (p.type === 'touch') pointers.delete(id)
        if (mode === 'draw' && drawId !== e.pointerId) doc.cancelStroke()
        if (drawId !== e.pointerId) { mode = 'none'; drawId = -1; smooth = null }
        gesture = null
        tap = null
        penAt = performance.now()
      } else if (e.pointerType === 'touch' && [...pointers.values()].some(p => p.type === 'pen')) return // a palm next to the pen
      pointers.set(e.pointerId, { x, y, type: e.pointerType })
      try { c.setPointerCapture(e.pointerId) } catch { /* a pointer the browser no longer tracks */ }
      if (e.pointerType === 'pen') penSeen = true
      const L = live.current
      lastXY = [x, y]
      // fingers: two or more are gestures; with a pen in use (or "pen only") one finger turns K1N0
      if (e.pointerType === 'touch') {
        if (pointers.size >= 2) {
          tap = null
          if (mode === 'draw') doc.cancelStroke()
          mode = 'gesture'
          gesture = { ...centroid(), t: gesture?.t ?? performance.now(), n: Math.max(gesture?.n ?? 0, pointers.size), moved: gesture?.moved ?? 0 }
          return
        }
        if (penSeen || L.penOnly || L.tool === 'orbit') { mode = 'orbit'; gesture = { d: 0, a: 0, cx: x, cy: y, t: performance.now(), n: 1, moved: 0 }; return }
      }
      if (mode !== 'none') return
      const right = e.button === 2 || (e.pointerType === 'pen' && (e.buttons & 2) === 2)
      if (e.button === 1 || (right && e.shiftKey) || (space && e.shiftKey)) { mode = 'pan'; return }
      if (right || space || L.tool === 'orbit') { mode = 'orbit'; return }
      if (e.button !== 0 && e.pointerType === 'mouse') return
      if (L.tool === 'pick' || L.tool === 'fill') {
        // a finger waits for its lift: it may be the first of a pinch, which must not fill or pick
        if (e.pointerType === 'touch') { tap = { id: e.pointerId, x, y }; return }
        tapAt(x, y)
        return
      }
      mode = 'draw'
      drawId = e.pointerId
      smooth = { x, y, p: pressureOf(e) }
      doc.beginStroke(L.brush, L.colour, L.tool === 'eraser' || (e.pointerType === 'pen' && (e.buttons & 32) === 32)) // 32: the rubber end of a pen
      // Shift: a straight line from where the last stroke ended, laid along the surfaces it crosses
      const from = e.shiftKey && v.lastEnd ? v.screenOf(v.lastEnd) : null
      v.begin()
      if (from) {
        const n = Math.min(600, Math.max(2, Math.ceil(Math.hypot(x - from[0], y - from[1]) / 3)))
        for (let i = 0; i < n; i++) v.strokeAt(from[0] + ((x - from[0]) * i) / n, from[1] + ((y - from[1]) * i) / n, smooth.p, L.brush)
      }
      v.strokeAt(x, y, smooth.p, L.brush)
      if (L.tool === 'brush') remember(L.colour)
    }

    const move = (e: PointerEvent) => {
      const v = view3.current
      if (!v || (e.pointerType === 'touch' && !pointers.has(e.pointerId))) return // a palm the pen has put aside
      if (mode === 'none') reRect() // hovering: cheap enough, and the ring stays under the pointer
      const [x, y] = local(e)
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x, y, type: e.pointerType })
      if (tap && tap.id === e.pointerId && Math.hypot(x - tap.x, y - tap.y) > 8) tap = null
      showRing(x, y, e.pointerType !== 'touch' && mode !== 'orbit' && mode !== 'pan')
      const L = live.current
      if (mode === 'gesture' && gesture && pointers.size >= 2) {
        const g = centroid()
        if (gesture.d > 0) {
          v.pan(g.cx - gesture.cx, g.cy - gesture.cy)
          v.zoom(g.d / gesture.d, g.cx, g.cy)
          v.turn(((g.a - gesture.a) * 180) / Math.PI)
          gesture.moved += Math.abs(g.cx - gesture.cx) + Math.abs(g.cy - gesture.cy) + Math.abs(g.d - gesture.d)
        }
        gesture = { ...gesture, ...g }
        return
      }
      if (mode === 'orbit' || mode === 'pan') {
        const dx = x - lastXY[0], dy = y - lastXY[1]
        // a hand laid down to paint shifts a little: K1N0 turns only once a finger really moves
        if (mode === 'orbit' && gesture && gesture.n === 1 && gesture.moved === 0 && Math.hypot(dx, dy) < 10) return
        lastXY = [x, y]
        if (gesture) gesture.moved += Math.abs(dx) + Math.abs(dy)
        if (mode === 'orbit') v.orbit(dx, dy)
        else v.pan(dx, dy)
        return
      }
      if (mode !== 'draw' || e.pointerId !== drawId || !smooth) return
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []
      const k = 1 - Math.min(0.9, L.streamline * 0.9)
      for (const ev of evs.length ? evs : [e]) {
        const [px, py] = local(ev)
        smooth = { x: smooth.x + (px - smooth.x) * k, y: smooth.y + (py - smooth.y) * k, p: smooth.p + (pressureOf(ev) - smooth.p) * Math.max(k, 0.5) }
        v.strokeAt(smooth.x, smooth.y, smooth.p, L.brush)
      }
    }

    const up = (e: PointerEvent) => {
      const v = view3.current
      const was = pointers.get(e.pointerId)
      if (!was && e.pointerType === 'touch') return
      pointers.delete(e.pointerId)
      if (tap && tap.id === e.pointerId) {
        const t = tap
        tap = null
        if (e.type !== 'pointercancel' && pointers.size === 0 && mode === 'none') tapAt(t.x, t.y)
        return
      }
      if (mode === 'gesture' || (mode === 'orbit' && was?.type === 'touch')) {
        if (pointers.size === 0) {
          // quick taps: two fingers undo, three redo
          if (gesture && gesture.n >= 2 && performance.now() - gesture.t < 320 && gesture.moved < 24 && performance.now() - penAt > 600) {
            if (gesture.n === 2) doc.undo()
            else doc.redo()
          }
          gesture = null
          mode = 'none'
        } else if (pointers.size >= 2) gesture = gesture ? { ...gesture, ...centroid() } : null
        else { mode = 'orbit'; const p = [...pointers.values()][0]; lastXY = [p.x, p.y] }
        return
      }
      if (mode === 'orbit' || mode === 'pan') { if (pointers.size === 0) mode = 'none'; return }
      if (e.pointerId !== drawId) return
      if (mode === 'draw' && smooth && v) {
        // a stroke the system cuts short: with a pen it was drawn on purpose and stays, a finger's was a gesture
        if (e.type === 'pointercancel') { if (e.pointerType === 'pen') doc.endStroke(); else doc.cancelStroke() }
        else {
          const [px, py] = local(e)
          v.strokeAt(px, py, smooth.p, live.current.brush)
          doc.endStroke()
        }
      }
      if (e.pointerType === 'pen') penAt = performance.now()
      mode = 'none'
      drawId = -1
      smooth = null
    }

    const leave = () => { ring.style.display = 'none' }
    const unfocus = () => { delete c.dataset.pointer }

    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const v = view3.current
      if (!v) return
      reRect()
      const [x, y] = local(e)
      // a mouse wheel and a pinch (ctrl) zoom; a trackpad's two fingers turn K1N0
      const mouseWheel = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && e.deltaX === 0 && Number.isInteger(e.deltaY))
      if (e.ctrlKey || e.metaKey || mouseWheel) v.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015)), x, y)
      else if (e.shiftKey) v.pan(-e.deltaX, -e.deltaY)
      else v.orbit(-e.deltaX * 0.6, -e.deltaY * 0.6)
    }

    const keys = (e: KeyboardEvent) => {
      if (e.type === 'keyup' && e.code === 'Space') space = false // wherever it is released
      const el = e.target as HTMLElement | null
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      // undo and redo belong to the drawing here, with a slider in focus too; only a text field keeps its own.
      // Heard before the Lab's (capture), which undoes the design and leaves alone a key already taken.
      const typing = !!el?.matches?.('textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=color], [type=file])')
      if (e.type === 'keydown' && mod && !typing && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) doc.redo(); else doc.undo(); return }
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.type === 'keyup') return
      const v = view3.current
      if (mod) return
      if (e.code === 'Space') { space = true; if (document.activeElement === c) e.preventDefault(); return }
      if (document.activeElement === c && v && e.key.startsWith('Arrow')) {
        e.preventDefault()
        if (e.key === 'ArrowLeft') v.orbit(-20, 0)
        if (e.key === 'ArrowRight') v.orbit(20, 0)
        if (e.key === 'ArrowUp') v.orbit(0, -20)
        if (e.key === 'ArrowDown') v.orbit(0, 20)
        return
      }
      if (k === '0' && v) { v.fit(); return }
      if ((k === '=' || k === '+') && v) { v.zoom(1.25); return }
      if (k === '-' && v) { v.zoom(0.8); return }
      const t = TOOLS.find(x => x.key.toLowerCase() === k)
      if (t) { setTool(t.id); return }
      if (k === 'x') { setColour(live.current.second); setSecond(live.current.colour); return }
      if (k === 'd') { if (modeRef.current === 'kpaint') { setColour(live.current.palette[1]); setSecond(INK) } else { setColour('#0f0d0a'); setSecond('#ffffff') } return }
      if (k === 'm') { setSymmetry(s => !s); return }
      if (k === 'l') { setFaceLock(s => !s); return }
      if (v && (k === '1' || k === '2' || k === '3')) { if (k === '3') sideView.current++; v.view(k === '1' ? 'top' : k === '2' ? 'front' : SIDES[sideView.current % 3]); return }
      if (k === '[' || k === ']') {
        const b = live.current.brush
        const next = Math.max(1, Math.min(400, Math.round(k === ']' ? b.size * 1.15 + 1 : b.size / 1.15 - 1)))
        setTweaks(tw => ({ ...tw, [b.id]: { size: next, opacity: b.opacity, flow: b.flow, hardness: b.hardness } }))
      }
    }

    const noMenu = (e: Event) => e.preventDefault()
    const noTouch = (e: TouchEvent) => e.preventDefault()
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', leave)
    c.addEventListener('blur', unfocus)
    c.addEventListener('wheel', wheel, { passive: false })
    c.addEventListener('contextmenu', noMenu)
    c.addEventListener('touchstart', noTouch, { passive: false })
    c.addEventListener('touchmove', noTouch, { passive: false }) // iPad: Scribble would keep quick Apple Pencil strokes for itself
    window.addEventListener('keydown', keys, { capture: true })
    window.addEventListener('keyup', keys)
    const blur = () => { space = false }
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('blur', blur)
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
      c.removeEventListener('pointerleave', leave)
      c.removeEventListener('blur', unfocus)
      c.removeEventListener('wheel', wheel)
      c.removeEventListener('contextmenu', noMenu)
      c.removeEventListener('touchstart', noTouch)
      c.removeEventListener('touchmove', noTouch)
      window.removeEventListener('keydown', keys, { capture: true })
      window.removeEventListener('keyup', keys)
      window.removeEventListener('scroll', reRect, { capture: true })
      window.removeEventListener('resize', reRect)
      rectRO.disconnect()
    }
    // colours: read for the eyedropper on the coloured blocks
  }, [doc, ready, colours.join(), remember]) // eslint-disable-line react-hooks/exhaustive-deps
}
