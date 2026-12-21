'use client'
// T.09 K Canvas: a drawing studio on K1N0 in 3D. Turn it, zoom on the part to work on, paint right on
// the clay: pressure-sensitive brushes, layers with blend modes, symmetry, fill, eyedropper, history,
// gestures for tablets. Two modes, each with its own saved artwork:
// - Free canvas: the black base (the X and the four black head blocks) turns white and takes any colour.
// - Paint your K1N0 (K PAINT): the base starts ink and takes only the three colours of the K1N0's blocks
//   (its background stays as revealed); the three
//   coloured blocks never change. The Lab bakes it as it would be stored on-chain (70 px per block face,
//   four slots) and shows its size and cost (paint/onchain.ts). Storing it comes with renderer update 6.
// Off-chain for now: the art stays in this browser (and in project files).
import Link from 'next/link'
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLab } from '@/lib/lab/store'
import { downloadBlob, slug } from '@/lib/lab/export'
import { K1N0_PALETTE } from '@/lib/lab/base'
import type { KDesign } from '@/lib/lab/design'
import { BRUSHES, brushById, drawDab, stampOf, type Brush } from '@/lib/lab/paint/brushes'
import { BLENDS, MAX_LAYERS, PaintDoc, type Blend, type FillPattern } from '@/lib/lab/paint/engine'
import { DENSITY } from '@/lib/lab/paint/atlas'
import { fromProjectFile, loadLocal, saveLocal, toProjectFile, type SaveSlot } from '@/lib/lab/paint/save'
import { bake, fitsOnChain, INK, MAX_TOTAL_BYTES, paintB64, paintGas, PAINT_DENSITY, SLOT_NAMES, type Baked } from '@/lib/lab/paint/onchain'
import { paintImage } from '@/lib/lab/paint/image'
import { viewerHtml as viewerHtml3 } from '@/lib/lab/k1n0-viewer3'
import { coloursFrom, coloursFromDesign, dataHex, decodeLook, K1N0, lookFromDesign, type Colours } from '@/lib/lab/onchain'
import { dataOf, ensureChain, explain, isPainted, KPAINT, ownedBy, rpc, sendClear, sendPaint, txUrl, waitTx } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { Zt } from './Zt'
import type { KPaintView } from '@/lib/lab/paint/k3paint'
import { Range, Section } from './controls'
import ColorWheel from './ColorWheel'
import KSkins from './KSkins'

type Tool = 'brush' | 'eraser' | 'fill' | 'pick' | 'orbit'
const TOOLS: { id: Tool; name: string; key: string; icon: string }[] = [
  { id: 'brush', name: 'Brush', key: 'B', icon: 'M4 20c3 0 5-2 5-4.5S7.5 12 6 13s-2 4-2 7zm4.5-6.5L19 3l2 2L10.5 15.5' },
  { id: 'eraser', name: 'Eraser', key: 'E', icon: 'M8 20h12M4.5 14.5l8-8 6 6-6.5 6.5H8.5zM9 10l6 6' },
  { id: 'fill', name: 'Fill', key: 'G', icon: 'M5 11l6-6 8 8-6 6zM19 15s2 2.3 2 3.5a2 2 0 01-4 0c0-1.2 2-3.5 2-3.5zM11 5L8 2' },
  { id: 'pick', name: 'Eyedropper', key: 'I', icon: 'M14 4l6 6-2 2-6-6zM13 7l-8 8v4h4l8-8' },
  { id: 'orbit', name: 'Turn K1N0', key: 'H', icon: 'M12 4a8 8 0 018 8M12 20a8 8 0 01-8-8M20 12l-2.5-2.5M20 12l2-3M4 12l2.5 2.5M4 12l-2 3M12 9a3 3 0 100 6 3 3 0 000-6z' },
]
const PANELS = [
  { value: 'brush', label: 'Brush' },
  { value: 'colour', label: 'Colour' },
  { value: 'layers', label: 'Layers' },
  { value: 'k1n0', label: 'K1N0' },
] as const
type Panel = (typeof PANELS)[number]['value']
type BrushSettings = Pick<Brush, 'size' | 'opacity' | 'flow' | 'hardness'>
const HEX = /^#[0-9a-f]{6}$/i
type Mode = 'free' | 'kpaint'
const SIDES = ['right', 'back', 'left'] as const
/** the brushes K PAINT offers: solid ones (the soft, grainy and sprayed ones have no on-chain form) */
const KPAINT_BRUSHES = ['ink', 'marker', 'nib', 'pixel']
const MODE_KEY = 'klab:canvas-mode'
const BG_KEY = 'klab:canvas-bg' // the free canvas's background (user, 2026-12-21: any colour, it is the free tool)
/** The K1N0 whose colours K PAINT uses: the Lab's design, or one the visitor holds */
interface Source { label: string; colours: Colours; id: number | null }
const hexToRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
/** The palette colour nearest to `hex` (K PAINT takes only its four) */
function nearest(hex: string, pal: string[]): string {
  const [r, g, b] = hexToRgb(hex)
  let best = pal[0], bd = Infinity
  for (const p of pal) { const [R, G, B] = hexToRgb(p); const d = 2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (b - B) ** 2; if (d < bd) { bd = d; best = p } }
  return best
}

