'use client'
import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { ANIM_LOOPS, artOf, clipOf, frameOf, moves, periodOf, roomOf, SPEED_PERIODS, stillOf, withArt, type AnimLoop, type KArtFx, type KDesign } from '@/lib/lab/design'
import { AMOUNTS, GLITCH_DEFAULT, GLITCHES, parseGlitch, peakOf, type Glitch, type GlitchKind } from '@/lib/lab/glitch'
import { MOTIONS, SPEEDS } from '@/lib/lab/onchain'
import { useSession } from '@/lib/lab/session'
import { useLab } from '@/lib/lab/store'
import { canvasToBlob, downloadBlob, exportJson, renderFrame, slug, stayAwake } from '@/lib/lab/export'
import { exportVideo, videoSupport } from '@/lib/lab/video'
import { wake } from '@/lib/lab/audio'
import { allow, clipNow, findClip } from '@/lib/lab/clip'
import { Group, PhoneTabs } from './controls'
import GroundPanel from './GroundPanel'
import { KPreview, stageOf, useReducedMotion } from './KArt'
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

const KEY = 'klab:glitch:v1'

/** Eight small pictures of this K1N0, one for each glitch at its strongest: chosen by eye, not by name */
function GlitchTiles({ design, glitch, onPick }: { design: KDesign; glitch: Glitch; onPick: (k: GlitchKind) => void }) {
  const d = useDeferredValue(design)
  const tiles = useRef<(HTMLCanvasElement | null)[]>([])
  const { amount, seed } = glitch
  useEffect(() => {
    let alive = true
    const id = setTimeout(async () => { // after the last of a run of changes (turning K1N0, a slider)
      const P = periodOf(d), c = document.createElement('canvas')
      for (let i = 0; i < GLITCHES.length && alive; i++) {
        const g: Glitch = { kind: GLITCHES[i].kind, amount, seed }
        try { await renderFrame(stillOf(d), peakOf(g, P) * P, 200, c, g) } catch { return }
        const el = tiles.current[i]
        if (!alive || !el) return
        const ctx = el.getContext('2d')
        const s = Math.min(c.width, c.height) // the middle of it, when K1N0 has a picture of another shape behind
        ctx?.clearRect(0, 0, 200, 200)
        ctx?.drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, 200, 200)
        await new Promise(r => setTimeout(r, 0))
      }
    }, 250)
    return () => { alive = false; clearTimeout(id) }
  }, [d, amount, seed])
  // on a phone the kinds are one row to swipe: the one in use is always in sight
  const row = useRef<HTMLDivElement>(null)
  const seen = useRef(false)
  useEffect(() => {
    const box = row.current, i = GLITCHES.findIndex(g => g.kind === glitch.kind), el = box?.children[i] as HTMLElement | undefined
    if (box && el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: seen.current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' })
    seen.current = true
  }, [glitch.kind])
  return (
    <div ref={row} className="gl-tiles" role="group" aria-label="Kind of glitch">
      {GLITCHES.map((g, i) => (
        <button key={g.kind} type="button" className="gl-tile" aria-pressed={glitch.kind === g.kind} aria-label={`${g.label}: ${g.does}`} onClick={() => onPick(g.kind)}>
          <span className="gl-tile__art" style={{ background: d.bg.visible ? d.bg.fill.a : undefined }}><canvas ref={el => { tiles.current[i] = el }} width={200} height={200} aria-hidden="true" /></span>
          <span className="gl-tile__name" aria-hidden="true">{g.label}</span>
        </button>
      ))}
    </div>
  )
}

