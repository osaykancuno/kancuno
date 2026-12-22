'use client'
import { useEffect, useRef, useState } from 'react'
import { ANIM_LOOPS, artOf, moves, periodOf, SPEED_PERIODS, withArt, type AnimLoop, type KArtFx, type KDesign } from '@/lib/lab/design'
import { MOTIONS, SPEEDS } from '@/lib/lab/onchain'
import { ONCHAIN } from '@/lib/lab/chain'
import { useLab } from '@/lib/lab/store'
import { canvasToBlob, downloadBlob, exportJson, renderFrame, slug } from '@/lib/lab/export'
import { KPreview, useReducedMotion } from './KArt'
import { CAM_DEFAULT, isDefaultCam } from '@/lib/lab/orbit'
import { MintPanel } from './MintDialog'

const LABELS: Record<AnimLoop, string> = {
  pulse: 'Pulse glow', bounce: 'Bounce', float: 'Float', wave: 'Head wave', blink: 'Blink',
  spin: 'Turn', rain: 'Pixel rain', glitch: 'Glitch', scan: 'Scan line',
}
// The motion of K1N0 is its look (the NFT's effects, as in the K Editor); the Bench adds only the
// two loops the NFT has no word for. Older designs may hold other loops: they still play, and can be removed.
const EXTRA: AnimLoop[] = ['wave', 'spin']
const set3 = (a: KArtFx, v: number) => { a.fx[3] = a.fx[5] = a.fx[6] = v } // the centre and the front blocks
const RECIPES: { label: string; art: (a: KArtFx) => void; loops: AnimLoop[] }[] = [
  { label: 'Neon pulse', art: a => { set3(a, 2); a.finish = 1; a.motion = 0 }, loops: [] },
  { label: 'Pixel rain', art: a => { a.bg = 5; a.motion = 1 }, loops: [] },
  { label: 'Cyber', art: a => { set3(a, 8); a.bg = 12 }, loops: [] },
  { label: 'Calm', art: a => { set3(a, 4); a.motion = 3 }, loops: ['spin'] },
]
const NONE = (a: KArtFx) => { a.bg = 0; a.fx = a.fx.map(() => 0); a.motion = 0 }

