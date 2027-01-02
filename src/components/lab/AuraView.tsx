'use client'
// T.08 Aura: K1N0 next to the picture you already use, never instead of it. The K1N0 of the Lab
// (any design, an echo included) as a badge with a transparent background, alone or on a corner
// of your PFP, with an optional ring. Everything is drawn in this browser: the PFP is never uploaded.
// K1N0 is only ever scaled as a whole, never stretched, cut or recoloured.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useLab } from '@/lib/lab/store'
import type { KDesign } from '@/lib/lab/design'
import { canvasToBlob, downloadBlob, downloadText, renderFrame, slug } from '@/lib/lab/export'
import { renderSvg } from '@/lib/lab/render'
import { IMAGE_ACCEPT, openImage } from '@/lib/lab/image'
import { K1N0, NAMES } from '@/lib/lab/onchain'
import { Group, PhoneTabs, Range, Section, Seg } from './controls'
import { Zt } from './Zt'

type Mode = 'badge' | 'pfp'
type Corner = 'br' | 'bl' | 'tr' | 'tl'
type Plate = 'none' | 'disc'
interface Opts { mode: Mode; corner: Corner; size: number; plate: Plate; ring: number; ringW: number; shape: 'circle' | 'square'; halo: boolean }

const MODES = [{ value: 'badge', label: 'Badge alone' }, { value: 'pfp', label: 'On your PFP' }] as const
const CORNERS = [{ value: 'tl', label: '↖' }, { value: 'tr', label: '↗' }, { value: 'bl', label: '↙' }, { value: 'br', label: '↘' }] as const
const PLATES = [{ value: 'none', label: 'None' }, { value: 'disc', label: 'Disc' }] as const
const SHAPES = [{ value: 'circle', label: 'Circle' }, { value: 'square', label: 'Square' }] as const
const DEFAULT: Opts = { mode: 'pfp', corner: 'br', size: 0.4, plate: 'disc', ring: -1, ringW: 0.035, shape: 'circle', halo: true }
const PREVIEW = 640

/** The design as a badge: same K1N0, no background (the plate and ring take its colour instead) */
const badgeOf = (d: KDesign): KDesign => ({ ...d, bg: { ...d.bg, visible: false }, img: d.img?.back ? null : d.img }) // a picture behind it (Image Wrap) stays there
/** The badge cut to what is drawn, centred on a square: K1N0 then fills the plate. Uniform scale only. */
function trim(c: HTMLCanvasElement): HTMLCanvasElement {
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return c
  const { width: w, height: h } = c
  const px = g.getImageData(0, 0, w, h).data
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    }
  }
  if (x1 < 0) return c
  const side = Math.max(x1 - x0, y1 - y0) + 1
  const out = document.createElement('canvas')
  out.width = out.height = side
  out.getContext('2d')!.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, (side - (x1 - x0 + 1)) / 2, (side - (y1 - y0 + 1)) / 2, x1 - x0 + 1, y1 - y0 + 1)
  return out
}
/** How much of the badge's square K1N0 fills: inside the disc it must stay clear of the edge */
const fill = (o: Opts) => (o.plate === 'disc' ? 0.7 : 0.94)
const drawBadge = (g: CanvasRenderingContext2D, badge: HTMLCanvasElement, x: number, y: number, b: number, k: number) =>
  g.drawImage(badge, x + (b * (1 - k)) / 2, y + (b * (1 - k)) / 2, b * k, b * k)

/** The colour of the design's field: what the plate and the halo wear */
const fieldColour = (d: KDesign) => d.bg.fill.a

