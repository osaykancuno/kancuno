'use client'
// T.06 Image Wrap: the visitor's own work and K1N0, one way at a time. K1N0 wears a picture, or stands in front of it
// (for photographers: whole, as it came), or wears five pictures, or has a word on each of its seven blocks. Its three
// colours always stay: a picture dresses the X and the other four blocks. A short video can take
// the place of a picture. Every file stays in this browser; the design carries a light copy, so every tool sees it.
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { wake } from '@/lib/lab/audio'
import { useLab } from '@/lib/lab/store'
import { canvasToBlob, downloadBlob, exportGlb, exportJson, renderFrame, roomSide, slug, smallDevice } from '@/lib/lab/export'
import { allow, CLIP_ACCEPT, CLIP_MAX, clipNow, findClip, forgetClip, isClip, takeClip } from '@/lib/lab/clip'
import { askAgain, fullSide, holdFull, IMAGE_ACCEPT, IMAGE_DEFAULT, KS_MAX, KS_MIN, lightCopy, loadImage, openWhole, signOf, type KImage } from '@/lib/lab/image'
import { forget, keep } from '@/lib/lab/kept'
import { FRAME, isHome, sevenDefault } from '@/lib/lab/seven'
import { videoSupport } from '@/lib/lab/video'
import { clipOf, defaultDesign, frameOf, moves, roomOf, wrapped, type KDesign, type Wrapped } from '@/lib/lab/design'
import { BODY_BOX3D, S } from '@/lib/lab/layout3d'
import { CAM_DEFAULT, isDefaultCam } from '@/lib/lab/orbit'
import { KPreview, stageOf, useReducedMotion } from './KArt'
import { Group, PhoneTabs, Range, Section, Seg } from './controls'
import Framing, { regionOf } from './wrap/Framing'
import ZoomPill from './wrap/ZoomPill'
import { MintPanel } from './MintDialog'
import Views from './Views'
import { Zt } from './Zt'

const SevenPanel = dynamic(() => import('./wrap/SevenPanel'), { loading: () => <div className="lab-panel lab-section" style={{ minHeight: 420 }} /> })

type Mode = NonNullable<Wrapped>
const MODES: { value: Mode; slug: string; label: string; says: string }[] = [
  { value: 'on', slug: 'on', label: 'On K1N0', says: 'Your picture or a short video on the X and four blocks. The three colours of K1N0 stay.' },
  { value: 'back', slug: 'behind', label: 'Behind', says: 'Your picture or video, whole and untouched. K1N0 stands in front of it.' },
  { value: 'pics', slug: 'five', label: 'Five', says: 'Five pictures: four blocks and the X. The three colours of K1N0 stay.' },
  { value: 'words', slug: 'words', label: 'Words', says: 'Seven words, one for each block of the head.' },
]
const TARGETS = [
  { value: 'all', label: 'All' },
  { value: 'head', label: 'Blocks' },
  { value: 'body', label: 'The X' },
] as const
const MAPPINGS = [
  { value: 'print', label: 'Print' },
  { value: 'tile', label: 'Every block' },
] as const
const FITS = [
  { value: 'cover', label: 'Fill' },
  { value: 'contain', label: 'Whole' },
] as const
const PALETTES = [
  { value: 'off', label: 'Original' },
  { value: 'brand', label: 'Lab colours' },
  { value: 'duo', label: 'Duotone' },
] as const
// where a photographer would put a subject: the centre and the four crossings of the thirds
const SPOTS: { label: string; name: string; x: number; y: number }[] = [
  { label: '↖', name: 'Upper left third', x: 1 / 3, y: 1 / 3 }, { label: '↗', name: 'Upper right third', x: 2 / 3, y: 1 / 3 },
  { label: '●', name: 'Centre', x: 0.5, y: 0.5 },
  { label: '↙', name: 'Lower left third', x: 1 / 3, y: 2 / 3 }, { label: '↘', name: 'Lower right third', x: 2 / 3, y: 2 / 3 },
]
// or out of the way: whole, in a corner, at the size it has (small, it is a signature). What K1N0 fills of its square, seen from above
const CORNERS: { label: string; name: string; x: 0 | 1; y: 0 | 1 }[] = [
  { label: '↖', name: 'Top left corner', x: 0, y: 0 }, { label: '↗', name: 'Top right corner', x: 1, y: 0 },
  { label: '↙', name: 'Bottom left corner', x: 0, y: 1 }, { label: '↘', name: 'Bottom right corner', x: 1, y: 1 },
]
const inCorner = (im: KImage, c: { x: 0 | 1; y: 0 | 1 }) => {
  const a = im.w / im.h, wide = Math.max(1, a), tall = Math.max(1, 1 / a), n = (v: number) => Math.round(Math.min(0.5, v) * 1000) / 1000
  const x = n((0.04 + 0.25 * im.ks) / wide), y = n((0.04 + 0.34 * im.ks) / tall)
  return { kx: c.x ? 1 - x : x, ky: c.y ? 1 - y : y }
}

