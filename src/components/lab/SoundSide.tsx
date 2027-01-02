'use client'
// The Sound side of K Motion (KMotion.tsx): a track of the visitor, and K1N0 dancing to it. Seven blocks, seven parts of
// the sound, the bass in front and the highest behind. Saved as a video with the music in it. Nothing is uploaded.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { wake } from '@/lib/lab/audio'
import { levelsAt, STRIDE } from '@/lib/lab/bands'
import { roomOf, type KDesign } from '@/lib/lab/design'
import { canvasToBlob, downloadBlob, slug } from '@/lib/lab/export'
import { CAM_DEFAULT, isDefaultCam, type Cam } from '@/lib/lab/orbit'
import { bestStart, dropTrack, heardAt, openTrack, play, sounding, stop, TRACK_ACCEPT, trackNow, type Track } from '@/lib/lab/sound'
import { useLab } from '@/lib/lab/store'
import { videoSupport } from '@/lib/lab/video'
import { Group, PhoneTabs, Range, Section, Seg } from './controls'
import { KPreview, stageOf, useClip, type Spot } from './KArt'
import { MintPanel } from './MintDialog'
import Views from './Views'
import { Zt } from './Zt'

const KEY = 'klab:sound:v1'
const LENGTHS = ['15', '30', '60'] as const
interface Opts { height: number; light: boolean; long: (typeof LENGTHS)[number] }
const DEFAULT: Opts = { height: 1, light: true, long: '30' }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** K1N0 with the music, drawn apart from the controls: it changes thirty times a second, they do not */
function Dancer({ design, track, from, span, on, opts, paused, onCam, onSpot, label }: { design: KDesign; track: Track | null; from: number; span: number; on: boolean; opts: Opts; paused: boolean; onCam: (c: Cam) => void; onSpot: (s: Partial<Spot>) => void; label: string }) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!on) return
    let raf = 0, last = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (now - last < 1000 / 31) return
      last = now
      setT(heardAt())
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on])
  useEffect(() => setT(0), [track, from, span])
  useClip(design, on && !paused)
  const levels = track ? levelsAt(track.levels, from + t, new Float32Array(STRIDE), opts.height, opts.light ? 1 : 0) : null
  return (
    <>
      <KPreview design={design} uid="sd" paused={paused} time={t} levels={levels} onCam={onCam} onSpot={onSpot} label={label} />
      {track && <span className="lab-stage__note" aria-hidden="true">{clock(from + t)}</span>}
    </>
  )
}

/** The whole track at a glance, the part in use lit: a press starts there */
function Wave({ track, from, span, onFrom }: { track: Track; from: number; span: number; onFrom: (s: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d')
    if (!c || !g) return
    const W = (c.width = 720), H = (c.height = 96), n = track.wave.length, w = W / n
    g.clearRect(0, 0, W, H)
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) / n) * track.seconds, h = Math.max(2, track.wave[i] * (H - 8))
      g.fillStyle = at >= from && at <= from + span ? '#fbc500' : 'rgba(255, 246, 220, 0.4)'
      g.fillRect(i * w, (H - h) / 2, Math.max(1, w - 1), h)
    }
  }, [track, from, span])
  return (
    <canvas ref={ref} className="sd-wave" aria-hidden="true" onPointerDown={e => {
      const r = e.currentTarget.getBoundingClientRect()
      onFrom(((e.clientX - r.left) / r.width) * track.seconds)
    }} />
  )
}