function compose(g: CanvasRenderingContext2D, size: number, o: Opts, badge: HTMLCanvasElement | null, pfp: HTMLCanvasElement | null, field: string, withPfp: boolean) {
  g.clearRect(0, 0, size, size)
  const ringColour = o.ring >= 0 ? K1N0[o.ring] : field
  if (o.mode === 'badge') {
    if (o.halo) halo(g, size / 2, size / 2, size * 0.5, field)
    if (o.plate === 'disc') { g.fillStyle = field; g.beginPath(); g.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2); g.fill() }
    if (badge) drawBadge(g, badge, 0, 0, size, fill(o))
    return
  }
  // the PFP, clipped to its shape, a ring around it
  const pad = o.ringW > 0 ? size * o.ringW : 0
  const clip = new Path2D()
  if (o.shape === 'circle') clip.arc(size / 2, size / 2, size / 2 - pad, 0, Math.PI * 2)
  else clip.rect(pad, pad, size - pad * 2, size - pad * 2)
  if (withPfp && pfp) {
    g.save()
    g.clip(clip)
    const s = Math.max(size / pfp.width, size / pfp.height) // cover, centred
    const w = pfp.width * s
    const h = pfp.height * s
    g.drawImage(pfp, (size - w) / 2, (size - h) / 2, w, h)
    g.restore()
  }
  if (pad > 0) {
    g.strokeStyle = ringColour
    g.lineWidth = pad
    if (o.shape === 'circle') { g.beginPath(); g.arc(size / 2, size / 2, size / 2 - pad / 2, 0, Math.PI * 2); g.stroke() } else g.strokeRect(pad / 2, pad / 2, size - pad, size - pad)
  }
  // the badge on a corner, fully inside the picture
  const b = size * o.size
  const m = size * (o.shape === 'circle' ? 0.02 : 0.03)
  const x = o.corner.endsWith('l') ? m : size - b - m
  const y = o.corner.startsWith('t') ? m : size - b - m
  if (o.halo) halo(g, x + b / 2, y + b / 2, b * 0.62, field)
  if (o.plate === 'disc') {
    g.fillStyle = field
    g.beginPath(); g.arc(x + b / 2, y + b / 2, b / 2, 0, Math.PI * 2); g.fill()
    g.strokeStyle = ringColour
    g.lineWidth = Math.max(2, b * 0.04)
    g.stroke()
  }
  if (badge) drawBadge(g, badge, x, y, b, fill(o))
}

// a soft light in the field colour: light only, it never touches the K
function halo(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) {
  const grad = g.createRadialGradient(x, y, r * 0.4, x, y, r)
  grad.addColorStop(0, c + 'aa')
  grad.addColorStop(1, c + '00')
  g.fillStyle = grad
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
}