function blockColours(d: KDesign): string[] {
  return d.head.cubes.map(c => (d.head.useFill && d.head.fill.kind === 'solid' ? d.head.fill.a : c))
}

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
  const [full, setFull] = useState(false)
  const [penOnly, setPenOnly] = useState(false)
  const [symmetry, setSymmetry] = useState(false)
  const [faceLock, setFaceLock] = useState(false) // a stroke stays on the face it starts on
  const [pixelGrid, setPixelGrid] = useState(false) // K PAINT: the on-chain pixels' grid, on screen only
  const [fillStyle, setFillStyle] = useState<'solid' | FillPattern['kind']>('solid')
  const [patternSize, setPatternSize] = useState(4) // K PAINT: on-chain pixels; free canvas: ×4 drawing px
  const sideView = useRef(0) // the Side button goes round: right, back, left
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<Mode>('free')
  const modeRef = useRef<Mode>('free')
  modeRef.current = mode
  const { account, wallet } = useSession()
  const designSource = useMemo<Source>(() => ({ label: 'Your design in the Lab', colours: coloursFromDesign(d).colours, id: null }), [d])
  const [held, setHeld] = useState<Source[] | null>(null)
  const [source, setSource] = useState<Source | null>(null)
  const src = source ?? designSource
  // K PAINT's four colours: ink, then the K1N0's centre, front left and front right blocks. Its background
  // stays as revealed (user, 2026-12-21): it is the backdrop, never paint.
  const palette = useMemo(() => [INK, ...src.colours.slice(1).map(c => K1N0[c])], [src])
  const backdrop = K1N0[src.colours[0]]
  // stale: a stroke is being drawn, its size is measured when it ends (Save waits for it)
  const [stats, setStats] = useState<{ bytes: number; image: number; painted: number; stale?: boolean } | null>(null)
  const measuring = useRef(false)
  const lastSlots = useRef<Uint8Array | null>(null) // the latest bake, for the NFT preview and saving
  /** a bake's on-chain size: the paint and the image saved with it */
  const measureSeq = useRef(0) // the image is compressed after the bake: only the latest one is shown
  const measure = useCallback((b: Baked) => {
    measuring.current = false
    lastSlots.current = b.slots
    const n = ++measureSeq.current
    if (!b.painted) return setStats({ bytes: 0, image: 0, painted: 0 })
    paintImage(b.runs).then(img => { if (measureSeq.current === n) setStats({ bytes: b.bytes, image: img.length, painted: b.painted }) }, () => undefined)
  }, [])
  // the chosen K1N0 has K PAINT on-chain: null while it is read, 'unknown' if it could not be read
  const [chainPainted, setChainPainted] = useState<boolean | 'unknown' | null>(null)
  const [saving, setSaving] = useState('')
  const [savedHash, setSavedHash] = useState('')
  const [chainError, setChainError] = useState('')
  const [confirmClay, setConfirmClay] = useState(false)
  const [nft, setNft] = useState('') // the NFT's own 3D piece with this paint (srcdoc), or ''
  const nftRef = useRef<HTMLDialogElement>(null)
  const [gasPrice, setGasPrice] = useState<bigint | null>(null)

  const base = brushById(brushId)
  // K PAINT keeps only solid colour: its brushes paint at full strength with a crisp edge, so what is
  // drawn is what the chain keeps (no soft edge, see-through stroke or spray that would turn into specks)
  const brush: Brush = useMemo(() => {
    const b = { ...base, ...tweaks[brushId] }
    return mode === 'kpaint' ? { ...b, opacity: 1, flow: 1, hardness: 1, minFlow: 1 } : b
  }, [base, tweaks, brushId, mode])
  const brushes = mode === 'kpaint' ? BRUSHES.filter(b => KPAINT_BRUSHES.includes(b.id)) : BRUSHES
  useEffect(() => { if (mode === 'kpaint' && !KPAINT_BRUSHES.includes(brushId)) setBrushId('ink') }, [mode, brushId])
  const tweak = (o: Partial<BrushSettings>) => setTweaks(t => ({ ...t, [brushId]: { size: brush.size, opacity: brush.opacity, flow: brush.flow, hardness: brush.hardness, ...o } }))
  // a low-priority update: it never holds up the stroke that is starting
  const remember = useCallback((c: string) => startTransition(() => setRecent(r => (r[0] === c ? r : [c, ...r.filter(x => x !== c)].slice(0, 12)))), [])

  // the pointer handlers read the latest settings without re-binding
  const live = useRef({ tool, brush, colour, second, streamline, tolerance, penOnly, palette: [INK] as string[], fillStyle, patternSize })
  live.current = { tool, brush, colour, second, streamline, tolerance, penOnly, palette, fillStyle, patternSize }

  // ── Mount: the document, the 3D view, the last artwork ─────────────────────
  useEffect(() => {
    try { if (localStorage.getItem(MODE_KEY) === 'kpaint') setMode('kpaint') } catch { /* private mode */ }
    setDoc(new PaintDoc())
  }, [])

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
        console.error('K Canvas: 3D could not start', err)
        setGlError('This browser could not start 3D (WebGL). Try another browser or turn on hardware acceleration.')
        return
      }
      view3.current = v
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
      let m: Mode = 'free'
      try { if (localStorage.getItem(MODE_KEY) === 'kpaint') m = 'kpaint' } catch { /* private mode */ }
      if (m === 'kpaint') doc.setPaper(INK)
      const saved = await loadLocal(m === 'kpaint' ? 'kpaint' : 'current')
      if (saved && alive) {
        try {
          await doc.load(saved)
          const x = saved.extra as { colour?: string; second?: string; recent?: string[]; cam?: { yaw: number; pitch: number; dist: number; target: number[] } } | undefined
          if (x?.colour && HEX.test(x.colour)) setColour(x.colour)
          if (x?.second && HEX.test(x.second)) setSecond(x.second)
          if (Array.isArray(x?.recent)) setRecent(x.recent.filter(c => typeof c === 'string' && HEX.test(c)).slice(0, 12))
          setStatus('Your last artwork is back. It is kept in this browser only.')
        } catch { /* an older or damaged save: start fresh */ }
      }
      if (alive) setReady(true)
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
  useEffect(() => { view3.current?.setColours(colours) }, [colours.join(), ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // K PAINT: the clay shows only the on-chain bake, also while painting (user, 2026-12-21: no effect the
  // chain will not keep); it is measured between strokes. The colour stays one of the five.
  useEffect(() => {
    const v = view3.current
    if (!v) return
    v.preview = mode === 'kpaint' ? ((comp, stroking, boxes, exporting) => {
      const b = bake(comp, palette, PAINT_DENSITY, boxes, !stroking, pixelGrid && !exporting)
      if (!stroking) measure(b)
      else if (!measuring.current) { measuring.current = true; measureSeq.current++; setStats(s => (s ? { ...s, stale: true } : s)) }
      return { canvas: b.preview, changed: b.changed }
    }) : null
    v.refresh()
  }, [mode, palette, ready, doc, measure, pixelGrid])
  useEffect(() => {
    if (mode !== 'kpaint') return
    setColour(c => (palette.includes(c) ? c : palette[1]))
    setSecond(c => (palette.includes(c) ? c : palette[0]))
  }, [mode, palette, ready]) // ready: after the last artwork's colours come back, they too must be this K1N0's
  // the gas price, once, for the cost estimate
  useEffect(() => {
    if (mode !== 'kpaint' || gasPrice !== null) return
    rpc<string>('eth_gasPrice', []).then(h => setGasPrice(BigInt(h)), () => undefined)
  }, [mode, gasPrice])
  // the K1N0 the visitor holds (logged in), to paint one of them
  useEffect(() => {
    setHeld(null)
    if (mode !== 'kpaint' || !account) return
    let alive = true
    ownedBy(account).then(async ids => {
      // read in parallel, a few at a time (a public RPC limits bursts); a large collection shows its first 120
      const list: Source[] = []
      const some = ids.slice(0, 120)
      for (let i = 0; i < some.length && alive; i += 12) {
        const part = await Promise.all(some.slice(i, i + 12).map(async id => ({ label: `K1N0 #${id}`, colours: coloursFrom('0x' + (await dataOf(id)).slice(2, 10)), id })))
        list.push(...part)
      }
      if (alive) setHeld(list)
    }, () => { if (alive) setHeld([]) })
    return () => { alive = false }
  }, [mode, account])
  // another account (or none): a K1N0 chosen from the previous one is no longer theirs to paint
  useEffect(() => { setSource(null) }, [account])

  // the NFT's own 3D piece (viewer of update 6) with this paint: what OpenSea would show
  const openNft = () => {
    if (!doc) return
    const b = bake(doc.comp, palette, PAINT_DENSITY, null, true, false, false)
    lastSlots.current = b.slots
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

  // ── Saving on-chain (K PAINT): the holder of the chosen K1N0, for the gas only ──
  useEffect(() => {
    setChainPainted(null)
    setConfirmClay(false)
    setSavedHash('')
    setChainError('')
    if (mode !== 'kpaint' || !KPAINT.live || src.id === null) return
    let alive = true
    isPainted(src.id).then(p => { if (alive) setChainPainted(p) }, () => { if (alive) setChainPainted('unknown') })
    return () => { alive = false }
  }, [mode, src.id])
  const plain = (m: string) => Object.assign(new Error(m), { explained: true })
  const chosen = useRef<number | null>(null) // the K1N0 chosen now, for answers that come back later
  chosen.current = mode === 'kpaint' ? src.id : null
  const onChain = async (what: 'paint' | 'clay') => {
    if (!doc || src.id === null || saving) return
    const id = src.id
    const here = () => chosen.current === id // still this K1N0 on screen
    setChainError('')
    setSavedHash('')
    setConfirmClay(false)
    try {
      if (!account || !wallet) throw plain('Log in (top bar) with the wallet that holds this K1N0.')
      let runs: Uint8Array = new Uint8Array(0), image: Uint8Array = new Uint8Array(0)
      if (what === 'paint') {
        const b = bake(doc.comp, palette, PAINT_DENSITY, null, true, false, false)
        if (!b.painted) throw plain('Nothing painted yet: paint a stroke first.')
        runs = b.runs
        image = await paintImage(runs)
        if (!fitsOnChain(runs.length, image.length)) throw plain('Too detailed to save on-chain. Simplify it a little: fewer tiny marks, more flat areas.')
      }
      setSaving('Checking…')
      await ensureChain(wallet.provider)
      setSaving('Confirm in your wallet…')
      const h = what === 'paint' ? await sendPaint(wallet.provider, account, id, runs, image) : await sendClear(wallet.provider, account, id)
      if (here()) setSavedHash(h)
      setSaving(`Saving on K1N0 #${id}…`)
      await waitTx(h)
      if (here()) setChainPainted(what === 'paint')
      setStatus(what === 'paint' ? `Saved on K1N0 #${id}. Marketplaces show it at their next refresh.` : `K1N0 #${id} is back to its clay.`)
    } catch (e) {
      const m = explain(e)
      if (here()) {
        setChainError(m)
        isPainted(id).then(p => { if (here()) setChainPainted(p) }, () => undefined) // it may have landed anyway
      } else setStatus(`K1N0 #${id}: ${m}`)
    } finally {
      setSaving('')
    }
  }
  useEffect(() => {
    const dlg = nftRef.current
    if (nft && dlg && !dlg.open) dlg.showModal()
  }, [nft])

  // switching mode: keep this artwork, open the other one
  const switchMode = async (next: Mode) => {
    if (!doc || next === mode || busy) return
    setBusy(true)
    try {
      await saveLocal({ ...(await doc.serialize()), extra: { colour, second, recent } }, mode === 'kpaint' ? 'kpaint' : 'current').catch(() => undefined)
      doc.reset()
      doc.setPaper(next === 'kpaint' ? INK : '#ffffff')
      const saved = await loadLocal(next === 'kpaint' ? 'kpaint' : 'current')
      if (saved) await doc.load(saved).catch(() => undefined)
      try { localStorage.setItem(MODE_KEY, next) } catch { /* private mode */ }
      setMode(next)
      setStats(null)
      if (next === 'kpaint') setPanel('k1n0')
      if (view3.current) view3.current.lastEnd = null // a straight line never starts in the other artwork
      setPatternSize(n => Math.min(n, next === 'kpaint' ? 12 : 24))
      setStatus(next === 'kpaint' ? 'Paint your K1N0: it starts black, and takes the three colours of its blocks. Its background and its blocks never change.' : 'Free canvas: any colour on a white base.')
    } finally { setBusy(false) }
  }
  useEffect(() => { if (view3.current) view3.current.symmetry = symmetry }, [symmetry, ready])
  useEffect(() => { if (view3.current) view3.current.faceLock = faceLock }, [faceLock, ready])

  // ── Autosave, quietly, after each change ──────────────────────────────────
  const rev = doc ? doc.layers.map(l => `${l.id}:${l.rev}:${l.visible}:${l.opacity}:${l.blend}:${l.alphaLock}:${l.name}`).join('|') + doc.active : ''
  useEffect(() => {
    if (!ready || !doc) return
    let t = 0
    const save = async () => {
      if (doc.stroking) { t = window.setTimeout(save, 700); return } // never in the middle of a stroke
      try { await saveLocal({ ...(await doc.serialize()), extra: { colour, second, recent } }, (modeRef.current === 'kpaint' ? 'kpaint' : 'current') as SaveSlot) } catch { /* private mode or full storage */ }
    }
    t = window.setTimeout(save, 1500)
    return () => clearTimeout(t)
  }, [rev, ready, doc, colour, second, recent])

  // ── Pointer input: pen, mouse, touch, gestures ─────────────────────────────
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
      c.focus({ preventScroll: true })
      reRect() // once per touch: the page above may have moved since (text, panels) without a scroll or resize
      const [x, y] = local(e)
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
      doc.beginStroke(L.brush, L.colour, L.tool === 'eraser')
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
      if (!v) return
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
          if (gesture && gesture.n >= 2 && performance.now() - gesture.t < 320 && gesture.moved < 24) {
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
        if (e.type === 'pointercancel') doc.cancelStroke()
        else {
          const [px, py] = local(e)
          v.strokeAt(px, py, smooth.p, live.current.brush)
          doc.endStroke()
        }
      }
      mode = 'none'
      drawId = -1
      smooth = null
    }

    const leave = () => { ring.style.display = 'none' }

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
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.type === 'keyup') return
      const v = view3.current
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) doc.redo(); else doc.undo(); return }
      if (mod && k === 'y') { e.preventDefault(); doc.redo(); return }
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
    c.addEventListener('wheel', wheel, { passive: false })
    c.addEventListener('contextmenu', noMenu)
    c.addEventListener('touchstart', noTouch, { passive: false })
    window.addEventListener('keydown', keys)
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
      c.removeEventListener('wheel', wheel)
      c.removeEventListener('contextmenu', noMenu)
      c.removeEventListener('touchstart', noTouch)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('keyup', keys)
      window.removeEventListener('scroll', reRect, { capture: true })
      window.removeEventListener('resize', reRect)
      rectRO.disconnect()
    }
    // colours: read for the eyedropper on the coloured blocks
  }, [doc, ready, colours.join(), remember]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Focus mode (fullscreen) ────────────────────────────────────────────────
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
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
    downloadBlob(await v.snapshot(size), `${name}-canvas.png`)
    setStatus(`PNG saved, ${size} × ${size} px, as K1N0 is turned now. Turn it first for another angle.`)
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
    setStatus('Project open.')
  })

  const layers = doc?.info() ?? []
  const active = doc?.active ?? 0
  const activeLayer = layers[active]

  return (
    <div ref={rootRef} className="kc" data-full={full || undefined}>
      <header className="kc-head">
        <span className="lab-label">T.09</span>
        <h1 className="lab-tool__title">K Canvas</h1>
        <p className="lab-note"><Zt>{mode === 'kpaint'
          ? 'Paint your K1N0: it starts black. Bring it to light with the three colours of its blocks; its background stays as it was revealed, and the blocks never change. What you see is what goes on-chain.'
          : 'Here the black base turns white: K1N0 is your canvas. Turn it, zoom on a part and paint right on it. Its colours stay.'}</Zt></p>
        <div className="lab-seg kc-mode" role="group" aria-label="Canvas">
          <button type="button" aria-pressed={mode === 'free'} onClick={() => switchMode('free')} disabled={!ready || busy}>Free canvas</button>
          <button type="button" aria-pressed={mode === 'kpaint'} onClick={() => switchMode('kpaint')} disabled={!ready || busy}><Zt>Paint your K1N0</Zt></button>
        </div>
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
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-pressed={full} onClick={toggleFull}>{full ? 'Exit full view' : 'Full view'}</button>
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
          <p className="lab-note kc-hint">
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
            <Section title={tool === 'fill' ? 'Fill' : tool === 'eraser' ? 'Eraser' : 'Brush'}>
              {tool === 'fill' ? (
                <>
                  <div className="lab-seg kc-fillstyle" role="group" aria-label="Fill style">
                    {(['solid', 'stripes', 'dots', 'checker'] as const).map(f => (
                      <button key={f} type="button" aria-pressed={fillStyle === f} onClick={() => setFillStyle(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
                    ))}
                  </div>
                  {fillStyle !== 'solid' && (
                    <Range label="Pattern size" min={1} max={mode === 'kpaint' ? 12 : 24} step={1} value={patternSize} format={v => (mode === 'kpaint' ? `${v} on-chain px` : `${v * 4} px`)} onChange={setPatternSize} />
                  )}
                  <Range label="Tolerance" min={0} max={0.6} step={0.01} value={tolerance} format={v => `${Math.round(v * 100)}%`} onChange={setTolerance} />
                  {fillStyle !== 'solid' && <p className="lab-note">The pattern uses your two colours (X swaps them) and starts from the face&apos;s corner{mode === 'kpaint' ? ', on the on-chain pixels' : ''}.</p>}
                  <p className="lab-note">Tap a face: it fills up to the lines you drew. Each face of each block fills on its own. For the whole base at once, use Base coat in Layers.</p>
                </>
              ) : (
                <>
                  <div className="kc-brushes" role="radiogroup" aria-label="Brush">
                    {brushes.map(b => (
                      <button key={b.id} type="button" role="radio" aria-checked={brushId === b.id} className="kc-brush" onClick={() => { setBrushId(b.id); if (tool !== 'eraser') setTool('brush') }}>
                        <BrushSample b={mode === 'kpaint' ? { ...b, ...tweaks[b.id], opacity: 1, flow: 1, hardness: 1, minFlow: 1 } : { ...b, ...tweaks[b.id] }} />
                        <span>{b.name}</span>
                      </button>
                    ))}
                  </div>
                  <Range label="Size" min={1} max={400} step={1} value={brush.size} format={v => `${Math.round(v)} px`} onChange={size => tweak({ size })} />
                  {mode === 'free' && <>
                    <Range label="Opacity" min={0.02} max={1} step={0.01} value={brush.opacity} format={v => `${Math.round(v * 100)}%`} onChange={opacity => tweak({ opacity })} />
                    <Range label="Flow" min={0.02} max={1} step={0.01} value={brush.flow} format={v => `${Math.round(v * 100)}%`} onChange={flow => tweak({ flow })} />
                  </>}
                  {mode === 'free' && (brush.shape === 'round' || brush.shape === 'grain') && (
                    <Range label="Hardness" min={0} max={1} step={0.01} value={brush.hardness} format={v => `${Math.round(v * 100)}%`} onChange={hardness => tweak({ hardness })} />
                  )}
                  <Range label="Streamline" min={0} max={1} step={0.01} value={streamline} format={v => `${Math.round(v * 100)}%`} onChange={setStreamline} />
                  <div className="lab-row kc-layerbar">
                    <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setTweaks(t => { const n = { ...t }; delete n[brushId]; return n })}>Reset brush</button>
                    <label className="kc-check"><input type="checkbox" checked={penOnly} onChange={e => setPenOnly(e.target.checked)} /> Paint with the pen only</label>
                  </div>
                  {mode === 'kpaint' && <p className="lab-note"><Zt>{`Solid colour only, as the chain keeps it: what you see while you paint is what K1N0 will wear, ${PAINT_DENSITY} px per block face.`}</Zt></p>}
                  <p className="lab-note">The size is on screen: zoom in for fine lines, out for broad strokes. Near an edge the brush wraps onto the next face (or stays on its face with L). Shift-click draws a straight line from where the last stroke ended. [ and ] change the size; 1, 2 and 3 show the top, the front and the sides.</p>
                </>
              )}
            </Section>
          )}

          {panel === 'colour' && mode === 'kpaint' && (
            <Section title="Colour">
              <p className="lab-note"><Zt>{`Only ${src.label === designSource.label ? 'your K1N0' : src.label}'s three block colours, and ink: its background stays as it was revealed. On-chain each colour is a slot, so the paint always shows in the K1N0's own colours.`}</Zt></p>
              <div className="kc-slots" role="radiogroup" aria-label="Paint colour">
                {/* each colour once: blocks that share a colour give one paint colour (as a merge adds only new ones) */}
                {palette.map((c, i) => palette.indexOf(c) !== i ? null : (
                  <button key={i} type="button" role="radio" aria-checked={colour === c} className="kc-slot" onClick={() => { setColour(c); remember(c) }}>
                    <i style={{ background: c }} /><span>{palette.map((x, k) => (x === c ? SLOT_NAMES[k] : '')).filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
              </div>
              <p className="lab-note">X swaps the two colours, D resets them. The eyedropper (I) snaps to the nearest of these.</p>
            </Section>
          )}

          {panel === 'colour' && mode === 'free' && (
            <Section title="Colour">
              <ColorWheel value={colour} onChange={setColour} />
              <span className="lab-label">K1N0 palette</span>
              <div className="kc-swatches">
                {[...K1N0_PALETTE, '#ffffff'].map(c => (
                  <button key={c} type="button" className="kc-sw" style={{ background: c }} aria-label={`Use ${c}`} aria-pressed={colour === c} onClick={() => { setColour(c); remember(c) }} />
                ))}
              </div>
              {recent.length > 0 && (
                <>
                  <span className="lab-label">Recent</span>
                  <div className="kc-swatches">
                    {recent.map(c => <button key={c} type="button" className="kc-sw" style={{ background: c }} aria-label={`Use ${c}`} aria-pressed={colour === c} onClick={() => setColour(c)} />)}
                  </div>
                </>
              )}
              <p className="lab-note">The eyedropper (I) picks any colour on K1N0, its coloured blocks too. X swaps the two colours, D resets them.</p>
            </Section>
          )}

          {panel === 'layers' && doc && (
            <Section title="Layers" aside={<span className="lab-label">{layers.length}/{MAX_LAYERS}</span>}>
              <div className="lab-row kc-layerbar">
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.addLayer()} disabled={layers.length >= MAX_LAYERS}>New</button>
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.duplicate()} disabled={layers.length >= MAX_LAYERS}>Duplicate</button>
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.mergeDown()} disabled={active === 0}>Merge down</button>
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => { doc.fillLayer(colour); remember(colour) }} title="Cover the whole base in the colour">Base coat</button>
              </div>
              <ol className="kc-layers" aria-label="Layers, top first">
                {layers.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => (
                  <li key={l.id} className="kc-layer" data-active={i === active || undefined}>
                    <button type="button" className="kc-layer__eye" aria-pressed={l.visible} aria-label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`} onClick={() => doc.setLayer(i, { visible: !l.visible })}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={l.visible ? 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z' : 'M3 3l18 18M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.7M6.6 6.6A17 17 0 002 12s4 7 10 7a9.6 9.6 0 005.4-1.6'} /></svg>
                    </button>
                    <button type="button" className="kc-layer__main" aria-current={i === active || undefined} onClick={() => doc.select(i)}>
                      <LayerThumb doc={doc} index={i} rev={l.rev} />
                      <span className="kc-layer__name">{l.name}</span>
                      {l.alphaLock && <span className="lab-label" title="Transparency locked">α</span>}
                      {l.blend !== 'source-over' && <span className="lab-label">{BLENDS.find(b => b.value === l.blend)?.label}</span>}
                    </button>
                  </li>
                ))}
              </ol>
              {activeLayer && (
                <>
                  <label className="kc-field">
                    <span className="lab-label">Name</span>
                    <input value={activeLayer.name} maxLength={40} onChange={e => doc.setLayer(active, { name: e.target.value }, true)} />
                  </label>
                  <Range label="Layer opacity" min={0} max={1} step={0.01} value={activeLayer.opacity} format={v => `${Math.round(v * 100)}%`} onChange={opacity => doc.setLayer(active, { opacity }, true)} />
                  <label className="kc-field">
                    <span className="lab-label">Blend</span>
                    <select value={activeLayer.blend} onChange={e => doc.setLayer(active, { blend: e.target.value as Blend })}>
                      {BLENDS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
                    </select>
                  </label>
                  <label className="kc-check"><input type="checkbox" checked={activeLayer.alphaLock} onChange={e => doc.setLayer(active, { alphaLock: e.target.checked })} /> Lock transparency</label>
                  <div className="lab-row kc-layerbar">
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.moveLayer(1)} disabled={active >= layers.length - 1}>Up</button>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.moveLayer(-1)} disabled={active === 0}>Down</button>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.clearLayer()}>Clear</button>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.remove()}>Delete</button>
                  </div>
                </>
              )}
              <p className="lab-note">Lock transparency paints only where the layer already has paint. Every change can be undone.</p>
            </Section>
          )}

          {panel === 'k1n0' && mode === 'kpaint' && (
            <Section title="K1N0">
              <p className="lab-note">The K1N0 you paint: its colours are the five you paint with.</p>
              <div className="kc-sources" role="radiogroup" aria-label="K1N0 to paint">
                {[designSource, ...(held ?? [])].map(o => (
                  <button key={o.id ?? 'design'} type="button" role="radio" aria-checked={src.id === o.id} className="kc-source" onClick={() => setSource(o.id === null ? null : o)}>
                    <span className="kc-source__sw">{o.colours.map((c, i) => <i key={i} style={{ background: K1N0[c] }} />)}</span>
                    <Zt>{o.label}</Zt>
                  </button>
                ))}
              </div>
              {!account && <p className="lab-note">Log in (top bar) to paint one of your K1N0.</p>}
              {account && held === null && <p className="lab-note">Looking for your K1N0…</p>}
              {account && held?.length === 0 && <p className="lab-note"><Zt>No K1N0 in this wallet yet: paint your design, and reveal it later.</Zt></p>}
              <p className="lab-note">Change your design&apos;s colours in the <Link href="/editor">K Editor</Link>.</p>
            </Section>
          )}

          {panel === 'k1n0' && mode === 'free' && (
            <Section title="K1N0">
              <p className="lab-note">The three coloured blocks keep their colours on your artwork. They follow your K1N0 in the Lab:</p>
              <div className="kc-blocks">
                {([[3, 'Centre'], [5, 'Front left'], [6, 'Front right']] as const).map(([i, label]) => (
                  <label key={i} className="kc-block">
                    <input type="color" value={HEX.test(colours[i]) ? colours[i] : '#0f0d0a'} aria-label={`${label} block colour`} onChange={e => set(x => ({ ...x, head: { ...x.head, useFill: false, cubes: x.head.cubes.map((c, k) => (k === i ? e.target.value : c)) } }), `kc-cube-${i}`)} />
                    <span className="lab-label">{label}</span>
                  </label>
                ))}
              </div>
              <p className="lab-note">Or set them in the <Link href="/editor">K Editor</Link>.</p>
              <span className="lab-label">Background</span>
              <div className="kc-swatches">
                <label className="kc-block">
                  <input type="color" value={freeBg || '#fbc500'} aria-label="Background colour, any colour" onChange={e => pickBg(e.target.value)} />
                </label>
                {[...K1N0_PALETTE, '#ffffff'].map(c => (
                  <button key={c} type="button" className="kc-sw" style={{ background: c }} aria-label={`Background ${c}`} aria-pressed={freeBg === c} onClick={() => pickBg(c)} />
                ))}
              </div>
              <div className="lab-row"><button type="button" className="lab-btn lab-btn--sm" aria-pressed={!freeBg} onClick={() => pickBg('')}>Default background</button></div>
              <p className="lab-note">The free canvas takes any background: it shows here while you paint (PNG pictures stay transparent), never on-chain.</p>
            </Section>
          )}

          {mode === 'kpaint' && (
            <Section title="On-chain">
              <label className="lab-check"><input type="checkbox" checked={pixelGrid} onChange={e => setPixelGrid(e.target.checked)} /> Pixel grid: the on-chain pixels, on screen only</label>
              {stats ? (
                <dl className="kc-chain">
                  <div><dt>Detail</dt><dd>{PAINT_DENSITY} px per block face</dd></div>
                  <div><dt>Painted</dt><dd>{Math.round(stats.painted * 100)}% of the base</dd></div>
                  <div><dt>Size</dt><dd>{stats.stale ? 'Measured when you lift the pen…' : stats.bytes ? `${(stats.bytes + stats.image).toLocaleString('en')} bytes (paint ${stats.bytes.toLocaleString('en')}, image ${stats.image.toLocaleString('en')})` : 'Nothing yet: the clay'}</dd></div>
                  {stats.bytes > 0 && !stats.stale && <div><dt>Gas</dt><dd>≈ {paintGas(stats.bytes + stats.image).toLocaleString('en')}{gasPrice ? ` · ≈ ${(Number(BigInt(paintGas(stats.bytes + stats.image)) * gasPrice) / 1e18).toFixed(5)} ETH today` : ''}</dd></div>}
                </dl>
              ) : <p className="lab-note">Paint a stroke to see its on-chain size.</p>}
              {stats && stats.bytes > 0 && !fitsOnChain(stats.bytes, stats.image) && (
                <p className="lab-error" role="alert"><Zt>{`Too detailed to save on-chain (${MAX_TOTAL_BYTES.toLocaleString('en')} bytes at most). Simplify it a little: fewer tiny marks, more flat areas.`}</Zt></p>
              )}
              <button type="button" className="lab-btn lab-btn--sm" onClick={openNft} disabled={!ready}><Zt>See it as the NFT</Zt></button>
              {!KPAINT.live ? (
                <p className="lab-note"><Zt>Saving K PAINT on a K1N0 comes with the next update of THE K.LAB. Only its holder can save it, for the gas only, and can go back to the clay at any time.</Zt></p>
              ) : src.id === null ? (
                <p className="lab-note"><Zt>To save it on-chain, pick one of your K1N0 in the K1N0 panel.</Zt></p>
              ) : (
                <>
                  <div className="lab-row kc-layerbar">
                    <button type="button" className="lab-btn lab-btn--primary" aria-disabled={!!saving || !ready || !!stats?.stale || undefined} onClick={() => onChain('paint')}><Zt>{`Save on K1N0 #${src.id}`}</Zt></button>
                    {chainPainted !== false && chainPainted !== null && !confirmClay && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-disabled={!!saving || undefined} onClick={() => setConfirmClay(true)}>Back to the clay</button>}
                    {chainPainted !== false && chainPainted !== null && confirmClay && (
                      <>
                        <button type="button" className="lab-btn lab-btn--sm" onClick={() => onChain('clay')}>Yes, the clay</button>
                        <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmClay(false)}>Keep the paint</button>
                      </>
                    )}
                  </div>
                  <p className="lab-note"><Zt>{chainPainted === true ? 'This K1N0 has K PAINT on-chain: saving replaces it.' : 'Only its holder can save it, for the gas only, and can go back to the clay at any time.'}</Zt></p>
                  <p className="lab-status" role="status">{saving}</p>
                  {savedHash && <p className="lab-note"><a href={txUrl(savedHash)} target="_blank" rel="noreferrer">See the transaction</a></p>}
                  {chainError && <p className="lab-error" role="alert">{chainError}</p>}
                </>
              )}
            </Section>
          )}

          {mode === 'kpaint' && (
            <KSkins comp={() => doc?.comp ?? null} palette={palette} version={tick} heldId={src.id} onPreview={showPiece}
              onWorn={id => { if (src.id === id) setChainPainted(true) }} onStatus={setStatus} />
          )}

          <Section title="Export">
            <div className="lab-row kc-layerbar">
              <button type="button" className="lab-btn lab-btn--primary" aria-disabled={busy || undefined} onClick={() => snapshot(2048)}>PNG 2048</button>
              <button type="button" className="lab-btn" aria-disabled={busy || undefined} onClick={() => snapshot(4096)}>PNG 4096</button>
              <button type="button" className="lab-btn" aria-disabled={busy || undefined} onClick={glb}>GLB</button>
            </div>
            <div className="lab-row kc-layerbar">
              <button type="button" className="lab-btn lab-btn--sm" aria-disabled={busy || undefined} onClick={saveProject}>Save project</button>
              <button type="button" className="lab-btn lab-btn--sm" onClick={() => projRef.current?.click()}>Open project</button>
              {confirmNew ? (
                <>
                  <button type="button" className="lab-btn lab-btn--sm" onClick={() => { doc?.reset(); setConfirmNew(false); setStatus('New canvas. The last one is gone unless you saved the project.') }}>Yes, start over</button>
                  <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmNew(false)}>Keep it</button>
                </>
              ) : (
                <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmNew(true)}>New canvas</button>
              )}
            </div>
            <p className="lab-note">PNG pictures K1N0 as you turned it, on a transparent background. GLB is the painted 3D model. A project (.k1n0art) keeps every layer to keep working later. Your artwork stays in this browser: nothing is uploaded{mode === 'kpaint' && KPAINT.live ? ', and nothing goes on-chain unless you save it there' : ', nothing goes on-chain'}.{mode === 'kpaint' ? ' "New canvas" takes it back to the clay.' : ''}</p>
            <p className="lab-status" role="status">{status}</p>
            {error && <p className="lab-error" role="alert">{error}</p>}
          </Section>
        </div>
      </div>

      <dialog ref={nftRef} className="kc-nft" aria-label="Your K1N0 as its NFT shows it" onClose={() => setNft('')} onCancel={() => setNft('')}>
        <div className="kc-nft__head">
          <span className="lab-label"><Zt>As the NFT shows it · drag to turn it</Zt></span>
          <button type="button" className="lab-btn lab-btn--sm" onClick={() => nftRef.current?.close()}>Close</button>
        </div>
        {nft && <iframe className="kc-nft__piece" title="Your K1N0 as its NFT shows it" srcDoc={nft} sandbox="allow-scripts" />}
      </dialog>

      <input ref={projRef} type="file" accept=".k1n0art,application/json" hidden onChange={e => { openProject(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

// A small picture of each layer (the flat skin), redrawn when it changes
function LayerThumb({ doc, index, rev }: { doc: PaintDoc; index: number; rev: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const l = doc.layers[index]
    if (!c || !l) return
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.globalAlpha = 0.25
    g.drawImage(doc.mask, 0, 0, c.width, c.height)
    g.globalAlpha = 1
    g.drawImage(l.canvas, 0, 0, c.width, c.height)
  }, [doc, index, rev])
  return <canvas ref={ref} className="kc-layer__thumb" width={44} height={Math.max(8, Math.round((44 * doc.h) / doc.w))} aria-hidden="true" />
}

// A stroke of each brush, as its preview
function BrushSample({ b }: { b: Brush }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    const stamp = stampOf(b, '#fff6dc')
    const size = Math.min(16, Math.max(3, b.size * 0.4))
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      const p = Math.sin(t * Math.PI)
      drawDab(g, b, stamp, { x: 8 + t * 84, y: 14 + Math.sin(t * Math.PI * 2) * 6, size: size * (b.minSize + (1 - b.minSize) * p), alpha: Math.min(1, b.flow * 2.5) * (b.minFlow + (1 - b.minFlow) * p), rot: b.shape === 'grain' || b.shape === 'spray' ? i : 0 })
    }
    g.globalAlpha = 1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, b.size, b.flow, b.hardness])
  return <canvas ref={ref} className="kc-brush__sample" width={100} height={28} aria-hidden="true" />
}
