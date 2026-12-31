'use client'
// K MASK: K1N0 worn on the visitor's face, live, through the front camera. One tap puts it on, one tap changes
// it. Everything happens on this device: the camera's picture is shown under the mask and goes nowhere else.
// Without a camera the mask can be worn on a photo, or just turned by hand.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { downloadBlob } from '@/lib/lab/export'
import type { MaskStage } from '@/lib/lab/mask/mask3d'
import { findFace, isBlack, loadTracker } from '@/lib/lab/mask/track'
import { codeOf, colourOf, fromCode, ORIGINAL, randomVariation, words, type Variation } from '@/lib/lab/mask/variation'
import { FINISHES } from '@/lib/lab/onchain'
import { HIDDEN, refuse, videoSupport } from '@/lib/lab/video'
import { useReducedMotion } from './KArt'
import { Zt } from './Zt'

type Tracker = Awaited<ReturnType<typeof loadTracker>>
type Mode = 'idle' | 'asking' | 'live' | 'photo'
interface Shot { blob: Blob; url: string; kind: 'photo' | 'clip'; ext: string }
const CLIP = 5 // seconds
const LINK = 'https://k1n0.art/mask'
const TEXT = 'I put on K1N0. Your turn:'

const NO_FINDER = 'The part that finds faces did not arrive.'

const why = (e: unknown): string => {
  const n = e instanceof Error ? e.name : ''
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'The camera was not allowed. Press the button to try again. If the browser does not ask, allow the camera for k1n0.art in its settings, or open this page in Chrome or Safari.'
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No camera was found here. Wear the mask on a photo instead.'
  if (n === 'NoCameraHere') return 'The browser of this app cannot open the camera. Open k1n0.art/mask in Safari or Chrome, or wear the mask on a photo.'
  if (n === 'NotReadableError' || n === 'AbortError') return 'Another app is using the camera. Close it and try again.'
  return 'The camera could not start. Try again, or wear the mask on a photo.'
}

