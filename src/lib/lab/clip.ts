// Image Wrap: a short video in the place of a picture, worn or behind K1N0. The design carries its first frame and a name;
// the video itself stays in this browser (kept.ts) and plays here, one for the whole Lab. Browser only.
import { forget, keep, kept } from './kept'

export interface Clip { id: string; el: HTMLVideoElement; url: string; file: Blob; w: number; h: number; length: number }

/** seconds of a video that are used: what X plays as a loop, and a phone can record */
export const CLIP_MAX = 30
const CLIP_MB = 200
const TYPES = /^video\/(mp4|quicktime|webm|x-m4v|ogg)$/
export const CLIP_ACCEPT = 'video/mp4,video/quicktime,video/webm,.mov,.m4v'
export const isClip = (f: Blob) => f.type.startsWith('video/') || (f instanceof File && /\.(mp4|mov|m4v|webm)$/i.test(f.name))

const here = new Map<string, Clip>()
const asked = new Map<string, Promise<Clip | null>>()
export const clipNow = (id: string): Clip | null => here.get(id) ?? null

const once = (el: HTMLElement, good: string, ms: number, bad: string) => new Promise<void>((ok, no) => {
  const end = (e?: Error) => { clearTimeout(t); el.removeEventListener(good, yes); el.removeEventListener('error', fail); if (e) no(e); else ok() }
  const yes = () => end(), fail = () => end(new Error(bad))
  const t = setTimeout(fail, ms)
  el.addEventListener(good, yes)
  el.addEventListener('error', fail)
})

/** played for an instant and stopped. In a click, it is also the leave a phone wants to play it later (Low Power Mode) */
const touch = (el: HTMLVideoElement) => { if (el.paused) void el.play().then(() => el.pause()).catch(() => undefined) }
export const allow = (id: string | null) => { const c = id ? here.get(id) : null; if (c) touch(c.el) }

const CANNOT = 'This browser cannot play that video. Use an MP4 (H.264).'
async function openClip(file: Blob, id: string): Promise<Clip> {
  const el = document.createElement('video')
  el.muted = true // its sound goes into the saved video, not into the room
  el.playsInline = true
  el.preload = 'auto'
  el.setAttribute('playsinline', '')
  const url = URL.createObjectURL(file)
  try {
    const ready = once(el, 'loadeddata', 20_000, CANNOT)
    el.src = url
    el.load()
    touch(el) // an iPhone opens only the title page of a video that was never played
    await ready
    if (!el.videoWidth || !el.videoHeight) throw new Error(CANNOT)
    if (!Number.isFinite(el.duration)) { // a recording of a browser does not say how long it is until its end is asked for
      const known = once(el, 'durationchange', 8000, CANNOT)
      el.currentTime = 1e7
      await known.catch(() => undefined)
      await seek(el, 0)
    }
  } catch (e) {
    el.removeAttribute('src'); el.load()
    URL.revokeObjectURL(url)
    throw e
  }
  return { id, el, url, file, w: el.videoWidth, h: el.videoHeight, length: Number.isFinite(el.duration) ? el.duration : CLIP_MAX }
}

export async function seek(el: HTMLVideoElement, to: number): Promise<void> {
  if (Math.abs(el.currentTime - to) < 0.01 && el.readyState >= 2 && !el.seeking) return
  const there = once(el, 'seeked', 6000, CANNOT).catch(() => undefined)
  el.currentTime = to
  await there
}

function drop(c: Clip) {
  here.delete(c.id)
  c.el.pause()
  c.el.removeAttribute('src')
  c.el.load() // the decoder goes back to the phone, which has few
  URL.revokeObjectURL(c.url)
}

/** A video as the visitor gave it, and its first frame as a picture */
export async function takeClip(file: Blob): Promise<{ clip: Clip; first: HTMLCanvasElement }> {
  if (file.type && !TYPES.test(file.type)) throw new Error('Use an MP4, MOV or WebM video.')
  if (file.size > CLIP_MB * 1024 * 1024) throw new Error(`This video is over ${CLIP_MB} MB. Use a shorter one.`)
  const clip = await openClip(file, Math.random().toString(36).slice(2, 12).padEnd(8, '0'))
  await seek(clip.el, Math.min(0.05, clip.length / 2)) // some open on a black frame
  const first = document.createElement('canvas')
  const k = Math.min(1, 1920 / Math.max(clip.w, clip.h))
  first.width = Math.max(1, Math.round(clip.w * k))
  first.height = Math.max(1, Math.round(clip.h * k))
  first.getContext('2d')!.drawImage(clip.el, 0, 0, first.width, first.height)
  // the last two: Undo finds the one before
  const old = [...here.values()]
  if (old.length > 1) drop(old[0])
  here.set(clip.id, clip)
  void keep('clip', clip.id, file).catch(() => undefined)
  return { clip, first }
}

/** The video of a design opened again after a reload. null: it is not in this browser any more, its first frame is */
export function findClip(id: string): Promise<Clip | null> {
  const hit = here.get(id)
  if (hit) return Promise.resolve(hit)
  let p = asked.get(id)
  if (!p) {
    p = kept('clip', id).then(f => (f ? openClip(f, id) : null)).then(c => { if (c) here.set(id, c); return c }, () => null)
    asked.set(id, p)
    void p.then(c => { if (c) asked.delete(id) })
  }
  return p
}
export const forgetClip = () => { void forget('clip') }

/** It plays `from` there for CLIP_MAX seconds at most, then again: called at every frame */
export function turn(c: Clip, from: number) {
  const end = Math.min(c.length, from + CLIP_MAX)
  if (c.el.ended || c.el.currentTime >= end - 0.02 || c.el.currentTime < from - 0.3) {
    if (!c.el.seeking) c.el.currentTime = from
    if (c.el.ended) void c.el.play().catch(() => undefined)
  }
}
/** how long the saved video is */
export const clipSeconds = (c: Clip, from: number) => Math.max(0.5, Math.min(CLIP_MAX, c.length - from))
