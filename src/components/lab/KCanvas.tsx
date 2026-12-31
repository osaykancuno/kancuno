'use client'
// T.09 Kanvas: a drawing studio on K1N0 in 3D. Turn it, zoom on the part to work on, paint right on
// the clay: pressure-sensitive brushes, layers with blend modes, symmetry, fill, eyedropper, history,
// gestures for tablets. Two modes, each with its own saved artwork:
// - Free canvas: the black base (the X and the four black head blocks) turns white and takes any colour.
// - Paint your K1N0 (K PAINT): the base starts ink and takes only the three colours of the K1N0's blocks
//   (its background stays as revealed); the three coloured blocks never change. The Lab bakes it as it
//   is stored on-chain (70 px per block face, four slots) and shows its size and cost. Its holder saves
//   it on their K1N0 once KPAINT is live (chain/config.ts).
// The art stays in this browser (and in project files). The parts live in ./canvas: the pointer and the
// keys (usePaintInput), the K1N0 to paint (useSources), size and saving (useOnChainPaint), the panels.
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLab } from '@/lib/lab/store'
import { downloadBlob, slug, smallDevice } from '@/lib/lab/export'
import { BRUSHES, brushById, type Brush } from '@/lib/lab/paint/brushes'
import { PaintDoc } from '@/lib/lab/paint/engine'
import { fromProjectFile, loadLocal, saveLocal, toProjectFile, type SaveSlot } from '@/lib/lab/paint/save'
import { bake, INK, paintB64, PAINT_DENSITY } from '@/lib/lab/paint/onchain'
import { viewerHtml as viewerHtml3 } from '@/lib/lab/k1n0-viewer3'
import { dataHex, decodeLook, lookFromDesign } from '@/lib/lab/onchain'
import { dataOf, KPAINT } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { Zt } from './Zt'
import type { KPaintView } from '@/lib/lab/paint/k3paint'
import { Section } from './controls'
import KSkins from './KSkins'
import { BG_KEY, blockColours, HEX, KPAINT_BRUSHES, MODE_KEY, PANELS, SIDES, TOOLS, type BrushSettings, type Mode, type Panel, type Tool } from './canvas/shared'
import { usePaintInput, type LiveSettings } from './canvas/usePaintInput'
import { useSources } from './canvas/useSources'
import { useOnChainPaint } from './canvas/useOnChainPaint'
import { BrushPanel, withTweaks } from './canvas/BrushPanel'
import { AnyColour, BlockColours } from './canvas/ColourPanel'
import { LayersPanel } from './canvas/LayersPanel'
import { FreeColours, PickK1N0 } from './canvas/K1N0Panel'
import { OnChainPanel } from './canvas/OnChainPanel'

/** the mode of the last visit */
const savedMode = (): Mode => {
  try { return localStorage.getItem(MODE_KEY) === 'kpaint' ? 'kpaint' : 'free' } catch { return 'free' } // private mode
}

// asks the browser, once and silently, not to clear the artwork when it needs room (Firefox would open a question: not there)
let asked = false
const keepStorage = () => {
  if (asked || /Firefox/.test(navigator.userAgent)) return
  asked = true
  navigator.storage?.persist?.().catch(() => undefined)
}

const NOT_OPENED = 'Your last artwork could not be opened. It is still saved: reload the page to try again. Painting here replaces it.'
const NOT_READ = 'This browser did not open its storage. If you left a drawing here, reload the page before you paint: painting replaces it.'

