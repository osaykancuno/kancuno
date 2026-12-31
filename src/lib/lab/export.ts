// Browser-only export helpers (call from event handlers, never during render).
import type { KDesign } from './design'
import type { Glitch } from './glitch'
import { renderSvg } from './render'

export const slug = (name: string) =>
  'k1n0-' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design')

/** a picture of 4096 px takes more memory than a phone gives to one page: there it is not offered */
export const smallDevice = () => window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700

/** Nobody touches the screen while a video or a GIF is made: without this a phone locks itself, and it is lost */
export function stayAwake(): () => void {
  let over = false, lock: WakeLockSentinel | undefined
  navigator.wakeLock?.request('screen').then(w => { if (over) void w.release(); else lock = w }, () => undefined)
  return () => { over = true; void lock?.release().catch(() => undefined) }
}

export interface MadeFile { blob: Blob; name: string }
/** On phones and tablets a picture, a GIF or a video is handed to SaveSheet.tsx, which shows it and keeps it */
export const SAVE_EVENT = 'klab:made'

/** Gives the visitor a file: 'saved' as a download, or 'ready' in the sheet that shows it (direct: never the sheet) */
export function downloadBlob(blob: Blob, filename: string, direct = false): 'saved' | 'ready' {
  if (!direct && /^(image\/(png|gif|jpeg)|video\/)/.test(blob.type) && navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches) {
    const mine = new CustomEvent<MadeFile>(SAVE_EVENT, { cancelable: true, detail: { blob, name: filename } })
    if (!window.dispatchEvent(mine)) return 'ready' // the sheet took it
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000) // an iPhone asks first: the file must still be there when the answer comes
  return 'saved'
}

export const downloadText = (text: string, filename: string, type: string) =>
  downloadBlob(new Blob([text], { type }), filename)

// Rasterise an SVG string onto a canvas (size x size px)
async function svgToCanvas(svg: string, size: number, canvas?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const c = canvas ?? document.createElement('canvas')
  c.width = size
  c.height = size
  const blob = new Blob([svg], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.width = size
    img.height = size
    img.src = url
    await img.decode()
    // Exports read pixels back (GIF, video frames): keep the canvas CPU-side so getImageData is fast
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas is not available in this browser.')
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(img, 0, 0, size, size)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const canvasToBlob = (c: HTMLCanvasElement, type = 'image/png') =>
  new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Export failed.'))), type))

// One frame of a design at time t onto a 2D canvas (size x size): the 3D clay K or the flat mark.
// GIF, video and PNG exports all go through here, so they always match the preview.
export async function renderFrame(d: KDesign, t: number, size: number, canvas?: HTMLCanvasElement, glitch?: Glitch | null): Promise<HTMLCanvasElement> {
  if (d.view !== '3d') {
    const c = await svgToCanvas(renderSvg(d, { size, t, uid: 'x' }), size, canvas)
    if (!glitch) return c
    const { withShared, webgl } = await import('./k3d')
    if (webgl()) await withShared(r => {
      r.setSize(size)
      if (!r.glitchOn(c, d, t, glitch)) return
      const ctx = c.getContext('2d')
      ctx?.clearRect(0, 0, size, size)
      ctx?.drawImage(r.canvas, 0, 0, size, size)
    })
    return c
  }
  const c = canvas ?? document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  const { withShared, webgl } = await import('./k3d')
  if (!webgl()) return svgToCanvas(renderSvg({ ...d, view: 'flat' }, { size, t, uid: 'x' }), size, canvas) // no 3D here: what the preview shows
  await withShared(async r => {
    await r.prepare(d) // the Image Wrap picture must be decoded before the frame is drawn
    r.setSize(size)
    r.render(d, t, { glitch })
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(r.canvas, 0, 0, size, size) // same task as render: the WebGL buffer is still there
    if (size > 2048) r.setSize(512) // the memory of a very large picture goes back at once
  })
  return c
}

export async function exportPng(d: KDesign, size = 2048, t = 0) {
  const c = await renderFrame(d, t, size)
  return downloadBlob(await canvasToBlob(c), `${slug(d.name)}.png`)
}

// The 3D figure as a GLB model (for AR, 3D apps, or an on-chain/IPFS mint later)
export async function exportGlb(d: KDesign) {
  const { withShared, webgl } = await import('./k3d')
  if (!webgl()) throw new Error('The 3D model needs WebGL, which this browser does not provide.')
  const blob = await withShared(r => r.exportGLB({ ...d, view: '3d' }))
  downloadBlob(blob, `${slug(d.name)}.glb`)
}

export function exportSvg(d: KDesign, t = 0) {
  downloadText(renderSvg(d, { size: 1024, t, uid: 'k' }), `${slug(d.name)}.svg`, 'image/svg+xml')
}

export function exportJson(d: KDesign) {
  downloadText(JSON.stringify(d, null, 2), `${slug(d.name)}.k.json`, 'application/json')
}
