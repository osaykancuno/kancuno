// What cannot be drawn first and played after: K1N0 moving with a track (K Motion, Sound) or with a video (Image Wrap).
// It is drawn and recorded while it plays, at the largest size this device keeps up with. Browser only, from a click.
import { audio, speak, wake } from './audio'
import { clipNow, clipSeconds, findClip, seek, turn } from './clip'
import { clipOf, frameOf, shapeOf, type KDesign } from './design'
import { stayAwake } from './export'
import type { Glitch } from './glitch'
import { HIDDEN, refuse, videoSupport } from './video'

export interface LiveOptions {
  seconds: number
  sound?: { buffer: AudioBuffer; from: number } | null
  levels?: (t: number) => ArrayLike<number> | null // K Motion, Sound: how high each block is at t
  glitch?: Glitch | null
  stage?: HTMLElement | null // where it is seen while it is recorded
  signal?: AbortSignal
  onProgress?: (fraction: number) => void
}

const SHORT = [1080, 864, 720, 540] // the short side, largest first
const FPS = 30

export async function recordLive(d: KDesign, o: LiveOptions): Promise<{ blob: Blob; ext: string; w: number; h: number }> {
  let how = videoSupport(!!o.sound)
  if (!how) throw new Error('This browser cannot record video.')
  const { withShared, webgl } = await import('./k3d')
  if (!webgl()) throw new Error('The video needs WebGL, which this browser does not provide.')
  const stopped = () => { if (o.signal?.aborted) { const e = new Error('Export cancelled.'); e.name = 'AbortError'; throw e } }
  const sleep = stayAwake()
  const canvas = document.createElement('canvas')
  canvas.className = 'lab-rec'
  canvas.setAttribute('aria-hidden', 'true')
  const name = clipOf(d)
  const clip = name ? clipNow(name) ?? await findClip(name) : null
  const from = d.img?.from ?? 0
  try {
    return await withShared(async r => { // the renderer is ours until the end: nothing else changes its size
      await r.prepare(d)
      if (clip) { clip.el.pause(); await seek(clip.el, from) }
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) throw new Error('Canvas is not available in this browser.')
      const shape = shapeOf(d), thin = Math.min(shape, 1 / shape)
      const draw = (t: number) => {
        r.render(d, t, { levels: o.levels?.(t) ?? null, glitch: o.glitch })
        ctx.fillStyle = '#0d0b08'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(r.canvas, 0, 0, canvas.width, canvas.height)
      }
      // the largest size that leaves room between one frame and the next
      for (const short of SHORT) {
        const f = frameOf(d, Math.min(1920, short / thin), true)
        canvas.width = f.w
        canvas.height = f.h
        r.setSize(f.w, f.h)
        for (let i = 0; i < 2; i++) { draw(0); ctx.getImageData(0, 0, 1, 1) } // the first ones prepare the programs
        if (short === SHORT[SHORT.length - 1] || (await keepsUp(how!.mime, draw))) break
        stopped()
      }
      o.stage?.appendChild(canvas)
      for (;;) {
        const out = await once(how!, draw)
        if (out) return { blob: out, ext: how!.ext, w: canvas.width, h: canvas.height }
        how = refuse(how!.mime, !!o.sound) // once more, in the next format
        if (!how) throw new Error('This browser recorded an empty video.')
      }
    })
  } finally {
    sleep()
    canvas.remove()
    void withShared(r => r.rest())
  }

  /** a real recording of a moment, thrown away: drawing alone is not the whole work, the encoder has its share */
  async function keepsUp(mime: string, draw: (t: number) => void): Promise<boolean> {
    const picture = canvas.captureStream(FPS)
    let rec: MediaRecorder | null = null
    try { rec = new MediaRecorder(picture, { mimeType: mime.replace(/,\s*(mp4a[^,]*|opus)/, ''), videoBitsPerSecond: 10_000_000 }); rec.start(200) } catch { rec = null }
    const t0 = performance.now(), LOOK = 650
    let n = 0, last = -1
    await new Promise<void>(res => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000
        if (t * 1000 >= LOOK) { res(); return }
        if (t - last >= 1 / FPS - 0.004) { last = t; n++; draw(t) }
        setTimeout(tick, 1000 / (FPS * 3))
      }
      tick()
    })
    if (rec && rec.state !== 'inactive') rec.stop()
    picture.getTracks().forEach(t => t.stop())
    return n / (LOOK / 1000) >= FPS * 0.88
  }

  async function once(format: { mime: string }, draw: (t: number) => void): Promise<Blob | null> {
    stopped()
    if (document.hidden) throw new Error(HIDDEN)
    if (clip) await seek(clip.el, from)
    draw(0)
    const ac = o.sound ? audio() : null
    if (ac) speak(true)
    if (o.sound && !(await wake())) throw new Error('The sound did not start. Press the button again.') // a phone wants a fresh tap
    const picture = canvas.captureStream(FPS)
    const line = ac?.createMediaStreamDestination()
    const stream = new MediaStream([...picture.getVideoTracks(), ...(line?.stream.getAudioTracks() ?? [])])
    const rec = new MediaRecorder(stream, { mimeType: format.mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 })
    const parts: Blob[] = []
    let broke = false
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    const ended = new Promise<void>(res => { rec.onstop = () => res(); rec.onerror = () => { broke = true; res() } })
    let src: AudioBufferSourceNode | null = null, hidden: (() => void) | null = null
    try {
      rec.start(250)
      let now: () => number
      if (ac && o.sound && line) {
        const gain = ac.createGain(), at = ac.currentTime + 0.06, end = at + o.seconds
        src = ac.createBufferSource()
        src.buffer = o.sound.buffer
        src.connect(gain)
        gain.connect(line)
        gain.connect(ac.destination) // heard while it is recorded
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(1, at + 0.015) // no click where it is cut
        if (o.sound.from + o.seconds < o.sound.buffer.duration - 0.1) { gain.gain.setValueAtTime(1, end - 0.35); gain.gain.linearRampToValueAtTime(0, end) }
        src.start(at, o.sound.from)
        now = () => ac.currentTime - at
      } else {
        const t0 = performance.now()
        now = () => (performance.now() - t0) / 1000
      }
      if (clip) {
        await clip.el.play().catch(() => undefined)
        if (clip.el.paused) throw new Error('This phone did not let your video play. Turn off Low Power Mode and press the button again.') // never a still picture under the name of a video
      }
      await new Promise<void>((resolve, reject) => {
        hidden = () => { if (document.hidden) reject(new Error(HIDDEN)) }
        document.addEventListener('visibilitychange', hidden)
        const began = performance.now()
        let last = -1
        const tick = () => {
          try { stopped() } catch (e) { reject(e); return }
          const t = now()
          if (broke || t >= o.seconds || (clip?.el.ended && t > 0.5 && !o.sound)) { resolve(); return }
          if (performance.now() - began > (o.seconds + 15) * 1000) { reject(new Error('The recording stopped: the sound did not go on. Try again.')); return } // a call took the sound away
          if (t - last >= 1 / FPS - 0.004) {
            last = t
            if (clip && o.seconds > clipSeconds(clip, from) + 0.1) turn(clip, from) // a clip shorter than the track goes round, as in the preview
            if (clip?.el.paused && !clip.el.ended) void clip.el.play().catch(() => undefined) // the preview let it go
            draw(Math.max(0, t))
            o.onProgress?.(Math.min(1, Math.max(0, t / o.seconds)))
          }
          setTimeout(tick, 1000 / (FPS * 3))
        }
        tick()
      })
      await new Promise(res => setTimeout(res, 60)) // the last frame reaches the recorder
    } finally {
      if (hidden) document.removeEventListener('visibilitychange', hidden)
      if (rec.state !== 'inactive') rec.stop()
      try { src?.stop() } catch { /* it never started */ }
      src?.disconnect()
      if (ac) speak(false)
      clip?.el.pause()
      stream.getTracks().forEach(t => t.stop())
    }
    await ended
    if (!parts.length || broke) return null
    const blob = new Blob(parts, { type: format.mime.split(';')[0] })
    return (await seen(blob)) ? blob : null
  }
}

/** has it a picture? A phone with no encoder left may write a file with the sound alone */
const seen = (blob: Blob) => new Promise<boolean>(res => {
  const v = document.createElement('video'), url = URL.createObjectURL(blob)
  const end = (ok: boolean) => { clearTimeout(t); v.removeAttribute('src'); URL.revokeObjectURL(url); res(ok) }
  const t = setTimeout(() => end(true), 4000) // no answer is not a no
  v.muted = true
  v.preload = 'metadata'
  v.onloadedmetadata = () => end(v.videoWidth > 0)
  v.onerror = () => end(false)
  v.src = url
})

/** how long the video of a design that plays one will be */
export const secondsOf = (d: KDesign): number => { const id = clipOf(d), c = id ? clipNow(id) : null; return c ? clipSeconds(c, d.img?.from ?? 0) : 0 }
