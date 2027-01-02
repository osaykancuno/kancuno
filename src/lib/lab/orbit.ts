// Orbit the 3D K: drag to turn around it, wheel or pinch to zoom, double-click to reset.
// Plain numbers only (no three.js): the controller just produces a Cam, which the
// renderer reads (design.cam), so stills, GIFs and videos keep the view that was chosen.

export interface Cam {
  yaw: number // degrees around the K, 0 = from the front
  pitch: number // degrees above the floor, 90 = straight down
  zoom: number // 1 = the home page framing
}

export const CAM_DEFAULT: Cam = { yaw: 0, pitch: 74, zoom: 1 }
const PITCH_MIN = 22
const PITCH_MAX = 89
const ZOOM_MIN = 0.6
const ZOOM_MAX = 1.9

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function clampCam(c: Cam): Cam {
  return {
    yaw: Math.round(((((c.yaw + 180) % 360) + 360) % 360 - 180) * 10) / 10,
    pitch: Math.round(clamp(c.pitch, PITCH_MIN, PITCH_MAX) * 10) / 10,
    zoom: Math.round(clamp(c.zoom, ZOOM_MIN, ZOOM_MAX) * 100) / 100,
  }
}

export const camEq = (a: Cam, b: Cam) => Math.abs(a.yaw - b.yaw) < 0.05 && Math.abs(a.pitch - b.pitch) < 0.05 && Math.abs(a.zoom - b.zoom) < 0.005
export const isDefaultCam = (c: Cam) => camEq(c, CAM_DEFAULT)

// Keyboard orbit: arrows turn, +/- zoom, 0 resets. Returns null for other keys.
export function keyCam(c: Cam, key: string): Cam | null {
  const s = 6
  switch (key) {
    case 'ArrowLeft': return clampCam({ ...c, yaw: c.yaw - s })
    case 'ArrowRight': return clampCam({ ...c, yaw: c.yaw + s })
    case 'ArrowUp': return clampCam({ ...c, pitch: c.pitch + s })
    case 'ArrowDown': return clampCam({ ...c, pitch: c.pitch - s })
    case '+': case '=': return clampCam({ ...c, zoom: c.zoom * 1.1 })
    case '-': case '_': return clampCam({ ...c, zoom: c.zoom / 1.1 })
    case '0': return { ...CAM_DEFAULT }
    default: return null
  }
}

export interface OrbitOptions {
  get: () => Cam
  preview: (c: Cam) => void // while the gesture runs (render directly, no React state)
  commit: (c: Cam) => void // once, when it ends
  // Which presses start an orbit; `count` is the number of pointers down, this one included
  accept?: (e: PointerEvent, count: number) => boolean
  tap?: (e: PointerEvent) => void // a press that did not move (e.g. picking a part)
  wheel?: boolean | (() => boolean) // wheel zoom (tools only: on the landing the wheel scrolls the page)
}

export interface Orbit {
  active: () => boolean
  detach: () => void
}

