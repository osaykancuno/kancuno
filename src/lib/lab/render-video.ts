// The video of a track (K Motion, Sound) or of a visitor's own video (Image Wrap), made one picture after the other, as long
// as it takes, and put together here. Nothing is lost on a slow device: always the same size, always thirty pictures a
// second, the sound exactly under them. Where a browser cannot encode (Safari before 26 has no AAC, Firefox neither)
// record.ts records it while it plays.
import { clipNow, clipSeconds, findClip, seek, type Clip } from './clip'
import { clipOf, frameOf, shapeOf, type KDesign } from './design'
import { stayAwake } from './export'
import { writeMp4, type Sample } from './mp4'
import type { LiveOptions } from './record'
import { HIDDEN } from './video'

export interface Made { blob: Blob; ext: string; w: number; h: number }
/** The best video this browser can make: picture by picture, or recorded while it plays where it cannot, or if that fails */
export async function makeVideo(d: KDesign, o: LiveOptions): Promise<Made> {
  const codec = await canRender(d, !!o.sound)
  if (codec) {
    try { return await renderVideo(d, codec, o) } catch (e) {
      if (o.signal?.aborted || (e instanceof Error && (e.name === 'AbortError' || e.message === HIDDEN))) throw e
    }
  }
  return (await import('./record')).recordLive(d, o)
}

const FPS = 30, RATE = 48000
const PROFILES = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']
const pictureOf = (codec: string, w: number, h: number): VideoEncoderConfig => ({ codec, width: w, height: h, bitrate: 10_000_000, framerate: FPS, avc: { format: 'avc' } })
const SOUND: AudioEncoderConfig = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 192_000 }

/** can this browser do it, for this design? */
export async function canRender(d: KDesign, sound = true): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' || (sound && typeof AudioEncoder === 'undefined')) return null
  if (clipOf(d) && !('requestVideoFrameCallback' in HTMLVideoElement.prototype)) return null
  const { w, h } = sizeOf(d)
  try {
    if (sound && !(await AudioEncoder.isConfigSupported(SOUND)).supported) return null
    for (const c of PROFILES) if ((await VideoEncoder.isConfigSupported(pictureOf(c, w, h))).supported) return c
  } catch { /* asked for something it does not know */ }
  return null
}
const sizeOf = (d: KDesign) => { const a = shapeOf(d), thin = Math.min(a, 1 / a); return frameOf(d, Math.min(1920, 1080 / thin), true) }

