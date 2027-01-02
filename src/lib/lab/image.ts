// Image Wrap: a picture of the visitor's choice printed on the 3D K.
// Everything happens in this browser: the file is decoded, scaled down and kept in the
// design as a data URL (never uploaded). No three.js here: the renderer and the tool share it.
import { BRAND } from './base'
import { smallDevice } from './device'
import { kept } from './kept'

export type ImageTarget = 'all' | 'head' | 'body'
export type ImageMode = 'print' | 'tile' // print: one picture across the K seen from above; tile: on every block
export type ImagePalette = 'off' | 'brand' | 'duo'

export interface KImage {
  src: string // data:image/(webp|png|jpeg);base64,…
  w: number // pixel size of src
  h: number
  target: ImageTarget
  mode: ImageMode
  fit: 'cover' | 'contain'
  zoom: number // 1 = fit
  x: number // -1..1, pan (fraction of the frame)
  y: number
  rot: number // degrees
  bright: number // -1..1
  contrast: number // -1..1
  sat: number // 0..2
  palette: ImagePalette // map every pixel to the brand colours (keeps the K on-brand)
  // Behind K1N0: the picture is not worn, it is the room, whole and as it came; K1N0 stands in front of it
  back: boolean
  kx: number // 0..1, the centre of K1N0 in the picture
  ky: number
  ks: number // its square (K1N0 and the air around it) against the short side of the picture
  shade: number // 0..1, how dark its shadow is
  sun: number // degrees, where the light comes from around K1N0
  clip?: string // a short video of this browser (clip.ts); src is its first frame
  from?: number // seconds, where the video starts
}

export const IMAGE_DEFAULT: Omit<KImage, 'src' | 'w' | 'h'> = {
  target: 'all', mode: 'print', fit: 'cover', zoom: 1, x: 0, y: 0, rot: 0, bright: 0, contrast: 0, sat: 1, palette: 'off',
  back: false, kx: 0.5, ky: 0.5, ks: 0.8, shade: 0.45, sun: 0,
}

export const KS_MIN = 0.2
export const KS_MAX = 2.4

const IMAGE_MAX_SIDE = 1024
const IMAGE_MAX_DATA = 2_200_000 // characters of data URL kept in a design
const DATA_URL = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/
export const isImageSrc = (v: unknown): v is string => typeof v === 'string' && v.length <= IMAGE_MAX_DATA && DATA_URL.test(v) && sane(v)

/** How large a picture says it is, from its first bytes. A design comes from anyone: a few characters can hold a picture
 *  that takes a gigabyte once opened, at every start. Ours are at most 1024 */
const SIDE_MAX = 2048
function sane(src: string): boolean {
  let b: string
  try { const at = src.indexOf(',') + 1; b = atob(src.slice(at, at + 4 * Math.min(22_000, Math.floor((src.length - at) / 4)))) } catch { return false }
  const u = (i: number) => b.charCodeAt(i), be = (i: number) => u(i) * 256 + u(i + 1), le = (i: number) => u(i) + u(i + 1) * 256
  const fits = (w: number, h: number) => w > 0 && h > 0 && w <= SIDE_MAX && h <= SIDE_MAX // false when it is not a number
  if (b.startsWith('\x89PNG')) return fits(be(16) * 65536 + be(18), be(20) * 65536 + be(22))
  if (b.startsWith('RIFF') && b.slice(8, 12) === 'WEBP') {
    const kind = b.slice(12, 16)
    if (kind === 'VP8X') return fits(1 + le(24) + u(26) * 65536, 1 + le(27) + u(29) * 65536)
    if (kind === 'VP8L') return fits(1 + (le(21) & 0x3fff), 1 + (((le(21) >> 14) | (le(23) << 2)) & 0x3fff))
    return kind === 'VP8 ' && fits(le(26) & 0x3fff, le(28) & 0x3fff)
  }
  if (u(0) === 0xff && u(1) === 0xd8) for (let i = 2; i + 9 < b.length && u(i) === 0xff; i += 2 + be(i + 2)) {
    const m = u(i + 1)
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return fits(be(i + 7), be(i + 5))
  }
  return false
}

// ── Import: any browser-decodable image → a light data URL ────────────────────
const ACCEPT = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp']
export const IMAGE_ACCEPT = ACCEPT.join(',')

/** A name for a picture, short enough to compare: two pictures never have the same one */
export const signOf = (src: string) => `${src.length}:${src.slice(-48)}`