/** The Loop and the Glitch sides of K Motion (KMotion.tsx): one stage, one bar, one export */
export function AnimationBench({ glitches = false }: { glitches?: boolean }) {
  const { design, set } = useLab()
  const { access } = useSession()
  const chain = access === 'holder' || access === 'pass' // K1N0 mode is for who can reveal
  const { loops } = design.anim
  const period = periodOf(design)
  const art = artOf(design)
  const older = loops.filter(l => !EXTRA.includes(l))
  const speed = design.look ? design.look.speed : SPEED_PERIODS.reduce((b, p, i) => (Math.abs(p - period) < Math.abs(SPEED_PERIODS[b] - period) ? i : b), 0)
  const [tab, setTab] = useState<'pick' | 'adjust' | 'colour' | 'save'>('pick') // phones: one group of controls at a time
  const [own, setOwn] = useState<Glitch>(GLITCH_DEFAULT) // not part of the design: the other tools show K1N0 whole
  const glitch = glitches ? own : null
  const live = moves(design) || !!glitch // the NFT's effects (K Editor) move too
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(!reduced)
  const [pos, setPos] = useState(0) // 0..1 within one loop, used while paused
  const [gifSize, setGifSize] = useState(1080) // as wide as a phone's screen: smaller, an iPhone shows it small
  const [fps, setFps] = useState(24)
  const [busy, setBusy] = useState<null | 'gif' | 'video' | 'png'>(null)
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [canVideo, setCanVideo] = useState(false)
  const [noGl, setNoGl] = useState(false) // the glitch is drawn by the graphics card, the flat mark is not
  const [film, setFilm] = useState(false) // a video of Image Wrap plays in this design: it has its own length, and it is recorded while it plays
  const clip = clipOf(design)
  useEffect(() => {
    if (!clip) { setFilm(false); return }
    let alive = true
    void findClip(clip).then(c => { if (alive) setFilm(!!c) })
    return () => { alive = false }
  }, [clip])
  const stage = useRef<HTMLDivElement>(null)
  const abort = useRef<AbortController | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const lastAnnounced = useRef(-1)

  useEffect(() => () => abort.current?.abort(), [])
  // Follow live reduced-motion changes: turning it on pauses; playing again stays the user's choice
  useEffect(() => { if (reduced) setPlaying(false) }, [reduced])

  useEffect(() => {
    setCanVideo(!!videoSupport())
  }, [])

  // Glitch: the bar waits where the glitch is at its strongest (what a still, or a pause, shows)
  useEffect(() => {
    if (!glitches) { setPos(0); return }
    let g = GLITCH_DEFAULT
    try { g = parseGlitch(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { /* storage closed, or not ours */ }
    setOwn(g)
    setPos(peakOf(g, period))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glitches])
  useEffect(() => { if (glitches) import('@/lib/lab/k3d').then(m => setNoGl(!m.webgl()), () => undefined) }, [glitches])
  const setGlitch = (o: Partial<Glitch>) => {
    const g = { ...own, ...o }
    setOwn(g)
    setPos(peakOf(g, period))
    try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* private mode */ }
  }

  const t = pos * period
  const file = glitch ? `${slug(design.name)}-${glitch.kind}` : slug(design.name)
  const showLive = playing && live
  const ground = !roomOf(design) // a picture behind K1N0 is its background
  const shown = (tab === 'adjust' && !glitch) || (tab === 'colour' && !ground) ? 'pick' : tab // Loop has no second group
  const colour = ground ? [{ value: 'colour' as const, label: 'Colour' }] : []
  const none = !!glitch && noGl // no glitch to save: never a whole K1N0 under its name

  const toggleLoop = (l: AnimLoop) =>
    set(d => ({ ...d, anim: { ...d.anim, loops: d.anim.loops.includes(l) ? d.anim.loops.filter(x => x !== l) : ANIM_LOOPS.filter(x => x === l || d.anim.loops.includes(x)) } }))
  const setRecipe = (fn: (a: KArtFx) => void, ls: AnimLoop[]) => set(d => { const x = withArt(d, fn); return { ...x, anim: { ...x.anim, loops: chain && x.look ? [] : ls } } }) // a K1N0 stays mintable: its motion is its look
  const setMotion = (m: number) => set(d => withArt(d, a => { a.motion = m }))
  const setSpeed = (i: number) => {
    if (glitch) setPos(peakOf(glitch, SPEED_PERIODS[i]))
    set((d): KDesign => (d.look ? { ...d, look: { ...d.look, speed: i } } : { ...d, anim: { ...d.anim, period: SPEED_PERIODS[i] } }))
  }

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
    const sleep = stayAwake()
    try {
      await run(ac)
    } catch (e) {
      setStatus(e instanceof Error && e.name === 'AbortError' ? 'Cancelled.' : e instanceof Error ? e.message : 'Export failed.')
    } finally {
      sleep(); setBusy(null); abort.current = null
    }
  }

  const exportGif = () => guard('gif', 'Rendering GIF', async ac => {
    const { encodeGif } = await import('@/lib/lab/gif')
    const frames = Math.max(2, Math.min(200, Math.round(period * fps)))
    const eff = frames / period
    const canvas = document.createElement('canvas')
    const { w, h } = frameOf(design, gifSize)
    const bytes = await encodeGif({
      width: w, height: h, frames, fps: eff, signal: ac.signal,
      onProgress: p => announce(p, pct => `Encoding GIF… ${pct}%`),
      getFrame: async i => {
        await renderFrame(design, i / eff, gifSize, canvas, glitch)
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) throw new Error('Canvas is not available in this browser.')
        ctx.globalCompositeOperation = 'destination-over'
        ctx.fillStyle = '#0d0b08'
        ctx.fillRect(0, 0, w, h)
        ctx.globalCompositeOperation = 'source-over'
        return ctx.getImageData(0, 0, w, h).data
      },
    })
    const blob = new Blob([bytes as BlobPart], { type: 'image/gif' })
    const did = downloadBlob(blob, `${file}.gif`)
    setStatus(`GIF ${did}: ${w === h ? gifSize : `${w} × ${h}`} px, ${(blob.size / 1e6).toFixed(1)} MB.${blob.size > 5e6 ? ' X on a phone takes GIFs up to 5 MB: choose 720px, or the video.' : ''}`)
  })

  const exportVid = () => guard('video', 'Preparing video', async ac => {
    if (film) {
      allow(clip) // these two while the finger is on the page
      void wake()
      const { secondsOf } = await import('@/lib/lab/record')
      const { makeVideo } = await import('@/lib/lab/render-video')
      const { soundOf } = await import('@/lib/lab/sound')
      const c = clipNow(clip!)!, buffer = await soundOf(c)
      const out = await makeVideo(design, {
        seconds: secondsOf(design), sound: buffer ? { buffer, from: design.img?.from ?? 0 } : null, glitch, stage: stage.current, signal: ac.signal,
        onProgress: p => announce(p, pct => `Making the video… ${pct}%`),
      })
      setStatus(`Video ${downloadBlob(out.blob, `${file}.${out.ext}`)}: as long as your clip, ${(out.blob.size / 1e6).toFixed(1)} MB.`)
      return
    }
    const { blob, ext } = await exportVideo(design, {
      signal: ac.signal,
      glitch,
      onProgress: p => announce(p, pct => `${p < 0.5 ? 'Preparing' : 'Recording'} video… ${pct}%`),
    })
    const did = downloadBlob(blob, `${file}.${ext}`)
    setStatus(`Video ${did}: 2 loops, ${(blob.size / 1e6).toFixed(1)} MB.`)
  })

  const exportStill = () => guard('png', 'Rendering PNG', async () => {
    const c = await renderFrame(stillOf(design), t, 1024, undefined, glitch)
    setStatus(`PNG ${downloadBlob(await canvasToBlob(c), `${file}.png`)}.`)
  })

  const speeds = (
    <div className="lab-row">
      <span className="lab-label">Speed</span>
      <div className="lab-seg" role="group" aria-label="Speed">
        {SPEEDS.map((n, i) => <button key={n} type="button" aria-pressed={speed === i} onClick={() => setSpeed(i)}>{n}</button>)}
      </div>
    </div>
  )

  return (
    <>
      <div className="lab-tool__stagewrap ab-stagewrap">
        <div ref={stage} className="lab-stage" {...stageOf(design)}>
          {/* one preview (one WebGL context): live while playing, the scrubbed frame when paused */}
          <KPreview
            design={design}
            uid="ab"
            animate
            paused={film && busy === 'video'}
            forceMotion={showLive}
            onCam={c => set(d => ({ ...d, cam: c }), 'cam')}
            onSpot={s => set(d => (d.img ? { ...d, img: { ...d.img, ...s } } : d), 'cam')}
            time={showLive ? undefined : t}
            glitch={glitch}
            label={showLive ? `${design.name}, animated` : `${design.name}, paused at ${t.toFixed(2)} seconds`}
          />
        </div>
        <div className="ab-play">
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
        </div>
        <PhoneTabs value={shown} onChange={setTab} options={glitch
          ? [{ value: 'pick', label: 'Kind' }, { value: 'adjust', label: 'Adjust' }, ...colour, { value: 'save', label: 'Save' }]
          : [{ value: 'pick', label: 'Motion' }, ...colour, { value: 'save', label: 'Save' }]} />
        {reduced && <p className="lab-note lab-keep">Your system asks for reduced motion, so playback starts paused. Press Play to opt in, or use the scrubber. Export still works.</p>}
        {!live && <p className="lab-note lab-keep">Pick a motion or a recipe to bring K1N0 to life.</p>}
      </div>

      <div className="lab-controls">
        {glitch && noGl && <p className="lab-note">This browser cannot draw the glitch: it needs WebGL. Loop still works.</p>}
        {glitch && (
          <section className="lab-panel lab-section ab-panel" data-off={shown === 'save' || shown === 'colour' || undefined} aria-label="Glitch">
            <h2 className="lab-section__title">Glitch</h2>
            <Group id="pick" tab={shown}>
              <GlitchTiles design={design} glitch={glitch} onPick={kind => setGlitch({ kind })} />
              <div className="gl-says">
                <p className="lab-note">{GLITCHES.find(g => g.kind === glitch.kind)!.label}: {GLITCHES.find(g => g.kind === glitch.kind)!.does}.</p>
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => setGlitch({ seed: (glitch.seed + 1 + Math.floor(Math.random() * 998)) % 1000 })}>Break it another way</button>
              </div>
            </Group>
            <Group id="adjust" tab={shown}>
              <div className="lab-row">
                <span className="lab-label">Strength</span>
                <div className="lab-seg" role="group" aria-label="Strength">
                  {AMOUNTS.map(a => <button key={a.label} type="button" aria-pressed={glitch.amount === a.value} onClick={() => setGlitch({ amount: a.value })}>{a.label}</button>)}
                </div>
              </div>
              {speeds}
              {moves(design) && <p className="lab-note">The motion and the effects of your K1N0 go on under the glitch: change them in Loop.</p>}
            </Group>
          </section>
        )}
        {!glitch && <section className="lab-panel lab-section ab-panel" data-off={shown === 'save' || shown === 'colour' || undefined} aria-label="Motion">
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
          {speeds}
          <div className="lab-label">Recipes</div>
          <div className="ab-recipes">
            {RECIPES.map(r => (
              <button key={r.label} type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setRecipe(r.art, r.loops)}>{r.label}</button>
            ))}
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setRecipe(NONE, [])}>None</button>
          </div>
          {!(chain && design.look) && (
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
        </section>}

        <Group id="colour" tab={shown}><GroundPanel /></Group>

        <section className="lab-panel lab-section ab-panel ab-save" data-off={shown !== 'save' || undefined} aria-label="Export">
          <h2 className="lab-section__title">Export</h2>
          <div className="lab-row ab-size">
            <span className="lab-label">GIF size</span>
            <div className="lab-seg">
              {[720, 1080].map(s => <button key={s} type="button" aria-pressed={gifSize === s} onClick={() => setGifSize(s)}>{s}px</button>)}
            </div>
            <div className="lab-seg">
              {[20, 24].map(f => <button key={f} type="button" aria-pressed={fps === f} onClick={() => setFps(f)}>{f} fps</button>)}
            </div>
          </div>
          <div className="ab-export">
            <button type="button" className="lab-btn lab-btn--primary" disabled={!live || none || film} aria-disabled={!!busy} onClick={() => { if (!busy) exportGif() }}>GIF</button>
            {canVideo && <button type="button" className="lab-btn" disabled={!live || none} aria-disabled={!!busy} onClick={() => { if (!busy) exportVid() }}>Video</button>}
            <button type="button" className="lab-btn" disabled={none} aria-disabled={!!busy} onClick={() => { if (!busy) exportStill() }}>PNG still</button>
            <button type="button" className="lab-btn" aria-disabled={!!busy} onClick={() => { if (busy) return; exportJson(design); setStatus('JSON saved.') }}>JSON</button>
            {busy && busy !== 'png' && <button type="button" ref={cancelRef} className="lab-btn lab-btn--ghost" onClick={() => abort.current?.abort()}>Cancel</button>}
          </div>
          {busy && busy !== 'png' && <div className="ab-progress" role="progressbar" aria-label={busy === 'gif' ? 'GIF export' : 'Video export'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
          <p className="lab-status" role="status">{status}</p>
          <p className="lab-note">{film ? 'Your clip plays in this design: the video is made picture by picture, as long as the clip. A GIF is for a picture.' : !live ? 'Pick a motion or a recipe to export a GIF or a video.' : 'GIF and video are one seamless loop; video plays it twice.'} {glitch ? 'The PNG is the glitch at its strongest: pause and move the bar for another moment.' : 'The PNG uses the scrubber position.'}</p>
          <MintPanel />
        </section>
      </div>
    </>
  )
}
