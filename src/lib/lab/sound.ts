// K Motion, Sound: the visitor's track. Opened, measured (bands.ts) and played in this browser, never uploaded; one for
// the whole Lab, so it is still there when the visitor comes back from another tool. Browser only.
import { audio, audioNow, speak, wake } from './audio'
import { analyse, LEVEL_FPS } from './bands'
import { focus, focusStore } from './focus/player'

export interface Track { name: string; buffer: AudioBuffer; seconds: number; levels: Float32Array; wave: Float32Array }

export const TRACK_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac'
const MAX_MIN = 10
const MAX_MB = 120

const lengthOf = (file: Blob) => new Promise<number>(res => {
  const a = new Audio(), url = URL.createObjectURL(file)
  const done = (n: number) => { clearTimeout(t); a.removeAttribute('src'); URL.revokeObjectURL(url); res(n) }
  const t = setTimeout(() => done(0), 6000)
  a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0)
  a.onerror = () => done(0) // the decoder below may still know it
  a.preload = 'metadata'
  a.src = url
})

/** the sound of a file, or null: no sound in it, or this browser cannot read it */
export async function decode(file: Blob): Promise<AudioBuffer | null> {
  const c = audio()
  if (!c) return null
  try {
    const b = await c.decodeAudioData(await file.arrayBuffer())
    return b.duration > 0.1 ? b : null
  } catch { return null }
}

/** the sound of a short video. Of a long one only a part would be used, but a browser can only open all of it: no sound */
export const soundOf = (c: { file: Blob; length: number }): Promise<AudioBuffer | null> => (c.file.size < 120e6 && c.length <= 180 ? decode(c.file) : Promise.resolve(null))

let track: Track | null = null
export const trackNow = () => track
export function dropTrack() { stop(); track = null }

export async function openTrack(file: Blob, name: string, onProgress?: (f: number) => void): Promise<Track> {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`This file is over ${MAX_MB} MB. Use an MP3 or a shorter track.`)
  const long = await lengthOf(file)
  if (long > MAX_MIN * 60 + 1) throw new Error(`This track is over ${MAX_MIN} minutes. Cut the part you need and try again.`)
  if (!long && file.size > 30 * 1024 * 1024) throw new Error('This file does not say how long it is. Save it as an MP3 and try again.') // opened, it could fill the memory
  if (!audio()) throw new Error('This browser has no Web Audio: it cannot read a track.')
  dropTrack() // two tracks opened at once may be more than a phone holds
  const buffer = await decode(file)
  if (!buffer) throw new Error('This file could not be read as sound. Use an MP3, M4A or WAV.')
  if (buffer.duration > MAX_MIN * 60 + 1) throw new Error(`This track is over ${MAX_MIN} minutes. Cut the part you need and try again.`)
  // one line of sound out of two: half of each side
  const mono = new Float32Array(buffer.length), sides = Math.min(2, buffer.numberOfChannels)
  for (let c = 0; c < sides; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / sides }
  const levels = await analyse(mono, buffer.sampleRate, async f => { onProgress?.(f); await new Promise(r => setTimeout(r, 0)) })
  // its shape, for the eye: the loudest point of each slice
  const wave = new Float32Array(240), step = mono.length / wave.length
  let top = 0
  for (let i = 0; i < wave.length; i++) {
    let m = 0
    for (let k = Math.floor(i * step), e = Math.floor((i + 1) * step); k < e; k += 7) { const v = Math.abs(mono[k]); if (v > m) m = v }
    wave[i] = m
    if (m > top) top = m
  }
  if (top > 0) for (let i = 0; i < wave.length; i++) wave[i] /= top
  stop()
  return (track = { name: name.replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 60) || 'Track', buffer, seconds: buffer.duration, levels, wave })
}

/** where the sound is strongest for `seconds`: a first choice of what to use, a little before it comes in */
export function bestStart(t: Track, seconds: number): number {
  const n = t.levels.length / 14, span = Math.min(n, Math.round(seconds * LEVEL_FPS))
  if (n <= span) return 0
  const sum = new Float32Array(n + 1)
  for (let f = 0; f < n; f++) { let v = 0; for (let i = 0; i < 7; i++) v += t.levels[f * 14 + i]; sum[f + 1] = sum[f] + v }
  let at = 0, best = -1
  for (let f = 0; f + span <= n; f += 10) { const v = sum[f + span] - sum[f]; if (v > best * 1.02) { best = v; at = f } }
  return Math.max(0, Math.round((at / LEVEL_FPS) * 2) / 2)
}

// ── Listening ─────────────────────────────────────────────────────────────────
let src: AudioBufferSourceNode | null = null
let began = 0
let turnOf = 0 // the last one who asked: a stop, or another part, while the sound card wakes up
let span = { from: 0, seconds: 0 }
/** plays a part of the track, again and again. false: no sound here */
export async function play(t: Track, from: number, seconds: number, at = 0): Promise<boolean> {
  stop()
  const mine = turnOf, c = audio()
  if (!c) return false
  if (focusStore.get().playing) focus.pause() // one music at a time
  speak(true)
  await wake()
  if (mine !== turnOf) return false
  const s = c.createBufferSource()
  s.buffer = t.buffer
  s.loop = true
  s.loopStart = from
  s.loopEnd = Math.min(t.seconds, from + seconds)
  s.connect(c.destination)
  const first = at > 0 && at < seconds ? at : 0
  began = c.currentTime + 0.03 - first
  s.start(c.currentTime + 0.03, from + first)
  span = { from, seconds: s.loopEnd - from }
  src = s
  return true
}
export function stop() {
  turnOf++
  if (!src) return
  try { src.stop() } catch { /* already over */ }
  src.disconnect()
  src = null
  speak(false)
}
export const sounding = () => !!src
/** seconds into the part that plays, as it is heard now */
export const heardAt = () => {
  const ctx = audioNow()
  if (!src || !ctx) return 0
  const t = ctx.currentTime - began - (ctx.outputLatency || ctx.baseLatency || 0)
  return t <= 0 ? 0 : t % span.seconds
}
