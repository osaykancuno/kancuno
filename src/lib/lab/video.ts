// Video export: MP4 (H.264), which X, Instagram and a phone's gallery take; WebM only where the browser cannot write
// one (Firefox): X refuses it. Browser only: call from event handlers.
import { periodOf, type KDesign } from './design'
import { renderFrame } from './export'
import type { Glitch } from './glitch'

const CANDIDATES: { mime: string; ext: string }[] = [
  { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
  { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  { mime: 'video/webm;codecs=vp8', ext: 'webm' },
  { mime: 'video/webm', ext: 'webm' },
  { mime: 'video/mp4', ext: 'mp4' },
]

// what this browser said it could write, and then wrote nothing (some phones have no room left for one more encoder)
const refused = new Set<string>()
/** An empty recording: the next one is made in the next format, if there is another */
export function refuse(mime: string) { refused.add(mime); return videoSupport() ?? (refused.clear(), null) }

export function videoSupport(): { mime: string; ext: string } | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return null
  if (typeof HTMLCanvasElement === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null
  if (typeof createImageBitmap !== 'function') return null
  // plain video/mp4 is H.264 on Safari, and may be VP9 elsewhere: there it comes last
  const list = /^Apple/.test(navigator.vendor) ? [...CANDIDATES].reverse() : CANDIDATES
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
  // Pre-rendered frames are size²·4 bytes each: keep the whole set under ~256 MB
  const size = Math.min(o.size ?? 720, Math.floor(Math.sqrt(256e6 / (frames * 4)) / 2) * 2)
  const fps = frames / period // exact loop length
  const report = (f: number) => o.onProgress?.(Math.min(1, Math.max(0, f)))
  const bitmaps: ImageBitmap[] = []
  let stream: MediaStream | undefined
  let rec: MediaRecorder | undefined
  let hidden: (() => void) | undefined
  // nobody touches the screen while a video is made: without this a phone locks itself, and the video is lost
  let over = false, lock: WakeLockSentinel | undefined
  navigator.wakeLock?.request('screen').then(w => { if (over) void w.release(); else lock = w }, () => undefined)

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
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available in this browser.')
    const draw = (i: number) => {
      ctx.fillStyle = '#0d0b08'
      ctx.fillRect(0, 0, size, size)
      ctx.drawImage(bitmaps[i], 0, 0, size, size)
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
    over = true
    void lock?.release().catch(() => undefined)
    if (hidden) document.removeEventListener('visibilitychange', hidden)
    if (rec && rec.state !== 'inactive') rec.stop()
    stream?.getTracks().forEach(t => t.stop())
    bitmaps.forEach(b => b.close())
  }
}
