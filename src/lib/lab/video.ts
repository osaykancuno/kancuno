// Video export: MP4 (H.264), which X, Instagram and a phone's gallery take; WebM only where the browser cannot write
// one (Firefox): X refuses it. Browser only: call from event handlers.
import { frameOf, periodOf, shapeOf, type KDesign } from './design'
import { renderFrame, stayAwake } from './export'
import type { Glitch } from './glitch'

const CANDIDATES: { mime: string; ext: string }[] = [
  { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
  { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
  { mime: 'video/mp4', ext: 'mp4' },
]

// with a sound in it: AAC first, which X and the galleries of the phones take
const WITH_SOUND: { mime: string; ext: string }[] = [
  { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4' },
  { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
  { mime: 'video/mp4;codecs=avc1,opus', ext: 'mp4' },
  { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
  { mime: 'video/mp4', ext: 'mp4' },
]

// what this browser said it could write, and then wrote nothing (some phones have no room left for one more encoder)
const refused = new Set<string>()
/** An empty recording: the next one is made in the next format, if there is another */
export function refuse(mime: string, sound = false) { refused.add(mime); return videoSupport(sound) ?? (refused.clear(), null) }

export function videoSupport(sound = false): { mime: string; ext: string } | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null
  if (typeof HTMLCanvasElement === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null
  if (typeof createImageBitmap !== 'function') return null
  // plain video/mp4 is H.264 on Safari, and may be VP9 elsewhere: there it comes last
  const all = sound ? WITH_SOUND : CANDIDATES
  const list = /^Apple/.test(navigator.vendor) ? [...all].reverse() : all
  return list.find(c => !refused.has(c.mime) && MediaRecorder.isTypeSupported(c.mime)) ?? null
}

export interface VideoOptions {
  size?: number
  loops?: number
  glitch?: Glitch | null
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

/** a page out of sight stops its clock and its drawing: what is recorded there is frozen or cut */
export const HIDDEN = 'The recording stopped because the page was hidden. Keep it open until the file is saved, and try again.'

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

function abortError() {
  const e = new Error('Export cancelled.')
  e.name = 'AbortError'
  return e
}

export async function exportVideo(design: KDesign, o: VideoOptions = {}): Promise<{ blob: Blob; ext: string }> {
  let support = videoSupport()
  if (!support) throw new Error('This browser cannot record video. Use GIF instead.')
  const loops = o.loops ?? 2
  const period = periodOf(design)
  const frames = Math.max(2, Math.min(240, Math.round(period * 30)))
  // Pre-rendered frames are width·height·4 bytes each: keep the whole set under ~256 MB
  const shape = shapeOf(design), thin = Math.min(shape, 1 / shape) // the short side against the long one
  const size = Math.min((o.size ?? 720) / thin, 1280, Math.floor(Math.sqrt(256e6 / (frames * 4 * thin)) / 2) * 2)
  const { w, h } = frameOf(design, size, true)
  const fps = frames / period // exact loop length
  const report = (f: number) => o.onProgress?.(Math.min(1, Math.max(0, f)))
  const bitmaps: ImageBitmap[] = []
  let stream: MediaStream | undefined
  let rec: MediaRecorder | undefined
  let hidden: (() => void) | undefined
  const sleep = stayAwake()

  try {
    // 1. Pre-render every frame so playback timing is not limited by rasterising
    const scratch = document.createElement('canvas')
    for (let i = 0; i < frames; i++) {
      if (o.signal?.aborted) throw abortError()
      await renderFrame(design, i / fps, size, scratch, o.glitch)
      bitmaps.push(await createImageBitmap(scratch))
      report((i + 1) / frames * 0.5)
      if (i % 4 === 3) await wait(0)
    }

    // 2. Play them into a recording canvas on a steady clock
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available in this browser.')
    const draw = (i: number) => {
      ctx.fillStyle = '#0d0b08'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(bitmaps[i], 0, 0, w, h)
    }
    for (;;) {
      draw(0)
      stream = canvas.captureStream(30)
      const recorder = new MediaRecorder(stream, { mimeType: support.mime, videoBitsPerSecond: 8_000_000 })
      const parts: Blob[] = []
      rec = recorder
      recorder.ondataavailable = e => { if (e.data.size > 0) parts.push(e.data) }
      let broke = false
      const stopped = new Promise<void>(res => { recorder.onstop = () => res(); recorder.onerror = () => { broke = true; res() } })
      recorder.start(250)

      const total = frames * loops
      const startAt = performance.now()
      let shown = -1
      await new Promise<void>((resolve, reject) => {
        hidden = () => { if (document.hidden) reject(new Error(HIDDEN)) } // also a page hidden and back between two ticks
        document.addEventListener('visibilitychange', hidden)
        const tick = () => {
          if (o.signal?.aborted) { reject(abortError()); return }
          if (document.hidden) { reject(new Error(HIDDEN)); return }
          const idx = Math.floor(((performance.now() - startAt) / 1000) * fps)
          if (idx >= total || broke) { resolve(); return }
          if (idx !== shown) {
            shown = idx
            draw(idx % frames)
            report(0.5 + (idx / total) * 0.5)
          }
          setTimeout(tick, 1000 / (fps * 2))
        }
        tick()
      })
      if (hidden) document.removeEventListener('visibilitychange', hidden)
      await wait(1000 / 30 + 20) // let the last frame reach the recorder
      if (recorder.state !== 'inactive') recorder.stop()
      stream.getTracks().forEach(t => t.stop())
      await stopped
      if (parts.length && !broke) {
        report(1)
        return { blob: new Blob(parts, { type: support.mime.split(';')[0] }), ext: support.ext }
      }
      support = refuse(support.mime) // once more, in the next format
      if (!support) throw new Error('This browser recorded an empty video. Use GIF instead.')
    }
  } finally {
    sleep()
    if (hidden) document.removeEventListener('visibilitychange', hidden)
    if (rec && rec.state !== 'inactive') rec.stop()
    stream?.getTracks().forEach(t => t.stop())
    bitmaps.forEach(b => b.close())
  }
}