/** Decodes a picture onto a canvas, its longest side at most maxSide */
export const openImage = async (file: Blob, maxSide: number): Promise<HTMLCanvasElement> => (await openWhole(file, maxSide)).canvas
/** The same, and how large the file was */
export async function openWhole(file: Blob, maxSide: number): Promise<{ canvas: HTMLCanvasElement; w: number; h: number }> {
  if (file.type && !ACCEPT.includes(file.type)) throw new Error('Use a PNG, JPG, WebP, GIF or AVIF image.')
  if (file.size > 30 * 1024 * 1024) throw new Error('This image is over 30 MB. Try a smaller one.')
  let bmp: ImageBitmap | HTMLImageElement
  try {
    bmp = await createImageBitmap(file)
  } catch {
    // older Safari: decode through an <img>
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      bmp = img
    } catch {
      throw new Error('This file could not be read as an image.')
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const iw = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width
  const ih = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height
  if (!iw || !ih) throw new Error('This image is empty.')
  const k = Math.min(1, maxSide / Math.max(iw, ih))
  const w = Math.max(1, Math.round(iw * k))
  const h = Math.max(1, Math.round(ih * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, 0, 0, w, h)
  if ('close' in bmp) bmp.close()
  return { canvas: c, w: iw, h: ih }
}

export async function importImage(file: Blob): Promise<{ src: string; w: number; h: number }> {
  return lightCopy(await openImage(file, IMAGE_MAX_SIDE))
}

/** A picture for one block, or for the X: five of them fit in a design */
export async function importSmall(file: Blob): Promise<string> {
  const c = await openImage(file, 800)
  for (const q of [0.86, 0.74, 0.6]) {
    let src = c.toDataURL('image/webp', q)
    if (!src.startsWith('data:image/webp')) src = onInk(c).toDataURL('image/jpeg', q)
    if (isSmallSrc(src)) return src
  }
  throw new Error('This image is too detailed to keep. Try another one.')
}
const SMALL_MAX_DATA = 300_000
export const isSmallSrc = (v: unknown): v is string => isImageSrc(v) && v.length <= SMALL_MAX_DATA
/** a JPEG has no transparency: what shows through is ink, not a black of its own */
function onInk(c: HTMLCanvasElement) {
  const o = document.createElement('canvas')
  o.width = c.width; o.height = c.height
  const g = o.getContext('2d')!
  g.fillStyle = BRAND.ink
  g.fillRect(0, 0, o.width, o.height)
  g.drawImage(c, 0, 0)
  return o
}

/** The light copy a design carries: at most IMAGE_MAX_SIDE, as a data URL */
export function lightCopy(from: HTMLCanvasElement): { src: string; w: number; h: number } {
  const k = Math.min(1, IMAGE_MAX_SIDE / Math.max(from.width, from.height))
  let c = from
  if (k < 1) {
    c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(from.width * k))
    c.height = Math.max(1, Math.round(from.height * k))
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(from, 0, 0, c.width, c.height)
  }
  const { width: w, height: h } = c
  const g = c.getContext('2d')!
  // WebP keeps transparency and is small; browsers without a WebP encoder return PNG
  let src = c.toDataURL('image/webp', 0.9)
  if (!src.startsWith('data:image/webp') || src.length > IMAGE_MAX_DATA) {
    const hasAlpha = (() => {
      const d = g.getImageData(0, 0, w, h).data
      for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true
      return false
    })()
    src = hasAlpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9)
    if (src.length > IMAGE_MAX_DATA) src = c.toDataURL('image/jpeg', 0.8)
  }
  if (!isImageSrc(src)) throw new Error('This image is too detailed to keep. Try a smaller one.')
  return { src, w, h }
}

// ── Behind K1N0: the picture at the size it came ──────────────────────────────
// A photograph leaves as large as it came, up to what a page may hold on that device. In memory the last two (Undo), on disk the last.
/** the longest side of a picture saved from here */
export const fullSide = () => (smallDevice() ? 2400 : window.matchMedia('(pointer: coarse)').matches ? 3072 : 4096) // a phone, a tablet, a computer
const full = new Map<string, HTMLCanvasElement>()
const asking = new Map<string, Promise<HTMLCanvasElement | null>>()
export function holdFull(src: string, c: HTMLCanvasElement) {
  const k = signOf(src)
  full.delete(k)
  while (full.size > 1) full.delete(full.keys().next().value!)
  full.set(k, c)
}
export const fullOf = (src: string) => full.get(signOf(src)) ?? null
/** The same after a reload: from the file this browser kept. null: only the light copy is left */
export function findFull(src: string): Promise<HTMLCanvasElement | null> {
  const k = signOf(src), hit = full.get(k)
  if (hit) return Promise.resolve(hit)
  let p = asking.get(k)
  if (!p) {
    p = kept('photo', k).then(f => (f ? openImage(f, fullSide()) : null)).then(c => { if (c) holdFull(src, c); return c }, () => null)
    asking.set(k, p)
    void p.then(c => { if (c) asking.delete(k) }) // not there: not asked again on every frame
  }
  return p
}
/** the picture was chosen again: what was not there may be there now */
export const askAgain = (src: string) => { asking.delete(signOf(src)) }

