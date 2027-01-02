// Browser-only export helpers (call from event handlers, never during render).
import { frameOf, roomOf, stillOf, type KDesign } from './design'
import type { Glitch } from './glitch'
import { findFull, fullOf } from './image'
import { renderSvg } from './render'

export const slug = (name: string) =>
  'k1n0-' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design')

export { smallDevice } from './device'

/** Nobody touches the screen while a video or a GIF is made: without this a phone locks itself, and it is lost */
export function stayAwake(): () => void {
  let over = false, lock: WakeLockSentinel | undefined
  navigator.wakeLock?.request('screen').then(w => { if (over) void w.release(); else lock = w }, () => undefined)
  return () => { over = true; void lock?.release().catch(() => undefined) }
}

export interface MadeFile { blob: Blob; name: string }
/** On phones and tablets a picture, a GIF or a video is handed to SaveSheet.tsx, which shows it and keeps it */
export const SAVE_EVENT = 'klab:made'
/** On a computer the same file has gone to the downloads: SaveSheet.tsx says how to show it to others */
export const SAVED_EVENT = 'klab:saved'

/** Gives the visitor a file: 'saved' as a download, or 'ready' in the sheet that shows it (direct: never the sheet) */
export function downloadBlob(blob: Blob, filename: string, direct = false): 'saved' | 'ready' {
  const show = !direct && /^(image\/(png|gif|jpeg)|video\/)/.test(blob.type)
  if (show && navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches) {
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
  if (show) window.dispatchEvent(new CustomEvent<MadeFile>(SAVED_EVENT, { detail: { blob, name: filename } }))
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

export const canvasToBlob = (c: HTMLCanvasElement, type = 'image/png', quality?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Export failed.'))), type, quality))

// One frame of a design at time t onto a 2D canvas: the 3D clay K or the flat mark. A square of `size`, or with a picture
// behind K1N0 the shape of that picture, `size` on its longest side. figure: K1N0 alone, in its place, over nothing.
// GIF, video and PNG exports all go through here, so they always match the preview.
export async function renderFrame(d: KDesign, t: number, size: number, canvas?: HTMLCanvasElement, glitch?: Glitch | null, figure = false): Promise<HTMLCanvasElement> {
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
  const { w, h } = frameOf(d, size)
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: size <= 1280 }) // the large ones are saved, not read point by point
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  const { withShared, webgl } = await import('./k3d')
  if (!webgl()) return svgToCanvas(renderSvg({ ...d, view: 'flat' }, { size, t, uid: 'x' }), size, canvas) // no 3D here: what the preview shows
  await withShared(async r => {
    await r.prepare(d) // the Image Wrap picture must be decoded before the frame is drawn
    r.setSize(w, h)
    r.showRoom = !figure
    try {
      r.render(d, t, { glitch })
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(r.canvas, 0, 0, w, h) // same task as render: the WebGL buffer is still there
    } finally {
      if (size > 2048 || figure) r.rest()
    }
  })
  return c
}

/** The longest side a picture behind K1N0 is saved at: as it came, or the light copy when its file is not here any more */
export async function roomSide(d: KDesign): Promise<number> {
  const im = roomOf(d)
  if (!im) return 2048
  const c = im.clip ? null : await findFull(im.src)
  return c ? Math.max(c.width, c.height) : Math.max(1, Math.min(im.clip ? 1920 : 1024, Math.max(im.w, im.h)))
}
export const roomSideNow = (d: KDesign): number => { const im = roomOf(d), c = im && !im.clip ? fullOf(im.src) : null; return c ? Math.max(c.width, c.height) : 0 }

export async function exportPng(d: KDesign, size = 2048, t = 0) {
  const c = await renderFrame(stillOf(d), t, size)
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
