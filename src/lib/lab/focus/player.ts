// The player of Focus: one for the whole Lab, so a frequency goes on while the visitor moves from tool to
// tool. Nothing sounds before a click on Play (browsers ask for it too). Browser only.
import { FREQUENCIES, makeHall, type Voice } from './frequencies'

export const SESSIONS = [0, 25, 50] as const // minutes; 0 = no end
export interface FocusState { playing: boolean; index: number; volume: number; session: number; endsAt: number; finished: boolean }

const KEY = 'klab:focus:v1'
const FIRST: FocusState = { playing: false, index: 0, volume: 0.7, session: 0, endsAt: 0, finished: false }
let state = FIRST
let read = false
const heard = new Set<() => void>()
const set = (p: Partial<FocusState>) => {
  state = { ...state, ...p }
  try { localStorage.setItem(KEY, JSON.stringify({ id: FREQUENCIES[state.index].id, volume: state.volume, session: state.session })) } catch { /* private mode */ }
  heard.forEach(f => f())
}
/** the last frequency, volume and session, read once in the browser */
function remember() {
  if (read || typeof window === 'undefined') return
  read = true
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { id?: string; volume?: number; session?: number }
    const index = FREQUENCIES.findIndex(f => f.id === m.id)
    state = {
      ...state, index: Math.max(0, index),
      volume: typeof m.volume === 'number' && m.volume >= 0 && m.volume <= 1 ? m.volume : state.volume,
      session: SESSIONS.find(s => s === m.session) ?? 0,
    }
  } catch { /* nothing kept */ }
}
export const focusStore = {
  subscribe(f: () => void) { heard.add(f); if (!read) { remember(); f() } return () => { heard.delete(f) } },
  get: () => state,
  server: () => FIRST,
}

const FADE = 1.6
const AHEAD = 3 // seconds written in advance: a tab in the background wakes up only now and then
let ctx: AudioContext | null = null
let master: GainNode, hall: ConvolverNode, ear: AnalyserNode
let bus: { voice: Voice; gain: GainNode } | null = null
let timer = 0
let spectrum = new Uint8Array(0)
const loud = (v: number) => v * v // a slider that feels even

// iPhone and iPad: a page's sound counts as "ambient" unless it says otherwise, and the silent switch mutes
// it. Focus is a music player, so while it plays it asks for "playback", as a song or a video does (Safari
// 16.4 on, nobody else has this). Given back at rest: the small interface sounds stay polite.
function speak(on: boolean) {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (session) try { session.type = on ? 'playback' : 'auto' } catch { /* the phone keeps its own rule */ }
}

// A call, another app or a locked screen can take the sound away while a frequency is on. It comes back by
// itself when the page is seen again; where the phone wants a tap for that, the next one anywhere does it.
let cut = false, asked = false, back = -1e9 // taken away; a tap on the control already asked for it; when it came back
const settled = () => { cut = asked = false; back = -1e9 }
function wake() {
  const c = ctx
  if (!c || !state.playing) return
  if (c.state !== 'running') { void c.resume().catch(() => undefined); return }
  // Safari can also say "running" with its clock stopped: off and on again
  const was = c.currentTime
  setTimeout(() => {
    if (state.playing && c.state === 'running' && c.currentTime === was) void c.suspend().then(() => c.resume()).catch(() => undefined)
  }, 500)
}
function watch(c: AudioContext) {
  c.addEventListener('statechange', () => {
    if (c.state !== 'running') { if (state.playing && c.currentTime > 0) cut = true } else if (cut) { settled(); back = performance.now() }
  })
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })
  addEventListener('pageshow', wake)
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (cut) wake() })
}