export async function renderVideo(d: KDesign, codec: string, o: LiveOptions): Promise<Made> {
  const { withShared, webgl } = await import('./k3d')
  if (!webgl()) throw new Error('The video needs WebGL, which this browser does not provide.')
  const stopped = () => { if (o.signal?.aborted) { const e = new Error('Export cancelled.'); e.name = 'AbortError'; throw e } }
  const { w, h } = sizeOf(d), frames = Math.max(1, Math.round(o.seconds * FPS)), sleep = stayAwake()
  const canvas = document.createElement('canvas')
  canvas.className = 'lab-rec'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.width = w
  canvas.height = h
  let broke: Error | null = null
  const fail = (e: Error) => { broke ??= e }
  const pics: Sample[] = [], sounds: Uint8Array[] = []
  let lead = 0 // an encoder that puts a silence of its own first says so: its first piece begins before the start
  let config: Uint8Array | null = null, voice: Uint8Array | null = null, matrix: [number, number, number, boolean] | undefined
  const bytes = (b: AllowSharedBufferSource) => new Uint8Array(b instanceof ArrayBuffer ? b.slice(0) : (b as ArrayBufferView).buffer.slice((b as ArrayBufferView).byteOffset, (b as ArrayBufferView).byteOffset + (b as ArrayBufferView).byteLength) as ArrayBuffer)
  const ve = new VideoEncoder({
    error: fail,
    output: (c, meta) => {
      const data = new Uint8Array(c.byteLength)
      c.copyTo(data)
      pics.push({ data, key: c.type === 'key', at: c.timestamp })
      const dc = meta?.decoderConfig
      if (dc?.description && !config) {
        config = bytes(dc.description)
        // the numbers a player needs to give the colours back as they were
        const s = dc.colorSpace, P: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6 }, T: Record<string, number> = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, M: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6 }
        if (s?.matrix && M[s.matrix]) matrix = [P[s.primaries ?? ''] ?? 1, T[s.transfer ?? ''] ?? 1, M[s.matrix], !!s.fullRange]
      }
    },
  })
  const ae = !o.sound ? null : new AudioEncoder({ error: fail, output: (c, meta) => { const data = new Uint8Array(c.byteLength); c.copyTo(data); if (!sounds.length && c.timestamp < 0) lead = Math.round((-c.timestamp / 1e6) * RATE); sounds.push(data); if (meta?.decoderConfig?.description) voice ??= bytes(meta.decoderConfig.description) } })
  const room = async (e: VideoEncoder | AudioEncoder, most: number) => { while (e.encodeQueueSize > most && !broke) await new Promise(r => setTimeout(r, 4)); if (broke) throw broke; stopped() }
  try {
    ve.configure(pictureOf(codec, w, h))
    if (ae && o.sound) {
    ae.configure(SOUND)
    // the part of the track, its ends softened, in two channels at 48 kHz
    const off = new OfflineAudioContext(2, Math.round((frames / FPS) * RATE), RATE), src = off.createBufferSource(), gain = off.createGain(), end = frames / FPS
    src.buffer = o.sound.buffer
    src.connect(gain).connect(off.destination)
    gain.gain.setValueAtTime(0, 0)
    gain.gain.linearRampToValueAtTime(1, 0.015)
    if (o.sound.from + end < o.sound.buffer.duration - 0.1) { gain.gain.setValueAtTime(1, end - 0.35); gain.gain.linearRampToValueAtTime(0, end) }
    src.start(0, o.sound.from)
    const part = await off.startRendering(), L = part.getChannelData(0), R = part.getChannelData(1)
    for (let at = 0; at < L.length; at += 4800) {
      const n = Math.min(4800, L.length - at), both = new Float32Array(n * 2)
      both.set(L.subarray(at, at + n))
      both.set(R.subarray(at, at + n), n)
      const a = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((at / RATE) * 1e6), data: both })
      ae.encode(a)
      a.close()
      await room(ae, 20)
    }
    await ae.flush()
    }
    await withShared(async r => {
      await r.prepare(d)
      r.setSize(w, h)
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) throw new Error('Canvas is not available in this browser.')
      o.stage?.appendChild(canvas)
      let i = 0
      const one = async () => {
        const t = i / FPS
        r.render(d, t, { levels: o.levels?.(t) ?? null, glitch: o.glitch })
        ctx.fillStyle = '#0d0b08'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(r.canvas, 0, 0, w, h)
        const f = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
        ve.encode(f, { keyFrame: i % (FPS * 2) === 0 })
        f.close()
        i++ // on its own line: inside the call it would not count when nobody listens
        o.onProgress?.(i / frames)
        await room(ve, 4)
      }
      const name = clipOf(d), clip = name ? clipNow(name) ?? await findClip(name) : null, from = d.img?.from ?? 0
      // with a video inside: it stops on each of its pictures; shorter than the track, it goes round
      if (clip) for (let base = 0, len = clipSeconds(clip, from); i < frames; base += len) {
        await through(clip, from, async at => { while (i < frames && i / FPS <= base + Math.min(at, len) + 0.5 / FPS) await one() }, () => i >= frames || i / FPS >= base + len - 0.5 / FPS, stopped)
        while (i < Math.min(frames, Math.round((base + len) * FPS))) await one() // its last picture, to the end of its time
      }
      else while (i < frames) { await one(); if (i % 3 === 2) await new Promise(res => setTimeout(res, 0)) } // the page stays alive
      r.rest()
    })
    await ve.flush()
    if (broke) throw broke
    if (!config || (ae && !voice) || pics.length !== frames) throw new Error('This browser did not finish the video.')
    return { blob: new Blob([writeMp4({ w, h, fps: FPS, config, samples: pics, matrix }, ae && voice ? { rate: RATE, channels: 2, config: voice, samples: sounds, lead } : null)], { type: 'video/mp4' }), ext: 'mp4', w, h }
  } finally {
    sleep()
    canvas.remove()
    if (ve.state !== 'closed') ve.close()
    if (ae && ae.state !== 'closed') ae.close()
  }
}

/** A video from `from` on, every picture of it: stopped on each one for the work it asks, then on. `take` is told where it is,
 *  in seconds. (Measured: no picture missed; playing it slowly instead lost some) */
async function through(c: Clip, from: number, take: (at: number) => Promise<void>, over: () => boolean, stopped: () => void): Promise<void> {
  const el = c.el
  el.pause()
  await seek(el, from)
  let seen = performance.now()
  try {
    await new Promise<void>((ok, no) => {
      let id = 0, done = false
      const end = (e?: unknown) => {
        if (done) return
        done = true
        el.cancelVideoFrameCallback(id)
        clearInterval(watch)
        document.removeEventListener('visibilitychange', hid)
        el.removeEventListener('ended', fin)
        if (e) no(e); else ok()
      }
      const fin = () => { if (!busy) end() }
      const hid = () => { if (document.hidden) end(new Error(HIDDEN)) }
      let busy = false
      const step = async (_: number, m: VideoFrameCallbackMetadata) => {
        if (done) return
        busy = true
        el.pause()
        try { stopped(); await take(Math.max(0, m.mediaTime - from)) } catch (e) { end(e); return }
        busy = false
        seen = performance.now()
        if (over() || el.ended) { end(); return }
        id = el.requestVideoFrameCallback(step)
        el.play().catch(end)
      }
      const watch = window.setInterval(() => { try { stopped() } catch (e) { end(e); return } if (!busy && performance.now() - seen > 4000) end(new Error('The video stopped.')) }, 250)
      document.addEventListener('visibilitychange', hid)
      el.addEventListener('ended', fin)
      hid()
      id = el.requestVideoFrameCallback(step)
      el.play().catch(end)
    })
  } finally { el.pause() }
}