export default function KCanvas() {
  const { design: d, set } = useLab()
  const boxRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<HTMLCanvasElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const projRef = useRef<HTMLInputElement>(null)
  const view3 = useRef<KPaintView | null>(null)
  const [doc, setDoc] = useState<PaintDoc | null>(null)
  const [tick, setTick] = useState(0)
  const [ready, setReady] = useState(false)
  const [glError, setGlError] = useState('')
  const [tool, setTool] = useState<Tool>('brush')
  const [brushId, setBrushId] = useState('ink')
  const [tweaks, setTweaks] = useState<Record<string, BrushSettings>>({})
  const [streamline, setStreamline] = useState(0.3)
  const [colour, setColour] = useState('#0f0d0a')
  const [second, setSecond] = useState('#fbc500')
  const [recent, setRecent] = useState<string[]>([])
  const [freeBg, setFreeBg] = useState('') // '' = the default backdrop
  useEffect(() => { try { const b = localStorage.getItem(BG_KEY); if (b && HEX.test(b)) setFreeBg(b) } catch { /* private mode */ } }, [])
  const pickBg = (c: string) => { setFreeBg(c); try { if (c) localStorage.setItem(BG_KEY, c); else localStorage.removeItem(BG_KEY) } catch { /* private mode */ } }
  const [tolerance, setTolerance] = useState(0.12)
  const [panel, setPanel] = useState<Panel>('brush')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [confirmNew, setConfirmNew] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [device, setDevice] = useState({ touch: false, safari: false, small: false })
  useEffect(() => setDevice({ touch: navigator.maxTouchPoints > 0, safari: /^Apple/.test(navigator.vendor), small: smallDevice() }), [])
  const restored = useRef(false) // the artwork of the last visit is on the clay
  // when the oldest change not saved yet was made (0: all saved), and what the last look at the drawing saw.
  // hold: another artwork is being opened, or the last one could not be: nothing may be written over it
  const saver = useRef({ since: 0, seen: '', drawn: '', hold: false, running: null as Promise<void> | null })
  const [full, setFull] = useState(false)
  const [penOnly, setPenOnly] = useState(false)
  const [symmetry, setSymmetry] = useState(false)
  const [faceLock, setFaceLock] = useState(false) // a stroke stays on the face it starts on
  const [pixelGrid, setPixelGrid] = useState(false) // K PAINT: the on-chain pixels' grid, on screen only
  const [fillStyle, setFillStyle] = useState<LiveSettings['fillStyle']>('solid')
  const [patternSize, setPatternSize] = useState(4) // K PAINT: on-chain pixels; free canvas: ×4 drawing px
  const sideView = useRef(0) // the Side button goes round: right, back, left
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<Mode>('free')
  const modeRef = useRef<Mode>('free')
  modeRef.current = mode
  const coloursRef = useRef<string[]>([]) // of the coloured blocks, for the first frame
  const { account, wallet, access } = useSession()
  const chain = access === 'holder' // painting on a K1N0 is for who holds one; the others have the free canvas
  const { designSource, held, src, setSource, palette, backdrop } = useSources(d, mode, account)
  const paint = useOnChainPaint({ doc, mode, src, palette, account, wallet, setStatus })
  const { setStats, measure, measureLater } = paint
  const [nft, setNft] = useState('') // the NFT's own 3D piece with this paint (srcdoc), or ''
  const nftRef = useRef<HTMLDialogElement>(null)

  const base = brushById(brushId)
  // K PAINT keeps only solid colour: its brushes paint at full strength with a crisp edge, so what is
  // drawn is what the chain keeps (no soft edge, see-through stroke or spray that would turn into specks)
  const brush: Brush = useMemo(() => withTweaks(base, tweaks[brushId], mode), [base, tweaks, brushId, mode])
  const brushes = mode === 'kpaint' ? BRUSHES.filter(b => KPAINT_BRUSHES.includes(b.id)) : BRUSHES
  useEffect(() => { if (mode === 'kpaint' && !KPAINT_BRUSHES.includes(brushId)) setBrushId('ink') }, [mode, brushId])
  const tweak = (o: Partial<BrushSettings>) => setTweaks(t => ({ ...t, [brushId]: { size: brush.size, opacity: brush.opacity, flow: brush.flow, hardness: brush.hardness, ...o } }))
  // a low-priority update: it never holds up the stroke that is starting
  const remember = useCallback((c: string) => startTransition(() => setRecent(r => (r[0] === c ? r : [c, ...r.filter(x => x !== c)].slice(0, 12)))), [])

  // the pointer handlers read the latest settings without re-binding
  const live = useRef<LiveSettings>({ tool, brush, colour, second, streamline, tolerance, penOnly, palette, fillStyle, patternSize })
  live.current = { tool, brush, colour, second, streamline, tolerance, penOnly, palette, fillStyle, patternSize }

  // ── Mount: the document, the 3D view, the last artwork ─────────────────────
  useEffect(() => {
    if (doc) return
    const last = savedMode()
    if (last === 'kpaint' && access === 'checking') return // which canvas to open depends on what the wallet holds
    setMode(chain ? last : 'free')
    setDoc(new PaintDoc())
  }, [doc, access, chain])

  useEffect(() => {
    if (!doc) return
    let alive = true
    let raf = 0
    let ro: ResizeObserver | null = null
    doc.onChange = () => startTransition(() => setTick(t => t + 1)) // the panels follow, never ahead of the paint
    import('@/lib/lab/paint/k3paint').then(async ({ KPaintView }) => {
      if (!alive) return
      let v: KPaintView
      try {
        v = new KPaintView(viewRef.current!, doc)
      } catch (err) {
        console.error('Kanvas: 3D could not start', err)
        setGlError('This browser could not start 3D (WebGL). Try another browser or turn on hardware acceleration.')
        return
      }
      view3.current = v
      v.setColours(coloursRef.current) // before the first frame: its blocks are never of another colour
      const box = boxRef.current!
      let fitted = false
      const size = () => {
        const r = box.getBoundingClientRect()
        if (r.width < 10 || r.height < 10) return
        // phones and tablets: 1.5× is sharp enough and leaves the GPU room for painting
        v.resize(r.width, r.height, Math.min(window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2, window.devicePixelRatio || 1))
        if (!fitted) { v.fit(); fitted = true }
      }
      ro = new ResizeObserver(size)
      ro.observe(box)
      size()
      const loop = () => {
        v.render()
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
      const m = modeRef.current
      if (m === 'kpaint') doc.setPaper(INK)
      const saved = await loadLocal(m === 'kpaint' ? 'kpaint' : 'current').catch(err => { // not the same as nothing saved
        console.error('Kanvas: the storage of this browser did not open', err)
        saver.current.hold = true
        if (alive) setSaveError(NOT_READ)
        return null
      })
      if (saved && alive) {
        try {
          await doc.load(saved)
          const x = saved.extra as { colour?: string; second?: string; recent?: string[]; cam?: { yaw: number; pitch: number; dist: number; target: number[] } } | undefined
          if (x?.colour && HEX.test(x.colour)) setColour(x.colour)
          if (x?.second && HEX.test(x.second)) setSecond(x.second)
          if (Array.isArray(x?.recent)) setRecent(x.recent.filter(c => typeof c === 'string' && HEX.test(c)).slice(0, 12))
          restored.current = true
          setStatus('Your last artwork is back. It is kept in this browser only.')
        } catch (err) { // out of memory, an older or a damaged save: it stays saved until something new is painted
          console.error('Kanvas: the last artwork could not be opened', err)
          saver.current.hold = true
          if (alive) setSaveError(NOT_OPENED)
        }
      }
      if (alive) setReady(true)
    }).catch(err => {
      console.error('Kanvas: could not start', err)
      if (alive) setGlError('Kanvas could not load. Check the connection and reload the page.')
    })
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      ro?.disconnect()
      view3.current?.dispose()
      view3.current = null
    }
  }, [doc])

  // the coloured blocks follow the K1N0 of the Lab
  const colours = useMemo(() => {
    if (mode !== 'kpaint') return blockColours(d)
    const c = [INK, INK, INK, palette[1], INK, palette[2], palette[3]] // the head, in HEAD order
    return c
  }, [mode, d, palette])
  coloursRef.current = colours
  useEffect(() => { view3.current?.setColours(colours) }, [colours.join(), ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // K PAINT: the clay shows only the on-chain bake, also while painting (user, 2026-12-21: no effect the
  // chain will not keep); it is measured between strokes. The colour stays one of the K1N0's four.
  useEffect(() => {
    const v = view3.current
    if (!v) return
    v.preview = mode === 'kpaint' ? ((comp, stroking, boxes, exporting) => {
      const b = bake(comp, palette, PAINT_DENSITY, boxes, !stroking, pixelGrid && !exporting)
      if (!stroking) measure(b)
      else measureLater()
      return { canvas: b.preview, changed: b.changed }
    }) : null
    v.refresh()
  }, [mode, palette, ready, doc, measure, measureLater, pixelGrid])
  useEffect(() => {
    if (mode !== 'kpaint') return
    setColour(c => (palette.includes(c) ? c : palette[1]))
    setSecond(c => (palette.includes(c) ? c : palette[0]))
  }, [mode, palette, ready]) // ready: after the last artwork's colours come back, they too must be this K1N0's
  // the NFT's own 3D piece (viewer of update 6) with this paint: what OpenSea would show
  const openNft = () => {
    if (!doc) return
    const b = bake(doc.comp, palette, PAINT_DENSITY, null, true, false, false)
    return showPiece(b.painted ? paintB64(PAINT_DENSITY, b.runs) : '')
  }
  /** the NFT's 3D piece for the chosen K1N0 with a paint (density · runs, base64; '' for the clay) */
  const showPiece = async (paint: string) => {
    // a K1N0 you hold: its own data as on-chain (look, looks, title) and its number; your design: as in the Lab
    let data = dataHex(src.colours, lookFromDesign(d), 1, '') + 'ffff'
    if (src.id !== null) {
      const id = src.id
      data = await dataOf(id).then(h => h + id.toString(16).padStart(4, '0'), () => dataHex(src.colours, decodeLook('0x0000000001004a64'), 1, '') + 'ffff')
    }
    setNft(viewerHtml3(data, paint))
  }

  useEffect(() => {
    const dlg = nftRef.current
    if (nft && dlg && !dlg.open) dlg.showModal()
  }, [nft])

  // switching mode: keep this artwork, open the other one
  const switchMode = async (next: Mode) => {
    if (!doc || next === mode || busy) return
    setBusy(true)
    const s = saver.current
    await s.running // a save under way belongs to the artwork being left
    const unopened = s.hold // the last artwork could not be opened, and nothing was painted since: it stays saved as it is
    s.hold = true
    const since = s.since
    s.since = 0
    let lost = false
    try {
      const kept = unopened || await saveLocal({ ...(await doc.serialize()), extra: { colour, second, recent } }, mode === 'kpaint' ? 'kpaint' : 'current').then(() => true, () => false)
      // nothing painted is thrown away without asking
      if (!kept && since && !window.confirm('This browser could not save your drawing. Switch all the same, and lose it?')) { s.since = since; return }
      setSaveError('') // it was about the canvas being left
      doc.reset()
      doc.setPaper(next === 'kpaint' ? INK : '#ffffff')
      const saved = await loadLocal(next === 'kpaint' ? 'kpaint' : 'current').catch(() => { lost = true; setSaveError(NOT_READ); return null })
      if (saved) await doc.load(saved).catch(() => { lost = true; setSaveError(NOT_OPENED) })
      try { localStorage.setItem(MODE_KEY, next) } catch { /* private mode */ }
      setMode(next)
      setStats(null)
      if (next === 'kpaint') setPanel('k1n0')
      if (view3.current) view3.current.lastEnd = null // a straight line never starts in the other artwork
      setPatternSize(n => Math.min(n, next === 'kpaint' ? 12 : 24))
      setStatus(next === 'kpaint' ? 'Paint your K1N0: it starts black, and takes the three colours of its blocks. Its background and its blocks never change.' : 'Free canvas: any colour on a white base.')
    } finally { s.hold = lost; s.seen = ''; setBusy(false) }
  }
  // the K1N0 was sold, or its holder logged out: its paint is kept in this browser, and the free canvas opens
  const sentOut = useRef(false) // once: whoever says no to losing an unsaved drawing is not asked again
  useEffect(() => {
    if (chain) sentOut.current = false
    else if (mode === 'kpaint' && ready && !busy && !sentOut.current && access !== 'checking' && access !== 'error') { sentOut.current = true; void switchMode('free') }
  }, [mode, ready, busy, access, chain]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (view3.current) view3.current.symmetry = symmetry }, [symmetry, ready])
  useEffect(() => { if (view3.current) view3.current.faceLock = faceLock }, [faceLock, ready])

  // ── Autosave, quietly, after each change ──────────────────────────────────
  const rev = doc ? doc.layers.map(l => `${l.id}:${l.rev}:${l.visible}:${l.opacity}:${l.blend}:${l.alphaLock}:${l.name}`).join('|') + doc.active : ''
  // A pause of 1.5 s saves; painting without a pause saves every 15 s all the same; leaving saves at once.
  const extra = useRef({ colour, second, recent })
  extra.current = { colour, second, recent }
  const saveArt = useCallback(async () => {
    const s = saver.current
    if (s.running) await s.running // then what was painted meanwhile
    if (!doc || !s.since || s.hold || s.running) return
    const since = s.since
    const slot: SaveSlot = modeRef.current === 'kpaint' ? 'kpaint' : 'current'
    s.since = 0
    s.running = (async () => {
      try {
        await saveLocal({ ...(await doc.serialize()), extra: extra.current }, slot)
        setSaveError('')
        keepStorage()
      } catch { // private mode or full storage
        s.since ||= since
        setSaveError('This browser could not save your artwork (its storage is full or closed). Use Save project to keep it.')
      }
    })()
    await s.running
    s.running = null
  }, [doc])
  useEffect(() => {
    if (!ready || !doc) return
    const s = saver.current
    const now = [rev, colour, second, recent.join()].join('#')
    if (!s.seen) { s.seen = now; s.drawn = rev; return } // what was just opened is already saved
    // the last artwork could not be opened: only painting replaces it, not a colour or a panel
    if (s.hold) { if (busy || rev === s.drawn || !doc.layers.some(l => l.rev > 0)) return; s.hold = false } // nor a new or a renamed layer
    if (s.seen !== now) { s.seen = now; s.since ||= performance.now() }
    if (!s.since) return
    let t = 0
    const save = () => {
      if (doc.stroking || s.running) { t = window.setTimeout(save, 700); return } // never in the middle of a stroke
      void saveArt()
    }
    t = window.setTimeout(save, Math.max(0, Math.min(1500, 15_000 - (performance.now() - s.since))))
    return () => clearTimeout(t)
  }, [rev, ready, doc, colour, second, recent, saveArt, busy])
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') void saveArt() }
    document.addEventListener('visibilitychange', hide)
    return () => { document.removeEventListener('visibilitychange', hide); void saveArt() }
  }, [saveArt])

  // the browser could not keep the drawing: leaving the page asks first (an iPhone does not ask: the message by the canvas does)
  useEffect(() => {
    if (!saveError) return
    const ask = (e: BeforeUnloadEvent) => { if (saver.current.since) e.preventDefault() }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [saveError])

  usePaintInput({ doc, ready, viewRef, ringRef, view3, colours, live, modeRef, sideView, remember, setTool, setColour, setSecond, setSymmetry, setFaceLock, setTweaks })

  // ── Focus mode (fullscreen) ────────────────────────────────────────────────
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  // where the browser's own full screen is missing (iPhone) or in the way (iPad) the studio covers the page: Escape leaves it too
  useEffect(() => {
    if (!full) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement && !document.querySelector('dialog[open]')) setFull(false) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [full])
  const toggleFull = async () => {
    // iPad: Safari leaves its own full screen when a finger or the Pencil sweeps down, which is how one paints
    const ipad = /^Apple/.test(navigator.vendor) && navigator.maxTouchPoints > 1
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (ipad) setFull(f => !f)
      else if (rootRef.current?.requestFullscreen) await rootRef.current.requestFullscreen()
      else setFull(f => !f)
    } catch { setFull(f => !f) }
  }

  // ── Actions ───────────────────────────────────────────────────────────────
  const guard = async (label: string, run: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus(`${label}…`)
    try { await run() } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); setStatus('') } finally { setBusy(false) }
  }
  const name = slug(d.name || 'k1n0')
  const v3 = () => view3.current

  const snapshot = (size: number) => guard('Rendering', async () => {
    const v = v3()
    if (!v) return
    const did = downloadBlob(await v.snapshot(size), `${name}-canvas.png`)
    setStatus(`PNG ${did}, ${size} × ${size} px, as K1N0 is turned now. Turn it first for another angle.`)
  })
  const glb = () => guard('Building the 3D model', async () => {
    const v = v3()
    if (!v) return
    downloadBlob(await v.glb(), `${name}-canvas.glb`)
    setStatus('GLB saved: K1N0 with your artwork as its texture, for any 3D app.')
  })
  const saveProject = () => guard('Saving the project', async () => {
    if (!doc) return
    downloadBlob(await toProjectFile(await doc.serialize(), { colour, second, recent }), `${name}.k1n0art`)
    setStatus('Project saved: open it here later to keep working, layers and all.')
  })
  const openProject = (f: File | undefined) => f && guard('Opening the project', async () => {
    if (!doc) return
    await doc.load(await fromProjectFile(f))
    saver.current.hold = false
    saver.current.since ||= performance.now() // it is the artwork now: saved like one just painted
    setStatus('Project open.')
  })

  const about = mode === 'kpaint'
    ? 'Paint your K1N0: it starts black. Bring it to light with the three colours of its blocks; its background stays as it was revealed, and the blocks never change. What you see is what goes on-chain.'
    : 'Here the black base turns white: K1N0 is your canvas. Turn it, zoom on a part and paint right on it. Its colours stay.'

  return (
    <div ref={rootRef} className="kc" data-full={full || undefined}>
      <header className="kc-head">
        <span className="lab-label">T.09</span>
        <h1 className="lab-tool__title">Kanvas</h1>
        <p className="lab-note"><Zt>{about}</Zt></p>
        {chain && <div className="lab-seg kc-mode" role="group" aria-label="Canvas">
          <button type="button" aria-pressed={mode === 'free'} onClick={() => switchMode('free')} disabled={!ready || busy}>Free canvas</button>
          <button type="button" aria-pressed={mode === 'kpaint'} onClick={() => switchMode('kpaint')} disabled={!ready || busy}><Zt>Paint your K1N0</Zt></button>
        </div>}
      </header>

      <div className="kc-work">
        <div className="kc-tools" role="toolbar" aria-label="Drawing tools">
          {TOOLS.map(t => (
            <button key={t.id} type="button" className="kc-tool" aria-pressed={tool === t.id} title={`${t.name} (${t.key})`} aria-label={`${t.name}, key ${t.key}`} onClick={() => setTool(t.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>
            </button>
          ))}
          <span className="kc-tools__sep" aria-hidden="true" />
          <button type="button" className="kc-tool" aria-pressed={symmetry} title="Mirror (M)" aria-label="Mirror: paint both sides of K1N0 at once, key M" onClick={() => setSymmetry(s => !s)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M9 7L4 12l5 5zM15 7l5 5-5 5z" /></svg>
          </button>
          <button type="button" className="kc-tool" aria-pressed={faceLock} title="Stay on one face (L)" aria-label="Stay on one face: a stroke paints only the face it starts on, for clean edges, key L" onClick={() => setFaceLock(s => !s)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8-4 8 4-8 4zM4 8v8l8 4V12M20 8v8l-8 4" /><path d="M4 8l8 4 8-4" strokeWidth="3" /></svg>
          </button>
          <button type="button" className="kc-swatch" title="Swap colours (X)" aria-label={`Colour ${colour}, second colour ${second}: swap`} onClick={() => { setColour(second); setSecond(colour) }}>
            <span style={{ background: second }} className="kc-swatch__b" />
            <span style={{ background: colour }} className="kc-swatch__a" />
          </button>
        </div>

        <div className="kc-stage">
          <div className="kc-topbar">
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc?.undo()} disabled={!doc?.canUndo} title="Undo (Ctrl+Z, two-finger tap)">Undo</button>
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc?.redo()} disabled={!doc?.canRedo} title="Redo (Ctrl+Shift+Z, three-finger tap)">Redo</button>
            <span className="kc-topbar__sep" aria-hidden="true" />
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.zoom(1.3)} aria-label="Zoom in">+</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.zoom(1 / 1.3)} aria-label="Zoom out">−</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.turn(-45)} aria-label="Turn left">⟲</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.turn(45)} aria-label="Turn right">⟳</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.fit()} title="Whole K1N0 (0)">Fit</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.view('top')} title="Straight from the top (1)">Top</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => v3()?.view('front')} title="Straight from the front (2)">Front</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => { sideView.current++; v3()?.view(SIDES[sideView.current % 3]) }} title="A side, then the back, then the other side (3)">Side</button>
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={toggleFull}>{full ? 'Exit full view' : 'Full view'}</button>
          </div>
          <div ref={boxRef} className="kc-view" data-tool={tool} style={mode === 'kpaint' ? { background: backdrop } : freeBg ? { background: freeBg } : undefined}>
            <canvas
              ref={viewRef}
              className="kc-canvas"
              tabIndex={0}
              role="img"
              aria-label={`K1N0 in 3D, ${mode === 'kpaint' ? 'its black base ready to paint with the three colours of its blocks' : 'its black base white and ready to paint'}. Paint with a pen, a mouse or a finger. Right-drag or two fingers turn it, the wheel or a pinch zooms, a two-finger tap undoes. Arrow keys turn it.`}
            />
            <div ref={ringRef} className="kc-ring" aria-hidden="true" />
            {!ready && !glError && <p className="kc-loading">Shaping K1N0…</p>}
            {glError && <p className="kc-loading lab-error" role="alert">{glError}</p>}
          </div>
          {saveError && <p className="lab-error" role="alert">{saveError}</p>}
          <p className="lab-note kc-hint">
            <span className="kc-hint__about"><Zt>{about}</Zt> </span>{/* phones: here, so the canvas starts higher */}
            Paint with the left button, a pen or a finger. Turn: right-drag, Space-drag, one finger with a pen in use, or the Turn tool (H). Zoom: wheel or pinch, towards the point under the pointer. Pan: middle button or Shift + right-drag. Pen pressure sets size and flow.
          </p>
        </div>

        <div className="kc-panel">
          <div className="lab-seg kc-tabs" role="tablist" aria-label="Panels">
            {PANELS.map(p => (
              <button key={p.value} type="button" role="tab" aria-selected={panel === p.value} onClick={() => setPanel(p.value)}>{p.label}</button>
            ))}
          </div>

          {panel === 'brush' && (
            <BrushPanel mode={mode} tool={tool} setTool={setTool} brushes={brushes} brush={brush} brushId={brushId} setBrushId={setBrushId}
              tweaks={tweaks} tweak={tweak} resetTweaks={() => setTweaks(t => { const n = { ...t }; delete n[brushId]; return n })}
              streamline={streamline} setStreamline={setStreamline} penOnly={penOnly} setPenOnly={setPenOnly}
              fillStyle={fillStyle} setFillStyle={setFillStyle} patternSize={patternSize} setPatternSize={setPatternSize}
              tolerance={tolerance} setTolerance={setTolerance} />
          )}
          {panel === 'colour' && (mode === 'kpaint'
            ? <BlockColours colour={colour} setColour={setColour} remember={remember} palette={palette} whose={src.id === null ? 'your K1N0' : src.label} />
            : <AnyColour colour={colour} setColour={setColour} remember={remember} recent={recent} />)}
          {panel === 'layers' && doc && <LayersPanel doc={doc} colour={colour} remember={remember} />}
          {panel === 'k1n0' && (mode === 'kpaint'
            ? <PickK1N0 designSource={designSource} held={held} src={src} setSource={setSource} account={account} />
            : <FreeColours freeBg={freeBg} pickBg={pickBg} colours={colours}
                setBlock={(i, c) => set(x => ({ ...x, head: { ...x.head, useFill: false, cubes: x.head.cubes.map((v, k) => (k === i ? c : v)) } }), `kc-cube-${i}`)} />)}
          {mode === 'kpaint' && <OnChainPanel paint={paint} src={src} ready={ready} pixelGrid={pixelGrid} setPixelGrid={setPixelGrid} openNft={openNft} />}

          {mode === 'kpaint' && (
            <KSkins comp={() => doc?.comp ?? null} palette={palette} version={tick} heldId={src.id} onPreview={showPiece}
              onWorn={id => { if (src.id === id) paint.setChainPainted(true) }} onStatus={setStatus} />
          )}

          <Section title="Export">
            <div className="lab-row kc-layerbar">
              <button type="button" className="lab-btn lab-btn--primary" aria-disabled={busy || undefined} onClick={() => snapshot(2048)}>PNG 2048</button>
              {!device.small && <button type="button" className="lab-btn" aria-disabled={busy || undefined} onClick={() => snapshot(4096)}>PNG 4096</button>}
              <button type="button" className="lab-btn" aria-disabled={busy || undefined} onClick={glb}>GLB</button>
            </div>
            <div className="lab-row kc-layerbar">
              <button type="button" className="lab-btn lab-btn--sm" aria-disabled={busy || undefined} onClick={saveProject}>Save project</button>
              {confirmOpen ? (
                <>
                  <button type="button" className="lab-btn lab-btn--sm" autoFocus onClick={() => { setConfirmOpen(false); projRef.current?.click() }}>Replace this drawing</button>
                  <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmOpen(false)}>Keep it</button>
                </>
              ) : (
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => { if (doc?.canUndo || restored.current) setConfirmOpen(true); else projRef.current?.click() }}>Open project</button>
              )}
              {confirmNew ? (
                <>
                  <button type="button" className="lab-btn lab-btn--sm" autoFocus onClick={() => { doc?.reset(); restored.current = false; setConfirmNew(false); setStatus('New canvas. The last one is gone unless you saved the project.') }}>Yes, start over</button>
                  <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmNew(false)}>Keep it</button>
                </>
              ) : (
                <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmNew(true)}>New canvas</button>
              )}
            </div>
            <p className="lab-note">PNG pictures K1N0 as you turned it, on a transparent background. GLB is the painted 3D model. A project (.k1n0art) keeps every layer to keep working later. Your artwork stays in this browser{device.safari ? ', and Safari forgets it after a week without a visit: Save project keeps it for good' : ''}. Nothing is uploaded{mode === 'kpaint' && KPAINT.live ? ', and nothing goes on-chain unless you save it there' : ', nothing goes on-chain'}.{mode === 'kpaint' ? ' "New canvas" takes it back to the clay.' : ''}</p>
            <p className="lab-status" role="status">{status}</p>
            {error && <p className="lab-error" role="alert">{error}</p>}
            {saveError && <p className="lab-error">{saveError}</p>}
          </Section>
        </div>
      </div>

      {chain && <dialog ref={nftRef} className="kc-nft" aria-label="Your K1N0 as its NFT shows it" onClose={() => setNft('')} onCancel={() => setNft('')}>
        <div className="kc-nft__head">
          <span className="lab-label"><Zt>As the NFT shows it · drag to turn it</Zt></span>
          <button type="button" className="lab-btn lab-btn--sm" onClick={() => nftRef.current?.close()}>Close</button>
        </div>
        {nft && <iframe className="kc-nft__piece" title="Your K1N0 as its NFT shows it" srcDoc={nft} sandbox="allow-scripts" />}
      </dialog>}

      <input ref={projRef} type="file" accept={device.touch ? undefined : '.k1n0art,application/json'} /* the pickers of tablets do not know .k1n0art and would grey the file out */ hidden onChange={e => { openProject(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