/** is the figure the K1N0 everybody starts from? */
const isOriginal = (d: KDesign) => {
  const o = defaultDesign()
  return JSON.stringify([d.body, d.head, d.look ?? null, d.art ?? null, d.stuff ?? null, d.anim.loops]) === JSON.stringify([o.body, o.head, o.look ?? null, null, null, []])
}

export default function ImageWrap() {
  const { design: d, set, swap, undo, redo, canUndo, canRedo, ready } = useLab()
  const img = d.img
  const shown = wrapped(d)
  const [asked, setAsked] = useState<Mode | null>(null) // the side chosen here, also before there is anything to show in it
  const mode: Mode = asked ?? shown ?? 'on'
  const one = mode === 'on' || mode === 'back' // these two share one picture
  const file = useRef<HTMLInputElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const pickRef = useRef<HTMLButtonElement>(null), barRef = useRef<HTMLButtonElement>(null), videoRef = useRef<HTMLButtonElement>(null)
  const focusOn = (r: React.RefObject<HTMLButtonElement | null>) => setTimeout(() => r.current?.focus({ preventScroll: true }), 30) // the button just used is gone: the keyboard goes to what took its place
  const [tab, setTab] = useState<'place' | 'colour' | 'save'>('place') // phones: one group of controls at a time
  const [busy, setBusy] = useState<'' | 'work' | 'video'>('')
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [onStage, setOnStage] = useState(false) // a picture answers next to K1N0, an export next to its buttons
  const [over, setOver] = useState(false)
  const [hand, setHand] = useState<'move' | 'turn'>('move') // what a drag does: it moves the picture (or K1N0 in front of it), or turns K1N0
  const [block, setBlock] = useState(0) // Five: the place being looked after
  const [size, setSize] = useState<{ w: number; h: number } | null>(null) // behind: how large it is saved
  const [canVideo, setCanVideo] = useState(false)
  const [withSound, setWithSound] = useState(true)
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(true)
  const [clipLong, setClipLong] = useState(0) // seconds; 0: the video is not in this browser, -1: being looked for
  const abort = useRef<AbortController | null>(null)

  useEffect(() => { setCanVideo(!!videoSupport()) }, [])
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => { setPlaying(!reduced) }, [reduced])
  // a link can open one side: /wrap?mode=behind. The design this browser kept is turned to it once it has been read,
  // and it is not a step of Undo
  const linked = useRef<Mode | null>(null)
  useEffect(() => {
    linked.current = MODES.find(x => x.slug === new URLSearchParams(location.search).get('mode'))?.value ?? null
    if (linked.current) setAsked(linked.current)
  }, [])
  // Undo, or a design opened elsewhere, may bring another side back
  const was = useRef(shown)
  useEffect(() => { if (shown !== was.current) { was.current = shown; if (shown && !linked.current) setAsked(shown) } }, [shown])
  useEffect(() => {
    const m = linked.current
    if (!ready || !m) return
    linked.current = null
    swap(x => turnTo(x, m))
  }, [ready, swap])

  const patch = (o: Partial<KImage>, key?: string) =>
    set(x => (x.img ? { ...x, img: { ...x.img, ...o } } : x), key)

  const choose = (m: Mode) => {
    setAsked(m)
    setStatus(''); setError('')
    setTab('place')
    history.replaceState(history.state, '', location.pathname + (m === 'on' ? '' : `?mode=${MODES.find(x => x.value === m)!.slug}`))
    if (turnTo(d, m) !== d) set(x => turnTo(x, m)) // nothing to turn: no step to undo
  }

  const clip = clipOf({ ...d, view: '3d', form: 'vector' })
  useEffect(() => {
    if (!clip) { setClipLong(0); return }
    let alive = true
    setClipLong(-1)
    void findClip(clip).then(c => { if (alive) setClipLong(c ? c.length : 0) })
    return () => { alive = false }
  }, [clip])

  const room = roomOf({ ...d, view: '3d' })
  const roomSrc = room?.src
  useEffect(() => {
    if (!roomSrc) { setSize(null); return }
    let alive = true
    void roomSide({ ...d, view: '3d' }).then(n => { if (alive) setSize(frameOf({ ...d, view: '3d' }, n)) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomSrc, clip])

  const take = useCallback(async (blob: File | Blob | null | undefined, name = 'image', to?: Mode) => {
    if (!blob) return
    setOnStage(true)
    setError('')
    setBusy('work')
    setStatus(`Reading ${name}…`)
    const held = !!pickRef.current && document.activeElement === pickRef.current
    try {
      const video = isClip(blob)
      const got = video ? await takeClip(blob) : null
      const pic = got ? null : await openWhole(blob, fullSide())
      const whole = got ? got.first : pic!.canvas
      const { src } = lightCopy(whole)
      await loadImage(src)
      if (!got) {
        holdFull(src, whole)
        askAgain(src)
        // after a reload it is still as large as it came: said only once it is kept (a full disk is not waited for)
        await Promise.race([keep('photo', signOf(src), blob).catch(() => undefined), new Promise(r => setTimeout(r, 2500))])
      }
      // the size of the file, not of its light copy: the picture leaves as large as it came
      const w = got?.clip.w ?? whole.width, h = got?.clip.h ?? whole.height
      set(x => {
        const back = to ? to === 'back' : !!x.img?.back
        const kept = x.img ? { target: x.img.target, mode: x.img.mode, ...(got ? {} : { palette: x.img.palette }), kx: x.img.kx, ky: x.img.ky, ks: x.img.ks, shade: x.img.shade, sun: x.img.sun } : {}
        // the picture needs the clay figure: vector form, 3D view
        const next: KImage = { ...IMAGE_DEFAULT, ...kept, back, src, w, h }
        if (got) { next.clip = got.clip.id; next.from = 0 }
        return { ...x, form: 'vector', view: '3d', img: next, seven: x.seven ? { ...x.seven, on: null } : null }
      })
      setStatus(got
        ? `Video: ${got.clip.w} × ${got.clip.h}, ${got.clip.length.toFixed(1)} s. It stays in this browser.`
        : pic!.w > w ? `Picture: ${pic!.w} × ${pic!.h} px, used at ${w} × ${h}: the most ${smallDevice() ? 'a phone' : 'this page'} can hold. It stays in this browser.` : `Picture: ${w} × ${h} px. It stays in this browser.`)
      if (held) focusOn(barRef)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be used.')
      setStatus('')
    } finally {
      setBusy('')
    }
  }, [set])

  const sevenTake = useRef<((files: File[]) => void) | null>(null) // Five fills its own places
  const give = useCallback((files: File[]) => {
    if (!files.length || busy) return
    if (mode === 'pics' && sevenTake.current) sevenTake.current(files)
    else void take(files[0], files[0].name, mode === 'back' ? 'back' : 'on')
  }, [mode, take, busy])

  // Paste an image from the clipboard anywhere on the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target
      if (el instanceof Element && el.matches('textarea, input:not([type=range], [type=checkbox], [type=radio])')) return
      const item = [...(e.clipboardData?.items ?? [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))
      const f = item?.getAsFile()
      if (!f || mode === 'words') return
      e.preventDefault()
      give([f])
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [give, mode])

  const guard = async (label: string, run: () => Promise<void>, kind: 'work' | 'video' = 'work') => {
    if (busy) return
    setOnStage(false)
    setBusy(kind)
    setProgress(0)
    setError('')
    setStatus(`${label}…`)
    try { await run() } catch (e) {
      setStatus(e instanceof Error && e.name === 'AbortError' ? 'Cancelled.' : '')
      if (!(e instanceof Error && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Export failed.')
    } finally { setBusy(''); abort.current = null }
  }

  const pictured: KDesign = d.view === '3d' && d.form === 'vector' ? d : { ...d, view: '3d', form: 'vector' }
  const empty = one ? !img : false
  // the picture K1N0 wears, carried and sized on K1N0 itself: the whole one, or the one of the chosen block
  const own = mode === 'pics' && d.seven?.pics[block] ? d.seven.frames[block] : null
  const worn = mode === 'on' && img ? { x: img.x, y: img.y, zoom: img.zoom } : own
  const wear = (o: Partial<{ x: number; y: number; zoom: number }>, key = 'iw-grip') => (own
    ? set(x => (x.seven ? { ...x, seven: { ...x.seven, frames: x.seven.frames.map((f, i) => (i === block ? { ...f, ...o } : f)) } } : x), `${key}-${block}`)
    : patch(o, key))
  const latest = useRef({ worn, wear })
  latest.current = { worn, wear }
  const grip = (dx: number, dy: number, k: number) => {
    const { worn: w, wear: put } = latest.current
    if (!w) return
    // from the screen to the top of the blocks, however K1N0 is turned; 7.886: what the stage shows, in blocks
    const a = (d.cam.yaw * Math.PI) / 180, tall = dy / Math.max(0.4, Math.sin((d.cam.pitch * Math.PI) / 180)), see = (2 * 7.886) / (d.cam.zoom || 1)
    const r = own ? (block === 4 ? BODY_BOX3D : null) : img?.mode === 'print' ? regionOf(img) : null, wide = r ? r.w / S : 1, deep = r ? r.h / S : 1
    const n = (v: number, m: number, M: number) => Math.round(Math.min(M, Math.max(m, v)) * 1000) / 1000
    const to = {
      x: n(w.x + ((dx * Math.cos(a) + tall * Math.sin(a)) * see) / wide, -1.5, 1.5),
      y: n(w.y + ((tall * Math.cos(a) - dx * Math.sin(a)) * see) / deep, -1.5, 1.5),
      zoom: n(w.zoom * k, 0.3, 5),
    }
    if (to.x !== w.x || to.y !== w.y || to.zoom !== w.zoom) put(to) // against a limit nothing changes: no step to undo
  }
  const home = !worn || (isHome(worn) && (!!own || !img?.rot))
  const picName = mode === 'back' ? 'photo' : mode === 'pics' ? 'five' : mode === 'words' ? 'words' : 'image'
  const clipHere = !!clip && clipLong > 0
  const lively = clipHere || moves(pictured) // it can be stopped, and under reduced motion it waits to be started
  const from = img?.from ?? 0

  const savePicture = (type: 'image/png' | 'image/jpeg', figure = false) => guard(figure ? 'Rendering K1N0' : 'Rendering', async () => {
    const long = mode === 'back' ? await roomSide(pictured) : 2048
    const c = await renderFrame(pictured, 0, long, undefined, null, figure)
    const jpg = type === 'image/jpeg'
    const name = `${slug(d.name)}-${figure ? 'over' : picName}.${jpg ? 'jpg' : 'png'}`
    const { width, height } = c
    const blob = await canvasToBlob(c, type, jpg ? 0.95 : undefined)
    c.width = c.height = 1 // a large picture gives its memory back at once
    setStatus(`${jpg ? 'JPG' : 'PNG'} ${downloadBlob(blob, name)}: ${width} × ${height} px, ${(blob.size / 1e6).toFixed(1)} MB.`)
  })

  const saveVideo = () => guard('Preparing the video', async () => {
    allow(clip) // these two while the finger is on the page
    if (withSound) void wake()
    const ac = new AbortController()
    abort.current = ac
    const [{ secondsOf }, { soundOf }, { makeVideo }] = await Promise.all([import('@/lib/lab/record'), import('@/lib/lab/sound'), import('@/lib/lab/render-video')])
    const c = clip ? clipNow(clip) : null
    if (!c) throw new Error('The video is not in this browser any more. Choose it again.')
    const buffer = withSound ? await soundOf(c) : null // no sound in it: a silent video
    const seconds = secondsOf(pictured)
    let said = -1
    const out = await makeVideo(pictured, {
      seconds, sound: buffer ? { buffer, from } : null, stage: stage.current, signal: ac.signal,
      onProgress: p => { setProgress(p); const n = Math.floor(p * 4); if (n !== said) { said = n; setStatus(`Making the video… ${n * 25}%. Keep this page open.`) } },
    })
    setStatus(`Video ${downloadBlob(out.blob, `${slug(d.name)}-${picName}.${out.ext}`)}: ${out.w} × ${out.h}, ${seconds.toFixed(1)} s, ${(out.blob.size / 1e6).toFixed(1)} MB${withSound && !buffer ? ', silent: no sound in the clip, or a clip over three minutes' : ''}.`)
  }, 'video')

  const remove = () => {
    void forget('photo')
    forgetClip()
    setStatus('')
    set(x => ({ ...x, img: null }))
    focusOn(pickRef)
  }

  const tabs: { value: 'place' | 'colour' | 'save'; label: string }[] = mode === 'on' ? [{ value: 'place', label: 'Place' }, { value: 'colour', label: 'Colour' }, { value: 'save', label: 'Save' }]
    : mode === 'back' ? [{ value: 'place', label: 'Place' }, { value: 'colour', label: 'Light' }, { value: 'save', label: 'Save' }]
    : [{ value: 'place', label: mode === 'pics' ? 'Pictures' : 'Words' }, { value: 'save', label: 'Save' }]

  return (
    <div className="lab-tool lab-near iw">
      <header className="lab-tool__head">
        <span className="lab-label">T.06</span>
        <h1 className="lab-tool__title">Image Wrap</h1>
        <div className="lab-seg iw-modes" role="group" aria-label="Your work and K1N0">
          {MODES.map(m => <button key={m.value} type="button" aria-pressed={mode === m.value} onClick={() => { if (!busy) choose(m.value) }}>{m.label}</button>)}
        </div>
        <p className="lab-note">{MODES.find(m => m.value === mode)!.says}</p>
      </header>

      <div className="lab-tool__stagewrap">
        <div
          ref={stage}
          className="lab-stage iw-stage"
          {...stageOf(pictured)}
          data-over={over || undefined}
          onDragOver={e => { if (mode !== 'words' && [...e.dataTransfer.items].some(i => i.kind === 'file')) { e.preventDefault(); setOver(true) } }}
          onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); if (!busy && mode !== 'words') give([...e.dataTransfer.files]) }}
        >
          <KPreview
            design={pictured} uid="iw" animate paused={busy === 'video' || (lively && !playing)} forceMotion={lively && playing}
            onCam={c => set(x => ({ ...x, cam: c }), 'iw-hand')} // the same name: a pinch that turns and sizes is one step
            hand={hand} onSpot={s => patch(s, 'iw-hand')} onGrip={worn ? grip : null}
            label={room ? `${d.name} in front of your picture` : shown === 'on' ? `${d.name} wearing your picture` : shown ? `${d.name}, ${shown === 'pics' ? 'pictures on its black blocks and its X' : 'a word on each block of the head'}` : `${d.name}: add a picture`}
          />
          {worn && !busy && <ZoomPill zoom={worn.zoom} min={0.3} max={5} home={home} what={own ? 'this picture' : clip ? 'your video' : 'your picture'} onZoom={zoom => wear({ zoom }, 'iw-zoom')} onFit={() => (own ? wear({ ...FRAME }, 'iw-fit') : patch({ x: 0, y: 0, zoom: 1, rot: 0 }))} />}
          {over && <div className="iw-drop" aria-hidden="true">{mode === 'back' ? 'Drop it behind K1N0' : mode === 'pics' ? 'Drop up to five' : 'Drop to wrap K1N0'}</div>}
          {busy === 'video' && progress > 0 && <span className="lab-stage__note" aria-hidden="true">● REC</span>}
        </div>
        <div className="lab-bar iw-bar">
          {one && (
            <button ref={barRef} type="button" className="lab-btn lab-btn--sm lab-btn--primary" onClick={() => { if (!busy) file.current?.click() }} aria-disabled={!!busy || undefined}>
              {img ? 'Replace' : 'Choose a file'}
            </button>
          )}
          {(room || worn) && (
            <div className="lab-seg" role="group" aria-label="What a drag does">
              <button type="button" aria-pressed={hand === 'move'} onClick={() => setHand('move')}>{room ? 'Move' : 'Picture'}</button>
              <button type="button" aria-pressed={hand === 'turn'} onClick={() => setHand('turn')}>Turn</button>
            </div>
          )}
          {lively && <button type="button" className="lab-btn lab-btn--sm" onClick={() => setPlaying(p => !p)}>{playing ? 'Pause' : 'Play'}</button>}
          <button type="button" className="lab-btn lab-btn--sm" onClick={undo} disabled={!canUndo || !!busy}>Undo</button>
          <button type="button" className="lab-btn lab-btn--sm" onClick={redo} disabled={!canRedo || !!busy}>Redo</button>
          {!isDefaultCam(d.cam) && !room && (
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => set(x => ({ ...x, cam: { ...CAM_DEFAULT } }))}>Front view</button>
          )}
        </div>
        <p className="lab-note" style={{ textAlign: 'center' }}>
          <Zt>{room ? 'Drag to move or turn K1N0, scroll to size it.' : worn ? (hand === 'move' ? 'Drag your picture on K1N0 to place it, scroll or pinch to size it. Fit puts it back. Turn: a drag turns K1N0.' : 'Drag K1N0 to turn it, scroll to zoom. Picture: a drag moves your picture on it.') : mode === 'words' ? 'Drag K1N0 to turn it, scroll to zoom.' : 'Drop, paste or choose a file. Drag K1N0 to turn it, scroll to zoom.'}</Zt>
        </p>
        <p className="lab-status" role="status" style={{ textAlign: 'center' }}>{onStage ? status : ''}</p>
        {!empty && onStage && error && <p className="lab-error" role="alert" style={{ textAlign: 'center' }}>{error}</p>}
        <input
          ref={file}
          type="file"
          accept={`${IMAGE_ACCEPT},${CLIP_ACCEPT}`}
          hidden
          onChange={e => { give([...(e.target.files ?? [])]); e.target.value = '' }}
        />
        {!empty && <PhoneTabs value={tabs.some(t => t.value === tab) ? tab : 'place'} onChange={setTab} options={tabs} />}
      </div>

      <div className="lab-controls">
        {empty && (
          <Section title={mode === 'back' ? 'Your photograph' : 'Your picture'}>
            <button ref={pickRef} type="button" className="iw-pick" onClick={() => { if (!busy) file.current?.click() }} aria-disabled={!!busy || undefined}>
              <span className="iw-pick__big" aria-hidden="true">+</span>
              <span>Choose a picture or a short video</span>
              <span className="lab-note">PNG, JPG, WebP, GIF, AVIF, MP4 or MOV. Or drop it on K1N0, or paste it (Ctrl+V).</span>
            </button>
            {mode === 'back' && <p className="lab-note">For photographers, and for any work that must stay whole: no crop, no filter, and it is saved as large as it came. <Zt>K1N0 stands in front of it with its own shadow, in its original colours or in yours.</Zt></p>}
            <p className="lab-note">Your file stays in this browser: nothing is uploaded. Use work you own or may use.</p>
            {error && <p className="lab-error" role="alert">{error}</p>}
          </Section>
        )}

        {one && img && (
          <Group id="place" tab={tab}>
            <Section title={mode === 'back' ? 'K1N0 in the picture' : 'Placement'} aside={<button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={remove} disabled={!!busy}>Remove</button>}>
              {clip && clipLong === 0 && <p className="lab-note">The video is not in this browser any more: this is its first frame. Choose the video again to play and save it.</p>}
              {clipHere && clipLong > CLIP_MAX && (
                <Range label="Starts at" min={0} max={Math.max(0.5, Math.floor((clipLong - 1) * 2) / 2)} step={0.5} value={from} format={v => `${v.toFixed(1)} s`} onChange={v => patch({ from: v }, 'img-from')} />
              )}
              {clipHere && clipLong > CLIP_MAX && <p className="lab-note">{CLIP_MAX} seconds of the video are used, from there.</p>}
              {mode === 'back' ? (
                <>
                  <div className="lab-row">
                    <span className="lab-label">Thirds</span>
                    <div className="lab-seg" role="group" aria-label="K1N0 on the thirds of the picture">
                      {SPOTS.map(s => <button key={s.name} type="button" aria-label={s.name} title={s.name} aria-pressed={Math.abs(img.kx - s.x) < 0.005 && Math.abs(img.ky - s.y) < 0.005} onClick={() => patch({ kx: s.x, ky: s.y })}>{s.label}</button>)}
                    </div>
                  </div>
                  <div className="lab-row">
                    <span className="lab-label">Corner</span>
                    <div className="lab-seg" role="group" aria-label="K1N0 in a corner, out of the way">
                      {CORNERS.map(c => { const to = inCorner(img, c); return <button key={c.name} type="button" aria-label={c.name} title={c.name} aria-pressed={Math.abs(img.kx - to.kx) < 0.005 && Math.abs(img.ky - to.ky) < 0.005} onClick={() => patch(to)}>{c.label}</button> })}
                    </div>
                  </div>
                  <Range label="Size" min={KS_MIN} max={KS_MAX} step={0.01} value={img.ks} format={v => `${Math.round(v * 64)}%`} onChange={ks => patch({ ks }, 'img-ks')} />
                  <Range label="Move ←→" min={0} max={1} step={0.005} value={img.kx} format={v => `${Math.round(v * 100)}%`} onChange={kx => patch({ kx }, 'img-kx')} />
                  <Range label="Move ↑↓" min={0} max={1} step={0.005} value={img.ky} format={v => `${Math.round(v * 100)}%`} onChange={ky => patch({ ky }, 'img-ky')} />
                  <Views zoom={false} />
                  <p className="lab-note"><Zt>Drag K1N0 on your picture to keep clear of what matters in it; two fingers or the wheel size it. Turn: a drag turns it.</Zt></p>
                </>
              ) : (
                <>
                  <Framing img={img} colours={d.head.useFill ? Array<string>(7).fill(d.head.fill.a) : d.head.cubes} onPan={(x, y) => patch({ x, y }, 'img-pan')} onZoom={zoom => patch({ zoom }, 'img-zoom')} />
                  <Seg label="On" value={img.target} options={TARGETS} onChange={target => patch({ target })} />
                  <Seg label="Mapping" value={img.mode} options={MAPPINGS} onChange={m => patch({ mode: m })} />
                  <Seg label="Frame" value={img.fit} options={FITS} onChange={fit => patch({ fit })} />
                  <Range label="Zoom" min={0.3} max={5} step={0.01} value={img.zoom} format={v => `${Math.round(v * 100)}%`} onChange={zoom => patch({ zoom }, 'img-zoom')} />
                  <Range label="Move ←→" min={-1.5} max={1.5} step={0.01} value={img.x} format={v => v.toFixed(2)} onChange={x => patch({ x }, 'img-x')} />
                  <Range label="Move ↑↓" min={-1.5} max={1.5} step={0.01} value={img.y} format={v => v.toFixed(2)} onChange={y => patch({ y }, 'img-y')} />
                  <Range label="Rotate" min={-180} max={180} step={1} value={img.rot} format={v => `${Math.round(v)}°`} onChange={rot => patch({ rot }, 'img-rot')} />
                  <div className="lab-row">
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => patch({ rot: (((img.rot + 90 + 180) % 360) + 360) % 360 - 180 })}>Rotate 90°</button>
                    <button type="button" className="lab-btn lab-btn--sm" aria-disabled={home || undefined} onClick={() => { if (!home) patch({ x: 0, y: 0, zoom: 1, rot: 0 }) }}>Fit</button>
                  </div>
                  <Views />
                  <p className="lab-note">
                    {img.mode === 'print'
                      ? 'Print lays one picture across K1N0 seen from above, like a decal. Drag it and size it on K1N0, or on the frame above.'
                      : 'Every block wears the whole picture on each face.'}
                  </p>
                </>
              )}
            </Section>
          </Group>
        )}

        {mode === 'on' && img && (
          <Group id="colour" tab={tab}>
            <Section title="Colour">
              <Seg label="Palette" value={img.palette} options={PALETTES} onChange={palette => patch({ palette })} />
              <Range label="Brightness" min={-1} max={1} step={0.01} value={img.bright} format={v => `${Math.round(v * 100)}`} onChange={bright => patch({ bright }, 'img-b')} />
              <Range label="Contrast" min={-1} max={1} step={0.01} value={img.contrast} format={v => `${Math.round(v * 100)}`} onChange={contrast => patch({ contrast }, 'img-c')} />
              <Range label="Saturation" min={0} max={2} step={0.01} value={img.sat} format={v => `${Math.round(v * 100)}%`} onChange={sat => patch({ sat }, 'img-s')} />
              <p className="lab-note">Lab colours maps the picture to five K1N0 colours: ink, yellow, pink, purple and cream. Duotone uses the X colour and the centre square.</p>
            </Section>
          </Group>
        )}
        {mode === 'back' && img && (
          <Group id="colour" tab={tab}>
            <Section title="Light on K1N0">
              <Range label="Shadow" min={0} max={1} step={0.01} value={img.shade} onChange={shade => patch({ shade }, 'img-shade')} />
              <Range label="Light" min={-180} max={180} step={5} value={img.sun} format={v => `${Math.round(v)}°`} onChange={sun => patch({ sun }, 'img-sun')} />
              <p className="lab-note">Turn the light until the shadow falls as the others do in your picture. The picture itself is never touched.</p>
              <div className="lab-row">
                <button type="button" className="lab-btn lab-btn--sm" aria-disabled={isOriginal(d) || undefined} onClick={() => !isOriginal(d) && set(x => { const o = defaultDesign(); return { ...x, body: o.body, head: o.head, look: o.look, art: undefined, stuff: null, anim: { ...x.anim, loops: [] } } })}><Zt>Original K1N0</Zt></button>
              </div>
              <p className="lab-note"><Zt>The K1N0 here is the one in the Lab: give it other colours or a material in the K Editor, and it comes back here with them.</Zt></p>
            </Section>
          </Group>
        )}

        {(mode === 'pics' || mode === 'words') && (
          <Group id="place" tab={tab === 'save' ? 'save' : 'place'}>
            <SevenPanel kind={mode} at={block} onAt={setBlock} take={sevenTake} busy={!!busy} />
            <Section title="The view"><Views /></Section>
          </Group>
        )}

        {!empty && (
          <Group id="save" tab={tab}>
            <Section title="Export">
              <div className="lab-row iw-export">
                {clipHere && canVideo && <button ref={videoRef} type="button" className="lab-btn lab-btn--primary" aria-disabled={!!busy || undefined} onClick={saveVideo}>Video</button>}
                <button type="button" className={clipHere && canVideo ? 'lab-btn' : 'lab-btn lab-btn--primary'} aria-disabled={!!busy || undefined} onClick={() => savePicture('image/png')}>{mode === 'back' ? 'PNG' : 'PNG 2048'}</button>
                {mode === 'back' && <button type="button" className="lab-btn" aria-disabled={!!busy || undefined} onClick={() => savePicture('image/jpeg')}>JPG</button>}
                {mode === 'back' && <button type="button" className="lab-btn" aria-disabled={!!busy || undefined} onClick={() => savePicture('image/png', true)}><Zt>K1N0 only</Zt></button>}
                {mode !== 'back' && !clip && <button type="button" className="lab-btn" aria-disabled={!!busy || undefined} onClick={() => guard('Building the 3D model', async () => {
                  await exportGlb(pictured)
                  setStatus('GLB saved, with your work as texture.')
                })}>GLB</button>}
                <button type="button" className="lab-btn" aria-disabled={!!busy || undefined} onClick={() => { if (!busy) exportJson(d) }}>JSON</button>
                {busy === 'video' && <button type="button" className="lab-btn lab-btn--ghost" onClick={() => { abort.current?.abort(); focusOn(videoRef) }}>Cancel</button>}
              </div>
              {busy === 'video' && <div className="iw-progress" role="progressbar" aria-label="Video export" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
              <p className="lab-status" role="status">{onStage ? '' : status}</p>
              {!onStage && error && <p className="lab-error" role="alert">{error}</p>}
              {clipHere && canVideo && <label className="lab-check"><input type="checkbox" checked={withSound} onChange={e => setWithSound(e.target.checked)} /> Keep the sound of the video</label>}
              {mode === 'back' && !clip && <p className="lab-note">{size ? `${size.w} × ${size.h} px, ` : ''}your picture whole, with no crop and no filter. <Zt>K1N0 only is K1N0 with its shadow, same size and place, on nothing: lay it over your own file in any program.</Zt></p>}
              {clipHere && <p className="lab-note">The video is made picture by picture: it may take a little longer than the clip. Keep this page open. PNG is the frame you see.</p>}
              <MintPanel note="Your work stays yours, off-chain" />
              {mode !== 'back' && <p className="lab-note">The design JSON carries {mode === 'words' ? 'the words' : 'the picture'}, so it opens the same in any tool. The flat SVG keeps the colours of the figure.</p>}
            </Section>
          </Group>
        )}
      </div>
    </div>
  )
}

/** The design turned to one of the four sides; what was made in the others is kept aside */
function turnTo(x: KDesign, m: Mode): KDesign {
  if (wrapped(x) === m || ((m === 'on' || m === 'back') && !x.img && !x.seven?.on)) return x
  const next = { ...x }
  if (m === 'on' || m === 'back') {
    if (x.seven) next.seven = { ...x.seven, on: null }
    if (x.img) next.img = { ...x.img, back: m === 'back' }
  } else next.seven = { ...(x.seven ?? sevenDefault()), on: m }
  if (m === 'pics' || m === 'words') {
    // they are on the tops of the blocks: coming from a low view nobody would see them
    if (x.cam.pitch < 60) next.cam = { ...x.cam, yaw: CAM_DEFAULT.yaw, pitch: CAM_DEFAULT.pitch }
    return { ...next, form: 'vector', view: '3d' }
  }
  return x.img ? { ...next, form: 'vector', view: '3d' } : next
}