export default function AuraView() {
  const { design: d } = useLab()
  const [o, setO] = useState<Opts>(DEFAULT)
  const [pfp, setPfp] = useState<HTMLCanvasElement | null>(null)
  const [badge, setBadge] = useState<HTMLCanvasElement | null>(null)
  const [picked, setTab] = useState<'pfp' | 'place' | 'light' | 'save'>('pfp') // phones: one group of controls at a time
  const [busy, setBusy] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [onStage, setOnStage] = useState(true) // a picture answers next to the stage, an export next to its buttons
  const view = useRef<HTMLCanvasElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const field = /^#[0-9a-f]{6}$/i.test(fieldColour(d)) ? fieldColour(d) : K1N0[0]
  const patch = (p: Partial<Opts>) => setO(x => ({ ...x, ...p }))

  // the K1N0 of the Lab, without its background, drawn once per change of the design
  useEffect(() => {
    let alive = true
    const t = setTimeout(() => {
      renderFrame(badgeOf(d), 0, 1024).then(c => { if (alive) setBadge(trim(c)) }, () => { if (alive) setError('K1N0 could not be drawn in this browser.') })
    }, 120)
    return () => { alive = false; clearTimeout(t) }
  }, [d])

  useEffect(() => {
    const c = view.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = c.height = PREVIEW * dpr
    const g = c.getContext('2d')
    if (g) compose(g, PREVIEW * dpr, o, badge, pfp, field, true)
  }, [o, badge, pfp, field])

  const take = async (blob: Blob | null | undefined) => {
    if (!blob) return
    setOnStage(true)
    setStatus('')
    setError('')
    setBusy('Reading your picture…')
    try {
      setPfp(await openImage(blob, 3072)) // the file is saved at 2048: its picture must be at least as sharp
      patch({ mode: 'pfp' })
      setStatus('Your picture stays in this browser: nothing is uploaded.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This image could not be used.')
    } finally {
      setBusy('')
    }
  }

  // paste a picture anywhere on the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && el.matches('textarea, input:not([type=range], [type=checkbox], [type=radio])')) return
      const item = [...(e.clipboardData?.items ?? [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))
      if (!item) return
      e.preventDefault()
      take(item.getAsFile())
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const exportPng = async (withPfp: boolean, label: string, suffix: string) => {
    if (busy) return
    setOnStage(false)
    setStatus('')
    setError('')
    setBusy(`${label}…`)
    try {
      const b = trim(await renderFrame(badgeOf(d), 0, 2048))
      const c = document.createElement('canvas')
      c.width = c.height = 2048
      const g = c.getContext('2d')
      if (!g) throw new Error('Canvas is not available in this browser.')
      compose(g, 2048, o, b, pfp, field, withPfp)
      setStatus(`${label}: ${downloadBlob(await canvasToBlob(c), `${slug(d.name)}-${suffix}.png`)}, 2048 px.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.')
    } finally {
      setBusy('')
    }
  }

  const exportSvg = () => {
    setOnStage(false)
    setError('')
    // the flat mark, background off: a vector badge for any size
    downloadText(renderSvg({ ...badgeOf(d), view: 'flat' }, { size: 1024, t: 0, uid: 'aura' }), `${slug(d.name)}-badge.svg`, 'image/svg+xml')
    setStatus('SVG badge saved: the flat K1N0, transparent background.')
  }

  const onPfp = o.mode === 'pfp'

  const tab = picked === 'place' && !onPfp ? 'pfp' : picked
  return (
    <div className="lab-tool lab-near">
      <header className="lab-tool__head">
        <span className="lab-label">T.08</span>
        <h1 className="lab-tool__title">Aura</h1>
        <p className="lab-note"><Zt>Keep your PFP. K1N0 stands next to it.</Zt></p>
      </header>

      <div className="lab-tool__stagewrap">
        <div
          className="lab-stage au-stage"
          onDragOver={e => { if ([...e.dataTransfer.items].some(i => i.kind === 'file')) e.preventDefault() }}
          onDrop={e => { e.preventDefault(); take(e.dataTransfer.files[0]) }}
        >
          <canvas ref={view} className="au-canvas" role="img" aria-label={onPfp ? (pfp ? `Your picture with ${d.name} on a corner` : `${d.name} on a corner: add your picture`) : `${d.name} as a badge`} />
          {onPfp && !pfp && (
            <button type="button" className="au-empty" onClick={() => file.current?.click()}>
              <span className="iw-pick__big">+</span>
              <span>Add your PFP</span>
              <span className="lab-note">Drop, paste or choose it. It stays in this browser.</span>
            </button>
          )}
        </div>
        <p className="lab-note" style={{ textAlign: 'center' }}>
          The K1N0 here is the one in the Lab. Change it in the <Link href="/editor">K Editor</Link> or give it an <Link href="/ekho">Ekho</Link>.
        </p>
        <p className="lab-status" role="status" aria-live="polite" style={{ textAlign: 'center' }}>{onStage ? busy || status : ''}</p>
        {onStage && error && <p className="lab-error" role="alert" style={{ textAlign: 'center' }}>{error}</p>}
        <input ref={file} type="file" accept={IMAGE_ACCEPT} hidden onChange={e => { take(e.target.files?.[0]); e.target.value = '' }} />
        <PhoneTabs value={tab} onChange={setTab} options={[{ value: 'pfp', label: 'Aura' }, ...(onPfp ? [{ value: 'place' as const, label: 'Place' }] : []), { value: 'light', label: 'Light' }, { value: 'save', label: 'Save' }]} />
      </div>

      <div className="lab-controls">
        <Group id="pfp" tab={tab}>
        <Section title="Aura">
          <Seg label="Use" value={o.mode} options={MODES} onChange={mode => patch({ mode })} />
          {onPfp && (
            <div className="lab-row">
              <button type="button" className="lab-btn lab-btn--sm" onClick={() => file.current?.click()} disabled={!!busy}>{pfp ? 'Replace your PFP' : 'Choose your PFP'}</button>
              {pfp && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setPfp(null)}>Remove</button>}
            </div>
          )}
          <p className="lab-note">Use pictures you own or may use. <Zt>K1N0</Zt> is CC0: it can go anywhere.</p>
          <p className="lab-note lab-phone">The K1N0 here is the one in the Lab. Change it in the <Link href="/editor">K Editor</Link> or give it an <Link href="/ekho">Ekho</Link>.</p>
        </Section>
        </Group>

        <Group id="place" tab={tab}>
        {onPfp && (
          <Section title="Placement">
            <Seg label="Corner" value={o.corner} options={CORNERS} onChange={corner => patch({ corner })} />
            <Range label="Size" min={0.24} max={0.5} step={0.01} value={o.size} format={v => `${Math.round(v * 100)}%`} onChange={size => patch({ size })} />
            <Seg label="Shape" value={o.shape} options={SHAPES} onChange={shape => patch({ shape })} />
            <Range label="Ring" min={0} max={0.08} step={0.005} value={o.ringW} format={v => (v ? `${Math.round(v * 1000) / 10}%` : 'off')} onChange={ringW => patch({ ringW })} />
          </Section>
        )}
        </Group>

        <Group id="light" tab={tab}>
        <Section title="Light">
          <Seg label="Plate" value={o.plate} options={PLATES} onChange={plate => patch({ plate })} />
          <label className="lab-check"><input type="checkbox" checked={o.halo} onChange={e => patch({ halo: e.target.checked })} /> Soft halo</label>
          <div className="lab-row">
            <span className="lab-label">Ring colour</span>
            <div className="k1-slot__swatches" role="group" aria-label="Ring colour">
              <button type="button" className="k1-sw au-sw au-sw--field" style={{ background: field }} aria-pressed={o.ring < 0} onClick={() => patch({ ring: -1 })} title="Its field colour" aria-label="Its field colour" />
              {K1N0.map((c, i) => (
                <button key={c} type="button" className="k1-sw au-sw" style={{ background: c }} aria-pressed={o.ring === i} onClick={() => patch({ ring: i })} title={NAMES[i]} aria-label={NAMES[i]} />
              ))}
            </div>
          </div>
          <p className="lab-note">The plate and the halo take the colour of its field. Light only: <Zt>K1N0</Zt> itself is never cut, stretched or recoloured.</p>
        </Section>
        </Group>

        <Group id="save" tab={tab}>
        <Section title="Export">
          <div className="lab-row">
            <button type="button" className="lab-btn lab-btn--primary" onClick={() => exportPng(true, onPfp ? 'Your PFP with K1N0' : 'Badge', onPfp ? 'aura' : 'badge')} disabled={!!busy || (onPfp && !pfp)}>{onPfp ? 'PNG with your PFP' : 'Badge PNG'}</button>
            {onPfp && <button type="button" className="lab-btn" onClick={() => exportPng(false, 'Overlay', 'overlay')} disabled={!!busy}>Overlay PNG</button>}
            <button type="button" className="lab-btn" onClick={exportSvg} disabled={!!busy}>Badge SVG</button>
          </div>
          <p className="lab-note">Overlay is the ring and the badge on a transparent field, to lay over your picture anywhere. All files are 2048 px with a transparent background.</p>
          <p className="lab-status" role="status" aria-live="polite">{onStage ? '' : busy || status}</p>
          {!onStage && error && <p className="lab-error" role="alert">{error}</p>}
        </Section>
        </Group>
      </div>
    </div>
  )
}