export default function SoundSide() {
  const { design, set } = useLab()
  const [track, setTrack] = useState<Track | null>(null)
  const [asked, setFrom] = useState(0)
  const [opts, setOpts] = useState<Opts>(DEFAULT)
  const [on, setOn] = useState(false)
  const [tab, setTab] = useState<'track' | 'move' | 'save'>('track') // phones: one group of controls at a time
  const [busy, setBusy] = useState<'' | 'read' | 'video' | 'png'>('')
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [onTrack, setOnTrack] = useState(true) // where the answer shows: by the track, or by the export
  const [over, setOver] = useState(false)
  const [canVideo, setCanVideo] = useState(true)
  const [steady, setSteady] = useState(false) // the video is drawn picture by picture, not recorded while it plays
  const file = useRef<HTMLInputElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLButtonElement>(null), pickRef = useRef<HTMLButtonElement>(null), videoRef = useRef<HTMLButtonElement>(null)
  const focusOn = (r: React.RefObject<HTMLButtonElement | null>) => setTimeout(() => r.current?.focus({ preventScroll: true }), 30) // the button just used is gone: the keyboard goes to what took its place
  const abort = useRef<AbortController | null>(null)
  const mine = useRef({ on, busy, long: opts.long })
  mine.current = { on, busy, long: opts.long }

  const span = track ? Math.min(Number(opts.long), track.seconds) : 0
  const last = track ? Math.max(0, track.seconds - span) : 0
  const from = Math.min(asked, last) // a longer part begins earlier: it never goes past the end of the track

  useEffect(() => {
    setCanVideo(!!videoSupport(true))
    const t = trackNow()
    let long = DEFAULT.long
    try {
      const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Opts> | null
      if (o) { long = LENGTHS.find(l => l === o.long) ?? long; setOpts({ height: typeof o.height === 'number' && o.height >= 0.2 && o.height <= 1.6 ? o.height : 1, light: o.light !== false, long }) }
    } catch { /* storage closed, or not ours */ }
    if (t) { setTrack(t); setFrom(bestStart(t, Number(long))) }
    return () => { abort.current?.abort(); stop() }
  }, [])
  const change = (p: Partial<Opts>) => setOpts(o => { const n = { ...o, ...p }; try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* private mode */ } return n })

  // the part that plays changes with its controls; a slider being dragged waits for the hand to stop
  useEffect(() => {
    if (!on || !track) return
    const id = setTimeout(() => { if (mine.current.on) void play(track, from, span) }, sounding() ? 180 : 0)
    return () => clearTimeout(id)
  }, [on, track, from, span])
  useEffect(() => { if (!on) stop() }, [on])
  // out of sight it is silent: this is a tool, not a player
  useEffect(() => {
    const hid = () => { if (document.hidden) setOn(false) }
    document.addEventListener('visibilitychange', hid)
    return () => document.removeEventListener('visibilitychange', hid)
  }, [])
  const begin = (s: number) => setFrom(Math.round(Math.min(last, Math.max(0, s)) * 10) / 10)

  const take = useCallback(async (f: File | undefined) => {
    if (!f || mine.current.busy) return
    setOn(false)
    setTrack(null) // the one before gives its memory to this one
    setOnTrack(true)
    setError('')
    setBusy('read')
    setStatus('Reading your track…')
    const held = !!pickRef.current && document.activeElement === pickRef.current
    try {
      let said = 0 // heard by screen readers: four times at most
      const t = await openTrack(f, f.name, p => { const n = Math.floor(p * 4); if (n > said) { said = n; setStatus(`Listening… ${n * 25}%`) } })
      setTrack(t)
      setFrom(bestStart(t, Number(mine.current.long)))
      setStatus('Ready. It stays in this browser. Press Play.')
      if (held) focusOn(barRef)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.')
      setStatus('')
    } finally { setBusy('') }
  }, [])

  const pictured: KDesign = design.view === '3d' ? design : { ...design, view: '3d' }
  const levels = useRef(new Float32Array(STRIDE))
  const saveVideo = async () => {
    if (!track || busy) return
    void wake() // while the finger is on the page
    setOn(false)
    setOnTrack(false)
    setError('')
    setBusy('video')
    setProgress(0)
    setStatus('Preparing the video…')
    const ac = new AbortController()
    abort.current = ac
    let said = -1
    try {
      const [{ recordLive }, { canRender, renderVideo }] = await Promise.all([import('@/lib/lab/record'), import('@/lib/lab/render-video')])
      const codec = await canRender(pictured)
      const how = {
        seconds: span, sound: { buffer: track.buffer, from }, stage: stage.current, signal: ac.signal,
        levels: (t: number) => levelsAt(track.levels, from + t, levels.current, opts.height, opts.light ? 1 : 0),
        onProgress: (p: number) => { setProgress(p); const n = Math.floor(p * 4); if (n !== said) { said = n; setStatus(`${codec ? 'Drawing it' : 'Recording'}… ${n * 25}%. Keep this page open.`) } },
      }
      // picture by picture where the browser can; while it plays where it cannot, or if that fails
      const out = codec
        ? await renderVideo(pictured, codec, how).catch(e => { if (e instanceof Error && e.name === 'AbortError') throw e; return recordLive(pictured, how) })
        : await recordLive(pictured, how)
      setStatus(`Video ${downloadBlob(out.blob, `${slug(design.name)}-sound.${out.ext}`)}: ${out.w} × ${out.h}, ${Math.round(span)} s, ${(out.blob.size / 1e6).toFixed(1)} MB, with your music.${out.ext === 'webm' ? ' X does not take this format (WebM): save it from Chrome or Safari for an MP4.' : ''}`)
    } catch (e) {
      const cancelled = e instanceof Error && e.name === 'AbortError'
      setStatus(cancelled ? 'Cancelled.' : '')
      if (!cancelled) setError(e instanceof Error ? e.message : 'The video could not be made.')
    } finally { setBusy(''); abort.current = null }
  }

  const savePng = async () => {
    if (!track || busy) return
    const t = sounding() ? heardAt() : 0
    setOnTrack(false)
    setError('')
    setBusy('png')
    setStatus('Rendering…')
    try {
      const { withShared } = await import('@/lib/lab/k3d')
      const { frameOf } = await import('@/lib/lab/design')
      const c = document.createElement('canvas'), d = pictured, f = frameOf(d, 2048)
      c.width = f.w
      c.height = f.h
      await withShared(async r => {
        await r.prepare(d)
        r.setSize(f.w, f.h)
        r.render(d, t, { levels: levelsAt(track.levels, from + t, new Float32Array(STRIDE), opts.height, opts.light ? 1 : 0) })
        c.getContext('2d')!.drawImage(r.canvas, 0, 0)
        r.rest()
      })
      setStatus(`PNG ${downloadBlob(await canvasToBlob(c), `${slug(design.name)}-sound.png`)}: ${f.w} × ${f.h} px, as it stands at ${clock(from + t)}.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Export failed.'); setStatus('') } finally { setBusy('') }
  }

  const still = pictured.img?.clip ?? '' // a video in the design is recorded
  useEffect(() => {
    let alive = true
    void import('@/lib/lab/render-video').then(m => m.canRender(pictured)).then(c => { if (alive) { setSteady(!!c); if (c) setCanVideo(true) } }, () => undefined)
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still])
  const choose = () => { if (!busy) file.current?.click() }
  return (
    <>
      <div className="lab-tool__stagewrap ab-stagewrap">
        <div
          ref={stage}
          className="lab-stage sd-stage"
          {...stageOf(pictured)}
          data-over={over || undefined}
          onDragOver={e => { if ([...e.dataTransfer.items].some(i => i.kind === 'file')) { e.preventDefault(); setOver(true) } }}
          onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]) }}
        >
          <Dancer design={pictured} track={track} from={from} span={span} on={on} opts={opts} paused={busy === 'video'} onCam={c => set(d => ({ ...d, cam: c }), 'cam')} onSpot={s => set(d => (d.img ? { ...d, img: { ...d.img, ...s } } : d), 'cam')} label={track ? `${design.name} moving with ${track.name}` : `${design.name}: add a track`} />
        </div>
        <div className="ab-play">
          <div className="lab-bar">
            {track
              ? <button ref={barRef} type="button" className="lab-btn lab-btn--sm lab-btn--primary" aria-disabled={busy === 'video' || undefined} onClick={() => { if (busy !== 'video') setOn(o => !o) }}>{on ? 'Pause' : 'Play'}</button>
              : <button type="button" className="lab-btn lab-btn--sm lab-btn--primary" aria-disabled={!!busy || undefined} onClick={choose}>Choose a track</button>}
            {track && <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} onClick={choose}>Replace</button>}
            {!isDefaultCam(design.cam) && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => set(d => ({ ...d, cam: { ...CAM_DEFAULT } }))}>Front view</button>}
          </div>
        </div>
        <input ref={file} type="file" accept={TRACK_ACCEPT} hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void take(f) }} />
        {track && <PhoneTabs value={tab} onChange={setTab} options={[{ value: 'track', label: 'Track' }, { value: 'move', label: 'Move' }, { value: 'save', label: 'Save' }]} />}
      </div>

      <div className="lab-controls">
        <Group id="track" tab={track ? tab : 'track'}>
          <Section title="Your track" aside={track ? <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-disabled={!!busy || undefined} onClick={() => { if (busy) return; setOn(false); dropTrack(); setTrack(null); setStatus(''); setTab('track'); focusOn(pickRef) }}>Remove</button> : undefined}>
            {!track ? (
              <button ref={pickRef} type="button" className="iw-pick" onClick={choose} aria-disabled={!!busy || undefined}>
                <span className="iw-pick__big" aria-hidden="true">+</span>
                <span>Choose a track</span>
                <span className="lab-note">MP3, M4A, WAV, OGG or FLAC, up to ten minutes. Or drop it on K1N0.</span>
              </button>
            ) : (
              <>
                <p className="sd-name"><strong>{track.name}</strong> <span>{clock(track.seconds)}</span></p>
                <Wave track={track} from={from} span={span} onFrom={s => begin(s - span / 2)} />
                {last > 0 && <Range label="Starts at" min={0} max={last} step={0.1} value={from} format={clock} onChange={begin} />}
                <Seg label="Length" value={opts.long} options={LENGTHS.map(l => ({ value: l, label: `${l} s` }))} onChange={long => change({ long })} />
                {track.seconds < Number(opts.long) && <p className="lab-note">The track is shorter: all of it is used.</p>}
              </>
            )}
            <p className="lab-status" role="status">{onTrack ? status : ''}</p>
            {onTrack && error && <p className="lab-error" role="alert">{error}</p>}
            <p className="lab-note">The track stays in this browser: nothing is uploaded. Use music you made or may use.</p>
          </Section>
        </Group>

        {track && <Group id="move" tab={tab}>
          <Section title="How it moves">
            <Range label="Height" min={0.2} max={1.6} step={0.05} value={opts.height} onChange={height => change({ height })} />
            <Views />
            <label className="lab-check"><input type="checkbox" checked={opts.light} onChange={e => change({ light: e.target.checked })} /> The blocks light up with it</label>
            <p className="lab-note"><Zt>Seven blocks, seven parts of the sound: the bass in the two front blocks, the voices in the centre, the highest notes at the back. K1N0 also keeps its own motion, chosen in Loop.</Zt></p>
            <p className="lab-note">{roomOf(design) ? 'Your picture is behind it: change it in ' : 'Your cover behind it, or your artwork on it: '}<Link href="/wrap?mode=behind">Image Wrap</Link>.</p>
          </Section>
        </Group>}

        {track && <Group id="save" tab={tab}>
          <Section title="Export">
            <div className="ab-export">
              {canVideo && <button ref={videoRef} type="button" className="lab-btn lab-btn--primary" aria-disabled={!!busy || undefined} onClick={() => void saveVideo()}>Video with sound</button>}
              <button type="button" className="lab-btn" aria-disabled={!!busy || undefined} onClick={() => void savePng()}>PNG still</button>
              {busy === 'video' && <button type="button" className="lab-btn lab-btn--ghost" onClick={() => { abort.current?.abort(); focusOn(videoRef) }}>Cancel</button>}
            </div>
            {busy === 'video' && <div className="ab-progress" role="progressbar" aria-label="Video export" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
            <p className="lab-status" role="status">{onTrack ? '' : status}</p>
            {!onTrack && error && <p className="lab-error" role="alert">{error}</p>}
            <p className="lab-note">{steady ? 'The video is drawn picture by picture, 1080 px and thirty a second, with your music under it. Keep this page open until it is ready.' : canVideo ? `The video is recorded while the music plays: it takes ${Math.round(span)} seconds. Keep this page open.` : 'This browser cannot record a video with sound. Open this page in Chrome or Safari.'}</p>
            <MintPanel />
          </Section>
        </Group>}
      </div>
    </>
  )
}