// ── Decoded images, shared by every renderer on the page ──────────────────────
const cache = new Map<string, HTMLImageElement>()
const pending = new Map<string, Promise<HTMLImageElement>>()

export function loadedImage(src: string): HTMLImageElement | null {
  return cache.get(src) ?? null
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = cache.get(src)
  if (hit) return Promise.resolve(hit)
  let p = pending.get(src)
  if (!p) {
    p = (async () => {
      if (!isImageSrc(src)) throw new Error('Not a K.LAB image.')
      const img = new Image()
      img.src = src
      await img.decode()
      if (cache.size > 16) cache.clear() // a design holds eight at most: drop old pictures
      cache.set(src, img)
      pending.delete(src)
      return img
    })()
    p.catch(() => pending.delete(src))
    pending.set(src, p)
  }
  return p
}

// ── Compose: the picture framed for a region of the K, adjusted, onto a canvas ──
const BRAND_PAL = [BRAND.ink, BRAND.yellow, BRAND.pink, BRAND.purple, BRAND.cream].map(hexRgb)
function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// w x h px; `under` fills what the picture does not cover (contain, panning, transparency)
export function composeImage(img: CanvasImageSource & { width: number; height: number }, o: KImage, w: number, h: number, under: string, duo: [string, string] = [BRAND.ink, BRAND.yellow], onto?: HTMLCanvasElement): HTMLCanvasElement {
  const c = onto ?? document.createElement('canvas')
  const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h))
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
  const g = c.getContext('2d', { willReadFrequently: !onto })!
  g.fillStyle = under
  g.fillRect(0, 0, c.width, c.height)
  const iw = o.w || img.width
  const ih = o.h || img.height
  const base = o.fit === 'cover' ? Math.max(c.width / iw, c.height / ih) : Math.min(c.width / iw, c.height / ih)
  const k = base * o.zoom
  g.save()
  g.translate(c.width / 2 + (o.x * c.width) / 2, c.height / 2 + (o.y * c.height) / 2)
  g.rotate((o.rot * Math.PI) / 180)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, (-iw * k) / 2, (-ih * k) / 2, iw * k, ih * k)
  g.restore()
  adjust(g, c.width, c.height, o, duo)
  return c
}

function adjust(g: CanvasRenderingContext2D, w: number, h: number, o: KImage, duo: [string, string]) {
  const plain = o.bright === 0 && o.contrast === 0 && o.sat === 1 && o.palette === 'off'
  if (plain) return
  const im = g.getImageData(0, 0, w, h)
  const d = im.data
  const b = o.bright * 255 * 0.5
  const ct = o.contrast >= 0 ? 1 + o.contrast * 2 : 1 + o.contrast // 0..3
  const [d0, d1] = [hexRgb(duo[0]), hexRgb(duo[1])]
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i]
    let gg = d[i + 1]
    let bb = d[i + 2]
    const l = 0.2126 * r + 0.7152 * gg + 0.0722 * bb
    r = l + (r - l) * o.sat
    gg = l + (gg - l) * o.sat
    bb = l + (bb - l) * o.sat
    r = (r - 128) * ct + 128 + b
    gg = (gg - 128) * ct + 128 + b
    bb = (bb - 128) * ct + 128 + b
    if (o.palette === 'brand') {
      let best = 0
      let bd = Infinity
      for (let p = 0; p < BRAND_PAL.length; p++) {
        const q = BRAND_PAL[p]
        // weighted RGB distance: close to perceived difference, cheap
        const dist = 2 * (r - q[0]) ** 2 + 4 * (gg - q[1]) ** 2 + 3 * (bb - q[2]) ** 2
        if (dist < bd) { bd = dist; best = p }
      }
      ;[r, gg, bb] = BRAND_PAL[best]
    } else if (o.palette === 'duo') {
      const t = Math.min(1, Math.max(0, (0.2126 * r + 0.7152 * gg + 0.0722 * bb) / 255))
      r = d0[0] + (d1[0] - d0[0]) * t
      gg = d0[1] + (d1[1] - d0[1]) * t
      bb = d0[2] + (d1[2] - d0[2]) * t
    }
    d[i] = r
    d[i + 1] = gg
    d[i + 2] = bb
  }
  g.putImageData(im, 0, 0)
}