export function AnimationBench() {
  const { design, set } = useLab()
  const { loops } = design.anim
  const period = periodOf(design)
  const art = artOf(design)
  const older = loops.filter(l => !EXTRA.includes(l))
  const speed = design.look ? design.look.speed : SPEED_PERIODS.reduce((b, p, i) => (Math.abs(p - period) < Math.abs(SPEED_PERIODS[b] - period) ? i : b), 0)
  const live = moves(design) // the NFT's effects (K Editor) move too
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(!reduced)
  const [pos, setPos] = useState(0) // 0..1 within one loop, used while paused
  const [gifSize, setGifSize] = useState(480)
  const [fps, setFps] = useState(24)
  const [busy, setBusy] = useState<null | 'gif' | 'video' | 'png'>(null)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [canVideo, setCanVideo] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const lastAnnounced = useRef(-1)

  useEffect(() => () => abort.current?.abort(), [])
  // Follow live reduced-motion changes: turning it on pauses; playing again stays the user's choice
  useEffect(() => { if (reduced) setPlaying(false) }, [reduced])

  useEffect(() => {
    setCanVideo(typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function' && ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].some(m => MediaRecorder.isTypeSupported(m)))
  }, [])

  const t = pos * period
  const showLive = playing && live

  const toggleLoop = (l: AnimLoop) =>
    set(d => ({ ...d, anim: { ...d.anim, loops: d.anim.loops.includes(l) ? d.anim.loops.filter(x => x !== l) : ANIM_LOOPS.filter(x => x === l || d.anim.loops.includes(x)) } }))
  const setRecipe = (fn: (a: KArtFx) => void, ls: AnimLoop[]) => set(d => { const x = withArt(d, fn); return { ...x, anim: { ...x.anim, loops: ONCHAIN.open && x.look ? [] : ls } } }) // a K1N0 stays mintable: its motion is its look
  const setMotion = (m: number) => set(d => withArt(d, a => { a.motion = m }))
  const setSpeed = (i: number) => set((d): KDesign => (d.look ? { ...d, look: { ...d.look, speed: i } } : { ...d, anim: { ...d.anim, period: SPEED_PERIODS[i] } }))

  // Visual bar updates every frame; the announced status only every 25%
  const announce = (p: number, text: (pct: number) => string) => {
    setProgress(p)
    const step = Math.floor(p * 4)
    if (step !== lastAnnounced.current) { lastAnnounced.current = step; setStatus(text(step * 25)) }
  }

  const guard = async (kind: 'gif' | 'video' | 'png', label: string, run: (ac: AbortController) => Promise<void>) => {
    if (busy) return
    const ac = new AbortController()
    abort.current = ac
    lastAnnounced.current = -1
    setBusy(kind); setProgress(0); setStatus(`${label}…`)
    setTimeout(() => cancelRef.current?.focus(), 0)
    try {
      await run(ac)
    } catch (e) {
      setStatus(e instanceof Error && e.name === 'AbortError' ? 'Cancelled.' : e instanceof Error ? e.message : 'Export failed.')
    } finally {
      setBusy(null); abort.current = null
    }
  }

  const exportGif = () => guard('gif', 'Rendering GIF', async ac => {
    const { encodeGif } = await import('@/lib/lab/gif')
    const frames = Math.max(2, Math.min(200, Math.round(period * fps)))
    const eff = frames / period
    const canvas = document.createElement('canvas')
    const bytes = await encodeGif({
      width: gifSize, height: gifSize, frames, fps: eff, signal: ac.signal,
      onProgress: p => announce(p, pct => `Encoding GIF… ${pct}%`),
      getFrame: async i => {
        await renderFrame(design, i / eff, gifSize, canvas)
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error('Canvas is not available in this browser.')
        ctx.globalCompositeOperation = 'destination-over'
        ctx.fillStyle = '#0d0b08'
        ctx.fillRect(0, 0, gifSize, gifSize)
        ctx.globalCompositeOperation = 'source-over'
        return ctx.getImageData(0, 0, gifSize, gifSize).data
      },
    })
    const blob = new Blob([bytes as BlobPart], { type: 'image/gif' })
    downloadBlob(blob, `${slug(design.name)}.gif`)
    setStatus(`GIF saved: ${frames} frames, ${(blob.size / 1024).toFixed(0)} KB.`)
  })

  const exportVid = () => guard('video', 'Preparing video', async ac => {
    const { exportVideo } = await import('@/lib/lab/video')
    const { blob, ext } = await exportVideo(design, {
      signal: ac.signal,
      onProgress: p => announce(p, pct => `${p < 0.5 ? 'Preparing' : 'Recording'} video… ${pct}%`),
    })
    downloadBlob(blob, `${slug(design.name)}.${ext}`)
    setStatus(`Video saved: 2 loops, ${(blob.size / 1024).toFixed(0)} KB.`)
  })

  const exportStill = () => guard('png', 'Rendering PNG', async () => {
    const c = await renderFrame(design, t, 1024)
    downloadBlob(await canvasToBlob(c), `${slug(design.name)}.png`)
    setStatus('PNG saved.')
  })

  return (
    <div className="lab-tool">
      <header className="lab-tool__head">
        <span className="lab-label">T.03</span>
        <h1 className="lab-tool__title">Animation Bench</h1>
        <p className="lab-note">Make K1N0 move. Export a loop.</p>
      </header>

      <div className="lab-tool__stagewrap">
        <div className="lab-stage">
          {/* one preview (one WebGL context): live while playing, the scrubbed frame when paused */}
          <KPreview
            design={design}
            uid="ab"
            animate
            forceMotion={showLive}
            onCam={c => set(d => ({ ...d, cam: c }), 'cam')}
            time={showLive ? undefined : t}
            label={showLive ? `${design.name}, animated` : `${design.name}, paused at ${t.toFixed(2)} seconds`}
          />
        </div>
        <div className="lab-bar">
          <button type="button" className="lab-btn lab-btn--sm" onClick={() => setPlaying(p => !p)} disabled={!live}>
            {showLive ? 'Pause' : 'Play'}
          </button>
          {design.view === '3d' && !isDefaultCam(design.cam) && (
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => set(d => ({ ...d, cam: { ...CAM_DEFAULT } }))}>Front view</button>
          )}
        </div>
        <div className="ab-scrub">
          <input
            type="range" min={0} max={1} step={0.01} value={pos} aria-label="Scrub through one loop" aria-valuetext={`${t.toFixed(2)} seconds`}
            onChange={e => { setPlaying(false); setPos(Number(e.target.value)) }}
          />
          <output>{t.toFixed(2)}s</output>
        </div>
        {reduced && <p className="lab-note">Your system asks for reduced motion, so playback starts paused. Press Play to opt in, or use the scrubber. Export still works.</p>}
        {!live && <p className="lab-note">Pick a motion or a recipe to bring K1N0 to life.</p>}
      </div>

      <div className="lab-controls">
        <section className="lab-panel lab-section" aria-label="Motion">
          <h2 className="lab-section__title">Motion</h2>
          <p className="lab-note">The motion of the whole figure, the same as the Look in the K Editor (where each block gets its own effect too).</p>
          <div className="tv-fx">
            <label className="tv-fx__row">
              <span>Motion</span>
              <select value={art.motion} onChange={e => setMotion(Number(e.target.value))}>
                {MOTIONS.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
            </label>
          </div>
          <div className="lab-row">
            <span className="lab-label">Speed</span>
            <div className="lab-seg" role="group" aria-label="Speed">
              {SPEEDS.map((n, i) => <button key={n} type="button" aria-pressed={speed === i} onClick={() => setSpeed(i)}>{n}</button>)}
            </div>
          </div>
          <div className="lab-label">Recipes</div>
          <div className="ab-recipes">
            {RECIPES.map(r => (
              <button key={r.label} type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setRecipe(r.art, r.loops)}>{r.label}</button>
            ))}
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setRecipe(NONE, [])}>None</button>
          </div>
          {!(ONCHAIN.open && design.look) && (
            <>
              <div className="lab-label">Extra loops</div>
              <div className="ab-loops">
                {EXTRA.map(l => (
                  <button key={l} type="button" className="ab-loop" aria-pressed={loops.includes(l)} onClick={() => toggleLoop(l)}>{LABELS[l]}</button>
                ))}
              </div>
            </>
          )}
          {older.length > 0 && (
            <>
              <div className="lab-label">Older loops in this design</div>
              <div className="ab-loops">
                {older.map(l => (
                  <button key={l} type="button" className="ab-loop" aria-pressed onClick={() => toggleLoop(l)} title="Remove this loop">{LABELS[l]} ×</button>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="lab-panel lab-section" aria-label="Export">
          <h2 className="lab-section__title">Export</h2>
          <div className="lab-row">
            <span className="lab-label">GIF size</span>
            <div className="lab-seg">
              {[480, 720].map(s => <button key={s} type="button" aria-pressed={gifSize === s} onClick={() => setGifSize(s)}>{s}px</button>)}
            </div>
            <div className="lab-seg">
              {[20, 24].map(f => <button key={f} type="button" aria-pressed={fps === f} onClick={() => setFps(f)}>{f} fps</button>)}
            </div>
          </div>
          <div className="ab-export">
            <button type="button" className="lab-btn lab-btn--primary" disabled={!live} aria-disabled={!!busy} onClick={() => { if (!busy) exportGif() }}>GIF</button>
            {canVideo && <button type="button" className="lab-btn" disabled={!live} aria-disabled={!!busy} onClick={() => { if (!busy) exportVid() }}>Video</button>}
            <button type="button" className="lab-btn" aria-disabled={!!busy} onClick={() => { if (!busy) exportStill() }}>PNG still</button>
            <button type="button" className="lab-btn" aria-disabled={!!busy} onClick={() => { if (busy) return; exportJson(design); setStatus('JSON saved.') }}>JSON</button>
            {busy && busy !== 'png' && <button type="button" ref={cancelRef} className="lab-btn lab-btn--ghost" onClick={() => abort.current?.abort()}>Cancel</button>}
          </div>
          {busy && busy !== 'png' && <div className="ab-progress" role="progressbar" aria-label={busy === 'gif' ? 'GIF export' : 'Video export'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
          <p className="lab-status" role="status">{status}</p>
          <p className="lab-note">{!live ? 'Pick a motion or a recipe to export a GIF or a video.' : 'GIF and video are one seamless loop; video plays it twice.'} The PNG uses the scrubber position.</p>
          <MintPanel />
        </section>
      </div>
    </div>
  )
}