export function attachOrbit(el: HTMLElement, o: OrbitOptions): Orbit {
  const pts = new Map<number, { x: number; y: number }>()
  let cur: Cam | null = null
  let moved = false
  let downX = 0
  let downY = 0
  let pinch = 0 // distance between two pointers at the last move
  let wheelTimer = 0
  let wheelCam: Cam | null = null

  const centroid = () => {
    let x = 0
    let y = 0
    pts.forEach(p => { x += p.x; y += p.y })
    return { x: x / pts.size, y: y / pts.size }
  }
  const spread = () => {
    const [a, b] = [...pts.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  const down = (e: PointerEvent) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (!cur) {
      if (o.accept && !o.accept(e, pts.size)) return // still counted, so a second finger can start it
      cur = { ...o.get() }
      moved = false
      downX = e.clientX
      downY = e.clientY
    }
    try { el.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
    if (pts.size === 2) { pinch = spread(); moved = true }
  }

  const move = (e: PointerEvent) => {
    const p = pts.get(e.pointerId)
    if (!p) return
    const before = centroid()
    const gap = pts.size >= 2 ? spread() : 0
    p.x = e.clientX
    p.y = e.clientY
    if (!cur) return
    const after = centroid()
    const w = Math.max(240, el.clientWidth)
    const k = 360 / w // degrees per pixel before damping: a stage width is about half a turn
    let next: Cam = { ...cur, yaw: cur.yaw - (after.x - before.x) * k * 0.6, pitch: cur.pitch + (after.y - before.y) * k * 0.4 }
    if (pts.size >= 2 && gap > 0 && pinch > 0) {
      const now = spread()
      next = { ...next, zoom: next.zoom * (now / pinch) }
      pinch = now
    }
    if (!moved && Math.hypot(e.clientX - downX, e.clientY - downY) > 5) moved = true
    if (!moved) return
    cur = clampCam(next)
    o.preview(cur)
  }

  const up = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return
    pts.delete(e.pointerId)
    if (pts.size === 1) pinch = 0
    if (pts.size > 0 || !cur) return
    const done = cur
    cur = null
    if (moved) o.commit(done)
    else if (e.type === 'pointerup') o.tap?.(e)
  }

  const wheel = (e: WheelEvent) => {
    if (typeof o.wheel === 'function' ? !o.wheel() : !o.wheel) return
    e.preventDefault()
    const base = wheelCam ?? o.get()
    wheelCam = clampCam({ ...base, zoom: base.zoom * Math.exp(-e.deltaY * 0.0015) })
    o.preview(wheelCam)
    clearTimeout(wheelTimer)
    wheelTimer = window.setTimeout(() => { if (wheelCam) o.commit(wheelCam); wheelCam = null }, 220)
  }

  const dbl = (e: MouseEvent) => { if (o.accept && !o.accept(e as PointerEvent, 1)) return; o.preview({ ...CAM_DEFAULT }); o.commit({ ...CAM_DEFAULT }) }
  const menu = (e: Event) => { if (cur || o.accept) e.preventDefault() } // right-drag orbits where allowed

  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  el.addEventListener('wheel', wheel, { passive: false })
  el.addEventListener('dblclick', dbl)
  el.addEventListener('contextmenu', menu)
  return {
    active: () => !!cur && moved,
    detach: () => {
      clearTimeout(wheelTimer)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('dblclick', dbl)
      el.removeEventListener('contextmenu', menu)
    },
  }
}

/** One finger that carries something: Image Wrap, K1N0 in the picture behind it. A second finger lets go (the orbit takes it) */
export function attachDrag(el: HTMLElement, o: { accept: (e: PointerEvent) => boolean; move: (dx: number, dy: number) => void; end: () => void }): () => void {
  let id = -1, x = 0, y = 0, moved = false, far = 0
  const stop = () => { if (id < 0) return; id = -1; if (moved) o.end() }
  const down = (e: PointerEvent) => {
    if (id >= 0) { id = -1; return } // a second finger: the orbit goes on from here, and ends it
    if (!e.isPrimary || !o.accept(e)) return
    id = e.pointerId; x = e.clientX; y = e.clientY; moved = false; far = 0
    try { el.setPointerCapture(id) } catch { /* pointer already gone */ }
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    const dx = e.clientX - x, dy = e.clientY - y
    far += Math.hypot(dx, dy)
    if (!moved && far < 4) return
    moved = true
    x = e.clientX; y = e.clientY
    o.move(dx, dy)
  }
  const up = (e: PointerEvent) => { if (e.pointerId === id) stop() }
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]] as const
  for (const [n, f] of on) el.addEventListener(n, f)
  return () => { for (const [n, f] of on) el.removeEventListener(n, f) }
}

/** What lies under the fingers, carried and sized by them: Image Wrap, the picture K1N0 wears. One finger moves it, two
 *  (or the wheel) size it too. dx, dy: parts of the element's width; k: how much larger */
export function attachGrip(el: HTMLElement, o: { accept: (e: MouseEvent) => boolean; change: (dx: number, dy: number, k: number) => void }): () => void {
  const pts = new Map<number, { x: number; y: number }>()
  let far = 0, sum = { dx: 0, dy: 0, k: 1 }, raf = 0
  // as often as the screen: every change dresses K1N0 again
  const tell = (dx: number, dy: number, k: number) => {
    sum = { dx: sum.dx + dx, dy: sum.dy + dy, k: sum.k * k }
    raf ||= requestAnimationFrame(() => { raf = 0; const s = sum; sum = { dx: 0, dy: 0, k: 1 }; o.change(s.dx, s.dy, s.k) })
  }
  const two = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } }
  const down = (e: PointerEvent) => {
    if (pts.size >= 2 || (!pts.size && !o.accept(e))) return
    if (!pts.size) far = 0
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { el.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
  }
  const move = (e: PointerEvent) => {
    const p = pts.get(e.pointerId), w = el.clientWidth || 1
    if (!p) return
    const was = pts.size === 2 ? two() : null, dx = e.clientX - p.x, dy = e.clientY - p.y
    far += Math.hypot(dx, dy)
    if (!was && far < 4) return // a tap is not a move
    p.x = e.clientX; p.y = e.clientY
    if (was) { const now = two(); tell((now.x - was.x) / w, (now.y - was.y) / w, was.d > 8 ? now.d / was.d : 1) } else tell(dx / w, dy / w, 1)
  }
  const up = (e: PointerEvent) => { pts.delete(e.pointerId) }
  const wheel = (e: WheelEvent) => { if (!o.accept(e)) return; e.preventDefault(); tell(0, 0, Math.exp(-e.deltaY * 0.0012)) }
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  el.addEventListener('wheel', wheel, { passive: false })
  return () => {
    cancelAnimationFrame(raf)
    el.removeEventListener('pointerdown', down)
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    el.removeEventListener('wheel', wheel)
  }
}