function open(): AudioContext | null {
  if (ctx) return ctx
  const AC = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  ctx = new AC({ latencyHint: 'playback' })
  watch(ctx)
  master = ctx.createGain()
  master.gain.value = loud(state.volume)
  const guard = ctx.createDynamicsCompressor()
  guard.threshold.value = -12; guard.ratio.value = 6; guard.attack.value = 0.01; guard.release.value = 0.3
  ear = ctx.createAnalyser()
  ear.fftSize = 1024; ear.smoothingTimeConstant = 0.82
  spectrum = new Uint8Array(ear.frequencyBinCount)
  hall = makeHall(ctx)
  guard.connect(ear) // the blocks move with the music, whatever the volume
  guard.connect(master).connect(ctx.destination)
  hall.connect(guard)
  wall = guard
  return ctx
}
let wall: AudioNode

function start() {
  const c = open()
  if (!c) return
  const f = FREQUENCIES[state.index], at = c.currentTime + 0.08, gain = c.createGain()
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(f.level, at + FADE)
  gain.connect(wall)
  bus = { gain, voice: f.make(c, gain, hall, at) }
  const write = () => { bus?.voice.tick(c.currentTime + AHEAD); if (state.endsAt && Date.now() >= state.endsAt) finish() }
  write()
  clearInterval(timer)
  timer = window.setInterval(write, 400)
}
function leave() {
  clearInterval(timer)
  if (!ctx || !bus) return
  const { gain, voice } = bus, t = ctx.currentTime
  bus = null
  gain.gain.cancelScheduledValues(t)
  gain.gain.setTargetAtTime(0, t, FADE / 4)
  voice.stop(t + FADE)
  setTimeout(() => gain.disconnect(), FADE * 1000 + 300)
}
const finish = () => { settled(); leave(); set({ playing: false, endsAt: 0, finished: true }); rest() }
// with nothing playing the sound card is let go, after the last tail has faded
let resting = 0
const rest = () => { clearTimeout(resting); resting = window.setTimeout(() => { if (!state.playing) void ctx?.suspend().then(() => { if (!state.playing) speak(false) }).catch(() => undefined) }, 7000) }

export const focus = {
  /** false when this browser has no Web Audio */
  play(): boolean {
    speak(true) // before the sound card opens
    const c = open()
    if (!c) return false
    clearTimeout(resting)
    void c.resume().catch(() => undefined)
    if (!bus) start()
    set({ playing: true, finished: false, endsAt: state.session ? Date.now() + state.session * 60_000 : 0 })
    return true
  },
  pause() { settled(); leave(); set({ playing: false, endsAt: 0 }); rest() },
  toggle() {
    // on, but the phone took the sound away: this tap brings it back instead of pausing (a second one pauses)
    if (state.playing && ((cut && !asked) || performance.now() - back < 500)) { wake(); asked = true; back = -1e9; return true }
    return state.playing ? (focus.pause(), true) : focus.play()
  },
  tune(index: number) {
    const n = FREQUENCIES.length, i = ((index % n) + n) % n
    if (i === state.index) return
    const on = state.playing
    if (on) leave()
    set({ index: i })
    if (on) start()
  },
  next() { focus.tune(state.index + 1) },
  volume(v: number) {
    set({ volume: Math.min(1, Math.max(0, v)) })
    if (ctx) master.gain.setTargetAtTime(loud(state.volume), ctx.currentTime, 0.05)
  },
  session(minutes: number) { set({ session: minutes, endsAt: state.playing && minutes ? Date.now() + minutes * 60_000 : 0 }) },
  /** how strong the music is now in four bands, low to high, 0 to 1 */
  bands(): [number, number, number, number] {
    if (!ctx || !bus) return [0, 0, 0, 0]
    ear.getByteFrequencyData(spectrum)
    const hzPerBin = ctx.sampleRate / ear.fftSize
    const band = (a: number, b: number) => { let s = 0, n = 0; for (let i = Math.max(1, Math.floor(a / hzPerBin)); i <= b / hzPerBin; i++) { s += spectrum[i]; n++ } return n ? s / n / 255 : 0 }
    return [band(40, 160), band(160, 500), band(500, 1800), band(1800, 6000)]
  },
}