export default function MaskView() {
  const canvas = useRef<HTMLCanvasElement>(null), under = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null), file = useRef<HTMLInputElement>(null), sheet = useRef<HTMLDialogElement>(null), main = useRef<HTMLButtonElement>(null), head = useRef<HTMLElement>(null), dock = useRef<HTMLDivElement>(null)
  const stage = useRef<MaskStage | null>(null), stream = useRef<MediaStream | null>(null), gone = useRef(false), asked = useRef(0)
  const finder = useRef<{ find: typeof findFace; tracker: Tracker } | null>(null)
  const asleep = useRef<{ back: boolean } | null>(null) // the camera was on when the page went out of sight
  const reduced = useReducedMotion()
  const [mode, setMode] = useState<Mode>('idle')
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false)
  const [v, setV] = useState<Variation>(ORIGINAL)
  const [hint, setHint] = useState(''), [error, setError] = useState(''), [said, setSaid] = useState('')
  const [rear, setRear] = useState(false), [cams, setCams] = useState(1)
  const [left, setLeft] = useState(0) // seconds of the clip still to record
  const [shot, setShot] = useState<Shot | null>(null)
  const [canClip, setCanClip] = useState(false), [canShare, setCanShare] = useState(false)
  const live = useRef({ mode, frozen: false, rear: false }); live.current.mode = mode; live.current.frozen = !!shot; live.current.rear = rear

  // ── the camera ──
  const stop = useCallback(() => {
    asked.current++
    stream.current?.getTracks().forEach(t => t.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
  }, [])
  /** The part that finds faces: about 7 MB once, asked for as soon as the page opens */
  const getFinder = useCallback(async () => {
    if (finder.current) return
    try { const tracker = await loadTracker(); finder.current = { find: findFace, tracker } } catch { if (!gone.current) setError(`${NO_FINDER} Check your connection, then turn the camera on again.`) }
  }, [])
  const start = useCallback(async (back = false) => {
    setError('')
    if (live.current.mode !== 'live') { setMode('asking'); setHint('') } // changing camera keeps the buttons where they are
    asleep.current = null
    stop()
    const mine = asked.current
    void getFinder()
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCameraHere' })
      // 4:3 is the whole of a phone's sensor: the widest view, with room for the mask around the head
      const want: MediaTrackConstraints = { facingMode: back ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } }
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: want })
      const el = video.current
      if (gone.current || mine !== asked.current || !el) { s.getTracks().forEach(t => t.stop()); return }
      if (document.hidden) { s.getTracks().forEach(t => t.stop()); asleep.current = { back }; return } // the visitor left meanwhile: on again when they come back
      stream.current = s
      el.srcObject = s
      await el.play()
      if (mine !== asked.current) return
      const facing = s.getVideoTracks()[0]?.getSettings().facingMode
      stage.current?.setSource({ el, w: el.videoWidth || 1280, h: el.videoHeight || 720, mirror: facing ? facing !== 'environment' : !back })
      s.getVideoTracks()[0]?.addEventListener('ended', () => { if (stream.current === s) { stop(); stage.current?.setSource(null); setMode('idle'); setError('The camera was turned off.') } })
      if (!back) { // some phones open the front camera already enlarged: back to all it can see
        const t = s.getVideoTracks()[0], least = (t?.getCapabilities?.() as { zoom?: { min?: number } } | undefined)?.zoom?.min, now = (t?.getSettings() as { zoom?: number } | undefined)?.zoom
        if (least && now && now > least) t.applyConstraints({ ...want, advanced: [{ zoom: least } as MediaTrackConstraintSet] }).catch(() => undefined)
      }
      setRear(back); setMode('live')
      navigator.mediaDevices.enumerateDevices().then(d => setCams(d.filter(x => x.kind === 'videoinput').length), () => undefined)
    } catch (e) {
      if (gone.current || mine !== asked.current) return
      stop(); stage.current?.setSource(null); setMode('idle'); setError(why(e))
    }
  }, [stop, getFinder])
  const off = () => { stop(); stage.current?.setSource(null); setMode('idle'); setHint(''); setTimeout(() => main.current?.focus(), 0) }
  // the button just pressed gives its place to another one: the keyboard goes with it
  const pressed = useRef(false) // not when the camera opened by itself
  useEffect(() => { if (mode === 'live' && pressed.current && document.activeElement === document.body) main.current?.focus({ preventScroll: true }) }, [mode])

  // ── drawing ──
  useEffect(() => {
    gone.current = false
    const el = canvas.current, below = under.current
    if (!el || !below) return
    // This page may use the camera, the others may not (next.config.mjs). Coming here from another page of the
    // Lab the browser still follows that page's rule: once, load this one for real.
    const rule = (document as { featurePolicy?: { allowsFeature(f: string): boolean } }).featurePolicy
    try { if (rule && !rule.allowsFeature('camera') && !sessionStorage.getItem('klab:mask:fresh')) { sessionStorage.setItem('klab:mask:fresh', '1'); location.reload(); return } sessionStorage.removeItem('klab:mask:fresh') } catch { /* private mode */ }

    let raf = 0, alive = true, ro: ResizeObserver | null = null, last = performance.now(), lastFrame = -1, slow = 0, looks = 0, black = 0
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); stop(); setMode('idle'); setHint(''); setFailed(true) }
    el.addEventListener('webglcontextlost', lost)
    import('@/lib/lab/mask/mask3d').then(({ MaskStage }) => {
      if (!alive) return
      const s = new MaskStage(el, matchMedia('(prefers-reduced-motion: reduce)').matches, below)
      stage.current = s
      const first = fromCode(new URLSearchParams(location.search).get('m'))
      if (first) { setV(first); s.wear(first) }
      // before the camera the whole mask is seen, in what the title and the buttons leave free
      const room = () => {
        const a = el.getBoundingClientRect(), t = head.current?.getBoundingClientRect(), d = dock.current?.getBoundingClientRect()
        if (!a.width || !t || !d || live.current.mode === 'live' || live.current.mode === 'photo') return
        const aside = d.left > a.left + a.width * 0.4 // a phone lying down: the buttons are at the right
        const top = (a.width > 1000 ? 96 : t.bottom - a.top + 12), right = aside ? d.left - a.left : a.width, low = aside ? a.height - 8 : Math.min(a.height, d.top - a.top) - 10
        s.within(0, top / a.height, right / a.width, (low - top) / a.height)
      }
      const fit = () => { const k = Math.min(devicePixelRatio || 1, 1080 / Math.min(el.clientWidth, el.clientHeight) || 1, 2); if (el.clientWidth) s.resize(2 * Math.round(el.clientWidth * k / 2), 2 * Math.round(el.clientHeight * k / 2)); /* even: an MP4 wants it */ room() }
      fit(); ro = new ResizeObserver(fit); ro.observe(el); if (dock.current) ro.observe(dock.current)
      let shown = ''
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame)
        const dt = Math.min(0.05, (now - last) / 1000), L = live.current
        last = now
        if (document.hidden || L.frozen) return
        const cam = video.current
        if (L.mode === 'live' && cam && cam.readyState >= 2) {
          if (cam.currentTime !== lastFrame) { // a new picture: find the face in it
            lastFrame = cam.currentTime
            let face: number[] | null = null
            const F = finder.current
            if (F && slow-- <= 0) {
              const t = performance.now()
              try { face = F.find(F.tracker, cam) } catch { /* one picture less */ }
              if (++looks % 20 === 0) black = isBlack() ? black + 1 : 0
              slow = performance.now() - t > 30 ? 1 : 0 // a slow phone looks for the face every other picture
            }
            s.update(face, cam.videoWidth, cam.videoHeight)
          }
          const h = black > 1 ? 'The camera sends only black. Is it covered, or switched off in the phone’s settings?' : s.found ? (s.close ? 'Move back a little' : '') : finder.current ? 'Look at the camera' : 'Getting your mask ready…'
          if (h !== shown) { shown = h; setHint(h) }
        } else { shown = ''; black = 0 }
        s.render(dt)
      }
      raf = requestAnimationFrame(frame)
      setReady(true)
      // on at once: the browser asks, the visitor says yes and sees themselves. Not asked again to who said no
      const open = () => { if (alive && !document.hidden && live.current.mode === 'idle') void start() }
      const known = navigator.permissions?.query({ name: 'camera' as PermissionName })
      if (known) known.then(p => { if (p.state !== 'denied') open() }, open); else open()
    }).catch(() => { if (alive) setFailed(true) })
    setCanClip(!!videoSupport())
    try { setCanShare(!!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.jpg', { type: 'image/jpeg' })] })) } catch { /* no */ }
    // out of sight the camera goes off for real, and comes back with the page
    const seen = () => {
      if (document.hidden) { if (stream.current) { asleep.current = { back: live.current.rear }; stop() } } else if (asleep.current && !live.current.frozen) void start(asleep.current.back)
    }
    document.addEventListener('visibilitychange', seen)
    return () => { document.removeEventListener('visibilitychange', seen); alive = false; gone.current = true; cancelAnimationFrame(raf); ro?.disconnect(); el.removeEventListener('webglcontextlost', lost); stop(); stage.current?.dispose(); stage.current = null }
  }, [start, stop, getFinder])

  // ── on a photo ──
  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    setError(''); setHint('Looking for the face…')
    const mine = ++asked.current // the camera, if it is asked for meanwhile, wins
    try {
      const pic = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(pic.width, pic.height)), c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(pic.width * k)); c.height = Math.max(1, Math.round(pic.height * k))
      c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height); pic.close()
      const tr = await loadTracker().catch(() => { throw new Error(NO_FINDER) })
      if (gone.current || !stage.current || mine !== asked.current) return
      stop()
      stage.current.setSource({ el: c, w: c.width, h: c.height, mirror: false })
      let face: number[] | null = null
      for (let i = 0; i < 5; i++) face = findFace(tr, c) ?? face // it settles on the face in a few looks
      stage.current.update(face, c.width, c.height, true)
      setMode('photo')
      setHint(face ? '' : 'No face found in this photo. Try one where it looks at the camera.')
    } catch (e) { if (!gone.current && mine === asked.current) { setHint(''); if (live.current.mode === 'asking') setMode('idle'); setError(e instanceof Error && e.message === NO_FINDER ? `${NO_FINDER} Check your connection, then choose the photo again.` : 'This photo could not be read. Try another one.') } }
  }

  // ── variations ──
  const wear = (n: Variation) => {
    setV(n); setSaid(words(n)); stage.current?.wear(n, true)
    history.replaceState(history.state, '', `${location.pathname}?m=${codeOf(n)}`)
  }

  // ── photo, clip, sharing ──
  // the browser's own dialog: what is behind it cannot be reached, and Escape closes it
  useEffect(() => { const d = sheet.current; if (shot && d && !d.open) d.showModal(); return () => { if (shot) URL.revokeObjectURL(shot.url) } }, [shot])
  const photo = async () => {
    setError('')
    try { const blob = await stage.current!.photo(); setNote(''); setShot({ blob, url: URL.createObjectURL(blob), kind: 'photo', ext: 'jpg' }) } catch { setError('The photo could not be taken. Try again.') }
  }
  const clip = async () => {
    const el = under.current, s = stage.current, how = videoSupport()
    if (!el || !s || !how || left) return
    const media = el.captureStream(30), parts: Blob[] = [], mine = asked.current
    let cut = false
    setError('')
    const hid = () => { if (document.hidden) cut = true }
    document.addEventListener('visibilitychange', hid)
    setSaid(`Recording ${CLIP} seconds`)
    try {
      const rec = new MediaRecorder(media, { mimeType: how.mime, videoBitsPerSecond: 8_000_000 })
      rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
      const done = new Promise<void>(ok => { rec.onstop = () => ok(); rec.onerror = () => { parts.length = 0; ok() } }) // cut halfway: nothing to keep
      s.recording = true
      rec.start(250)
      for (let i = CLIP; i > 0 && !gone.current && mine === asked.current; i--) { setLeft(i); await new Promise(ok => setTimeout(ok, 1000)) }
      if (rec.state !== 'inactive') rec.stop()
      await done
      if (cut && !gone.current) { // the page was left: said when the visitor is back, after the camera has cleared the old message
        if (document.hidden) await new Promise<void>(ok => document.addEventListener('visibilitychange', () => ok(), { once: true }))
        await new Promise(ok => setTimeout(ok, 0))
        if (!gone.current) setError(HIDDEN)
        return
      }
      if (gone.current || mine !== asked.current) return // the camera was turned off: the clip goes with it
      if (!parts.length) { refuse(how.mime); throw new Error() } // the next clip in another format
      const blob = new Blob(parts, { type: how.mime.split(';')[0] })
      setNote(''); setShot({ blob, url: URL.createObjectURL(blob), kind: 'clip', ext: how.ext })
    } catch { if (!gone.current) setError('The clip could not be recorded. Try a photo.') } finally { document.removeEventListener('visibilitychange', hid); s.endClip(); media.getTracks().forEach(t => t.stop()); if (!gone.current) setLeft(0) }
  }
  const again = () => { sheet.current?.close(); setShot(null); if (asleep.current) void start(asleep.current.back) }
  const [note, setNote] = useState('')
  const link = `${LINK}?m=${codeOf(v)}`, name = `k1n0-mask-${codeOf(v)}`
  const share = async () => {
    if (!shot) return
    try { await navigator.share({ files: [new File([shot.blob], `${name}.${shot.ext}`, { type: shot.blob.type })], text: `${TEXT} ${link}` }) } catch (e) { if (!(e instanceof Error && e.name === 'AbortError')) setNote('Sharing did not open. Save it, then add it to your post.') }
  }
  const save = () => { if (shot) { downloadBlob(shot.blob, `${name}.${shot.ext}`, true); setNote('Saved.') } }
  const copy = async () => { try { await navigator.clipboard.writeText(link); setNote('Link copied: it opens this mask.') } catch { setNote(link) } }

  // ── turning it by hand ──
  const hand = useRef<{ x: number; y: number } | null>(null)
  const key = (e: RKeyboardEvent) => { const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (d && mode === 'idle') { e.preventDefault(); stage.current?.turn(d[0], d[1]) } }
  const move = (e: RPointerEvent) => { const h = hand.current; if (!h) return; stage.current?.turn(e.clientX - h.x, e.clientY - h.y); hand.current = { x: e.clientX, y: e.clientY } }

  const on = mode === 'live' || mode === 'photo'
  return (
    <section className="mk" data-mode={mode} aria-labelledby="mk-title">
      {/* no recording of the page may include what the camera shows */}
      <div className="mk-stage" data-clarity-mask="true">
        <video ref={video} className="mk-video" playsInline muted aria-hidden="true" tabIndex={-1} />
        <canvas ref={under} className="mk-under" aria-hidden="true" />
        <canvas ref={canvas} className="mk-canvas" data-ready={ready || undefined} role="img" tabIndex={mode === 'idle' ? 0 : -1} onKeyDown={key} aria-label={on ? `You, wearing the K1N0 mask. ${words(v)}` : `The K1N0 mask in 3D. ${words(v)}. Arrow keys turn it.`}
          onPointerDown={e => { if (mode === 'idle') { hand.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) } }} onPointerMove={move} onPointerUp={() => { hand.current = null }} onPointerCancel={() => { hand.current = null }} />
        {failed && <div className="mk-fail" role="alert"><p>The 3D stopped, or this browser has none.</p><button type="button" className="lab-btn" onClick={() => location.reload()}>Reload</button></div>}
        {left > 0 && <p className="mk-rec" aria-hidden="true">{left}</p>}
        <p className="mk-hint" role="status">{hint}</p>
      </div>

      <header ref={head} className="mk-head">
        <span className="lab-label">T.05</span>
        <h1 id="mk-title" className="mk-title">K MASK</h1>
        {!on && <p className="mk-lede"><Zt>Turn on the camera and see yourself in K1N0.</Zt></p>}
      </header>
      {on && <button type="button" className="mk-off" onClick={off} aria-label={mode === 'live' ? 'Turn off the camera' : 'Close the photo'}>{mode === 'live' ? 'Turn off' : 'Close'}</button>}

      <div ref={dock} className="mk-dock">
        {error && <p className="mk-error" role="alert">{error}</p>}
        <p className="mk-now" aria-hidden="true"><span>{v.c.map((c, i) => <i key={i} style={{ background: colourOf(c) }} />)}</span>{FINISHES[v.fin]}</p>
        {!on ? (
          <>
            <button ref={main} type="button" className="lab-btn lab-btn--primary mk-go" disabled={failed || !ready || mode === 'asking'} onClick={() => { pressed.current = true; void start() }}>{mode === 'asking' ? 'Allow the camera…' : 'Turn on the camera'}</button>
            <div className="mk-row">
              <button type="button" className="lab-btn" disabled={failed || !ready} onClick={() => wear(randomVariation(v))}>Random</button>
              <button type="button" className="lab-btn" disabled={failed || !ready} onClick={() => file.current?.click()}>Use a photo</button>
            </div>
            <p className="mk-note">Nothing is sent or kept: your camera and your photos never leave this device.</p>
          </>
        ) : (
          <>
            <button ref={main} type="button" className="lab-btn lab-btn--primary mk-go" disabled={left > 0} onClick={() => wear(randomVariation(v))}>Random</button>
            <div className="mk-row">
              <button type="button" className="lab-btn" disabled={left > 0} onClick={() => void photo()}>Photo</button>
              {canClip && mode === 'live' && <button type="button" className="lab-btn" aria-disabled={left > 0} onClick={() => void clip()}>{left > 0 ? `Recording ${left}` : `Clip ${CLIP} s`}</button>}
              {mode === 'live' && cams > 1 && <button type="button" className="lab-btn" disabled={left > 0} onClick={() => void start(!rear)}>{rear ? 'Front camera' : 'Back camera'}</button>}
              {mode === 'photo' && <button type="button" className="lab-btn" onClick={() => file.current?.click()}>Another photo</button>}
            </div>
          </>
        )}
        <input ref={file} type="file" accept="image/*" hidden onChange={e => { void onPhoto(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      {shot && (
        <dialog ref={sheet} className="mk-sheet" aria-label={shot.kind === 'photo' ? 'Your photo' : 'Your clip'} onCancel={e => { e.preventDefault(); again() }}>
          <div className="mk-sheet__pic" data-clarity-mask="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shot.kind === 'photo' ? <img src={shot.url} alt="You, wearing the K1N0 mask" /> : <video src={shot.url} controls autoPlay={!reduced} loop muted playsInline aria-label="Your clip with the K1N0 mask" />}
          </div>
          <div className="mk-sheet__do">
            {canShare && <button type="button" className="lab-btn lab-btn--primary mk-go" onClick={() => void share()}>Share</button>}
            <div className="mk-row mk-row--sheet">
              <a className={`lab-btn${canShare ? '' : ' lab-btn--primary'}`} target="_blank" rel="noopener noreferrer" onClick={save} href={`https://x.com/intent/post?text=${encodeURIComponent(TEXT)}&url=${encodeURIComponent(link)}`}>Post on X<span className="lab-sr"> (saves it and opens X in a new tab)</span></a>
              <button type="button" className="lab-btn" onClick={save}>Save</button>
              <button type="button" className="lab-btn" onClick={() => void copy()}>Copy link</button>
              <button type="button" className="lab-btn" onClick={again}>Again</button>
            </div>
            <p className="mk-said" role="status">{note}</p>
            <p className="mk-note">{canShare ? 'Share opens your apps, X included, with the picture ready.' : 'Post on X saves the file and opens a post: add the file to it.'}</p>
          </div>
        </dialog>
      )}
      <p className="lab-sr" role="status">{said}</p>
    </section>
  )
}
