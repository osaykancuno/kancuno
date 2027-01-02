// K Motion, Sound: the video made one picture after the other, as long as it takes, and put together here. Nothing is lost
// on a slow device: always the same size, always thirty pictures a second, the sound exactly under them. Where a browser
// cannot encode (Safari before 26 has no AAC, Firefox neither) the answer is null, and record.ts records it while it plays.
import { clipOf, frameOf, shapeOf, type KDesign } from './design'
import { stayAwake } from './export'
import { writeMp4, type Sample } from './mp4'
import type { LiveOptions } from './record'

const FPS = 30, RATE = 48000
const PROFILES = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']
const pictureOf = (codec: string, w: number, h: number): VideoEncoderConfig => ({ codec, width: w, height: h, bitrate: 10_000_000, framerate: FPS, avc: { format: 'avc' } })
const SOUND: AudioEncoderConfig = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 192_000 }

/** can this browser do it, for this design? (a video inside it must play: it is recorded) */
export async function canRender(d: KDesign): Promise<string | null> {
  if (clipOf(d) || typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null
  const { w, h } = sizeOf(d)
  try {
    if (!(await AudioEncoder.isConfigSupported(SOUND)).supported) return null
    for (const c of PROFILES) if ((await VideoEncoder.isConfigSupported(pictureOf(c, w, h))).supported) return c
  } catch { /* asked for something it does not know */ }
  return null
}
const sizeOf = (d: KDesign) => { const a = shapeOf(d), thin = Math.min(a, 1 / a); return frameOf(d, Math.min(1920, 1080 / thin), true) }

export async function renderVideo(d: KDesign, codec: string, o: LiveOptions & { sound: { buffer: AudioBuffer; from: number } }): Promise<{ blob: Blob; ext: string; w: number; h: number }> {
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
  const ae = new AudioEncoder({ error: fail, output: (c, meta) => { const data = new Uint8Array(c.byteLength); c.copyTo(data); if (!sounds.length && c.timestamp < 0) lead = Math.round((-c.timestamp / 1e6) * RATE); sounds.push(data); if (meta?.decoderConfig?.description) voice ??= bytes(meta.decoderConfig.description) } })
  const room = async (e: VideoEncoder | AudioEncoder, most: number) => { while (e.encodeQueueSize > most && !broke) await new Promise(r => setTimeout(r, 4)); if (broke) throw broke; stopped() }
  try {
    ve.configure(pictureOf(codec, w, h))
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
    await withShared(async r => {
      await r.prepare(d)
      r.setSize(w, h)
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) throw new Error('Canvas is not available in this browser.')
      o.stage?.appendChild(canvas)
      for (let i = 0; i < frames; i++) {
        const t = i / FPS
        r.render(d, t, { levels: o.levels?.(t) ?? null, glitch: o.glitch })
        ctx.fillStyle = '#0d0b08'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(r.canvas, 0, 0, w, h)
        const f = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
        ve.encode(f, { keyFrame: i % (FPS * 2) === 0 })
        f.close()
        o.onProgress?.((i + 1) / frames)
        await room(ve, 4)
        if (i % 3 === 2) await new Promise(res => setTimeout(res, 0)) // the page stays alive
      }
      r.rest()
    })
    await ve.flush()
    if (broke) throw broke
    if (!config || !voice || pics.length !== frames) throw new Error('This browser did not finish the video.')
    return { blob: new Blob([writeMp4({ w, h, fps: FPS, config, samples: pics, matrix }, { rate: RATE, channels: 2, config: voice, samples: sounds, lead })], { type: 'video/mp4' }), ext: 'mp4', w, h }
  } finally {
    sleep()
    canvas.remove()
    if (ve.state !== 'closed') ve.close()
    if (ae.state !== 'closed') ae.close()
  }
}
