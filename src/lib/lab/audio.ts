// One sound card for the tools that play or record the visitor's own sound (Sound, and the videos of Image Wrap).
// A phone opens it only while a finger is on the page: call wake() first thing in the click, before anything is awaited.
let ctx: AudioContext | null = null
export function audio(): AudioContext | null {
  if (ctx) return ctx
  const AC = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  return (ctx = new AC())
}
/** the same only if it is already open */
export const audioNow = () => ctx

// iPhone and iPad: with the silent switch on a page is mute, unless it says it plays music (Safari 16.4 on)
export const speak = (on: boolean) => {
  const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (s) try { s.type = on ? 'playback' : 'auto' } catch { /* the phone keeps its own rule */ }
}

/** true when it runs. A phone may never answer: it is not waited for more than a moment */
export async function wake(): Promise<boolean> {
  const c = audio()
  if (!c) return false
  if (c.state !== 'running') await Promise.race([c.resume().catch(() => undefined), new Promise(r => setTimeout(r, 2500))])
  return c.state === 'running'
}
