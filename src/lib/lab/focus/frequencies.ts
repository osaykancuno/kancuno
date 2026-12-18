// The frequencies of Focus: music and sounds made live in the browser with Web Audio, note by note.
// No files, no streams, no licences: each one is a small score that never plays the same way twice.
// A frequency schedules its notes ahead of time (tick) into its own bus; works on an OfflineAudioContext
// too, which is how their levels were set: about -20 dBFS each, never clipping.

export interface Voice { tick(until: number): void; stop(at: number): void }
export interface Frequency {
  id: string
  name: string
  /** the name on K1N0's centre block, one word a line */
  lines: string[]
  kind: string
  /** palette indexes (onchain K1N0): centre block, front blocks, the light of the room */
  colours: [centre: number, fronts: number, room: number]
  level: number // evens out the loudness between frequencies
  make(c: BaseAudioContext, out: AudioNode, hall: AudioNode, start: number): Voice
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]

// ── Sound pieces ──────────────────────────────────────────────────────────
type Kind = 'white' | 'pink' | 'brown'
const noises = new WeakMap<BaseAudioContext, Partial<Record<Kind, AudioBuffer>>>()
/** Ten seconds of stereo noise whose end runs into its start, kept once per context */
function noise(c: BaseAudioContext, kind: Kind): AudioBuffer {
  const kept = noises.get(c) ?? {}
  noises.set(c, kept)
  if (kept[kind]) return kept[kind]!
  const n = c.sampleRate * 10, fade = c.sampleRate, b = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(n + fade)
    let brown = 0, p0 = 0, p1 = 0, p2 = 0
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1
      if (kind === 'white') raw[i] = w * 0.5
      else if (kind === 'brown') { brown = (brown + 0.02 * w) / 1.02; raw[i] = brown * 3.2 }
      else { p0 = 0.99765 * p0 + w * 0.099046; p1 = 0.963 * p1 + w * 0.2965164; p2 = 0.57 * p2 + w * 1.0526913; raw[i] = (p0 + p1 + p2 + w * 0.1848) * 0.16 }
    }
    const d = b.getChannelData(ch)
    for (let i = 0; i < n; i++) { const k = i < fade ? i / fade : 1; d[i] = raw[i] * Math.sqrt(k) + (i < fade ? raw[n + i] * Math.sqrt(1 - k) : 0) }
  }
  return (kept[kind] = b)
}

/** The room every frequency plays in: a soft, dark tail */
export function makeHall(c: BaseAudioContext, seconds = 4.5): ConvolverNode {
  const n = Math.floor(c.sampleRate * seconds), b = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let low = 0
    for (let i = 0; i < n; i++) {
      const t = i / n
      low += (Math.random() * 2 - 1 - low) * (0.55 - 0.45 * t) // darker as it fades
      d[i] = low * (1 - t) ** 2.6 * Math.min(1, i / (c.sampleRate * 0.012))
    }
  }
  const v = c.createConvolver()
  v.buffer = b
  return v
}

/** Keeps every sound a frequency starts, so it can be stopped whole */
class Kit {
  private on = new Set<AudioScheduledSourceNode>()
  constructor(readonly c: BaseAudioContext, readonly out: AudioNode, readonly hall: AudioNode) {}
  private keep<T extends AudioScheduledSourceNode>(s: T): T { this.on.add(s); s.onended = () => { this.on.delete(s); s.disconnect() }; return s }
  stop(at: number) { this.on.forEach(s => { try { s.stop(at) } catch { /* it ended by itself */ } }) }
  gain(v: number, to: AudioNode = this.out): GainNode { const g = this.c.createGain(); g.gain.value = v; g.connect(to); return g }
  filter(type: BiquadFilterType, f: number, q = 0.7, to: AudioNode = this.out): BiquadFilterNode { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b }
  osc(type: OscillatorType, f: number, at: number, end: number, to: AudioNode, cents = 0): OscillatorNode {
    const o = this.keep(this.c.createOscillator())
    o.type = type; o.frequency.value = f; o.detune.value = cents
    o.connect(to); o.start(at); o.stop(end)
    return o
  }
  /** a bed of noise that goes on until the frequency stops */
  bed(kind: Kind, at: number, to: AudioNode): AudioBufferSourceNode {
    const s = this.keep(this.c.createBufferSource())
    s.buffer = noise(this.c, kind); s.loop = true
    s.connect(to); s.start(at, Math.random() * 8)
    return s
  }
  puff(kind: Kind, at: number, len: number, to: AudioNode) {
    const s = this.keep(this.c.createBufferSource())
    s.buffer = noise(this.c, kind)
    s.connect(to); s.start(at, Math.random() * 9, len)
  }
  /** a very slow movement of a value, forever */
  drift(param: AudioParam, at: number, depth: number, period: number) {
    const g = this.c.createGain(); g.gain.value = depth; g.connect(param)
    const o = this.keep(this.c.createOscillator()); o.frequency.value = 1 / period; o.connect(g); o.start(at)
  }
  /** attack and release around a held level */
  env(at: number, peak: number, attack: number, hold: number, release: number, to: AudioNode): GainNode {
    const g = this.c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + attack)
    g.gain.setValueAtTime(peak, at + attack + hold)
    g.gain.linearRampToValueAtTime(0, at + attack + hold + release)
    g.connect(to)
    return g
  }
  /** struck: a quick attack, then it dies away */
  hit(at: number, peak: number, decay: number, to: AudioNode, attack = 0.005): GainNode {
    const g = this.c.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak, at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
    g.gain.linearRampToValueAtTime(0, at + attack + decay + 0.02)
    g.connect(to)
    return g
  }
  /** dry to the bus and a part of it to the hall, at a place between left and right */
  place(pan: number, wet: number): AudioNode {
    const p = this.c.createStereoPanner(); p.pan.value = pan
    p.connect(this.out)
    const w = this.c.createGain(); w.gain.value = wet
    p.connect(w).connect(this.hall)
    return p
  }
  pad(notes: readonly number[], at: number, len: number, peak: number, cutoff: number, to: AudioNode) {
    const rise = Math.min(4, len * 0.35), g = this.env(at, peak / Math.sqrt(notes.length), rise, len - rise * 2, rise + 1.5, to)
    const f = this.filter('lowpass', cutoff * 0.6, 0.4, g)
    f.frequency.setValueAtTime(cutoff * 0.55, at)
    f.frequency.linearRampToValueAtTime(cutoff, at + len * 0.5)
    f.frequency.linearRampToValueAtTime(cutoff * 0.5, at + len + 1.5)
    for (const n of notes) for (const d of [-6, 5]) this.osc(d < 0 ? 'sawtooth' : 'triangle', hz(n), at, at + len + 2, f, d + rnd(-2, 2))
  }
  /** a small bell: two sines, the second not quite in tune with the first */
  bell(n: number, at: number, peak: number, to: AudioNode) {
    this.osc('sine', hz(n), at, at + 4.2, this.hit(at, peak, 4, to))
    this.osc('sine', hz(n) * 2.756, at, at + 1.4, this.hit(at, peak * 0.22, 1.2, to))
  }
  /** an old electric piano */
  keys(n: number, at: number, len: number, peak: number, to: AudioNode) {
    const g = this.hit(at, peak, len, to, 0.008), o = this.osc('sine', hz(n), at, at + len + 0.1, g)
    const m = this.c.createGain()
    m.gain.setValueAtTime(hz(n) * 1.1, at); m.gain.exponentialRampToValueAtTime(hz(n) * 0.08, at + len * 0.5)
    m.connect(o.frequency)
    this.osc('sine', hz(n), at, at + len + 0.1, m)
    this.osc('sine', hz(n) * 2, at, at + len * 0.6, this.hit(at, peak * 0.12, len * 0.5, to))
  }
  /** a piano with felt on its strings */
  felt(n: number, at: number, peak: number, to: AudioNode) {
    const f = hz(n), len = Math.min(7, 900 / f + 2.4)
    ;[[1, 1, 1], [2, 0.32, 0.6], [3, 0.12, 0.4], [4.02, 0.05, 0.25]].forEach(([k, a, d]) => this.osc('sine', f * k, at, at + len * d + 0.1, this.hit(at, peak * a, len * d, to, 0.012), rnd(-2, 2)))
    this.puff('brown', at, 0.05, this.hit(at, peak * 0.5, 0.04, to, 0.002))
  }
}

/** Plays `step` again and again, each time `step` says how long until the next */
const loop = (start: number, step: (at: number, i: number) => number) => {
  let at = start, i = 0
  return (until: number) => { while (at < until) at += step(at, i++) }
}

// ── The frequencies ───────────────────────────────────────────────────────
export const FREQUENCIES: Frequency[] = [
  {
    id: 'first-light', name: 'First Light', lines: ['FIRST', 'LIGHT'], kind: 'Ambient', colours: [2, 15, 2], level: 1,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), wide = k.place(0, 0.7)
      const chords = [[41, 53, 57, 60, 64], [45, 52, 60, 64, 67], [38, 53, 57, 60, 64], [43, 50, 59, 62, 69], [36, 52, 55, 59, 62]]
      let now = chords[0]
      const a = loop(start, (at, i) => { now = chords[i % chords.length]; k.pad(now, at, 11, 0.16, 900, wide); return 9 })
      const b = loop(start + 5, at => { k.bell(pick(now.slice(2)) + pick([12, 24]), at, rnd(0.02, 0.05), k.place(rnd(-0.7, 0.7), 1)); return rnd(1.4, 5) })
      return { tick: u => { a(u); b(u) }, stop: t => k.stop(t) }
    },
  },
  {
    id: 'night-clay', name: 'Night Clay', lines: ['NIGHT', 'CLAY'], kind: 'Lo-fi beat', colours: [10, 0, 10], level: 1.9,
    make(c, out, hall, start) {
      const tape = c.createBiquadFilter(); tape.type = 'lowpass'; tape.frequency.value = 3400; tape.Q.value = 0.3; tape.connect(out)
      const k = new Kit(c, tape, hall), beat = 60 / 74, sw = beat * 0.09 // the off-beats come a little late
      const bars = [[50, 53, 57, 60, 64], [43, 53, 59, 64, 69], [48, 52, 55, 59, 62], [45, 52, 55, 60, 62]]
      const chord = k.place(-0.1, 0.25), lead = k.place(0.3, 0.5)
      k.bed('pink', start, k.filter('highpass', 1800, 0.5, k.gain(0.035)))
      const bar = loop(start + 0.1, (at, i) => {
        const ch = bars[i % 4], soft = i % 8 < 2
        for (const [b, v] of [[0, 1], [2.5, 0.62]]) ch.slice(1).forEach((n, j) => k.keys(n, at + b * beat + j * 0.018 + (b % 1 ? sw : 0), b ? 1.5 : 2.4, 0.085 * v, chord))
        for (const [b, n, v] of [[0, ch[0] - 12, 1], [1.75, ch[0] - 12, 0.6], [2.5, ch[0] - 5, 0.7]]) { const t = at + b * beat; k.osc('triangle', hz(n), t, t + 0.75, k.hit(t, 0.26 * v, 0.65, tape, 0.012)) }
        if (!soft) {
          for (const b of [0, 1.75, 2.5]) { const t = at + b * beat + (b % 1 ? sw : 0), g = k.hit(t, b ? 0.3 : 0.42, 0.22, tape, 0.003), o = k.osc('sine', 120, t, t + 0.3, g); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.09) }
          for (const b of [1, 3]) { const t = at + b * beat + 0.012; k.puff('white', t, 0.2, k.filter('bandpass', 1900, 0.6, k.hit(t, 0.2, 0.15, tape, 0.002))) }
          for (let h = 0; h < 8; h++) { const t = at + h * beat / 2 + (h % 2 ? sw : 0); k.puff('white', t, 0.06, k.filter('highpass', 6500, 0.5, k.hit(t, h % 2 ? 0.05 : 0.09, 0.045, tape, 0.001))) }
        }
        if (i % 2 && Math.random() < 0.75) { let t = at + pick([0.5, 1, 1.5]) * beat; for (let j = 0; j < 3; j++) { k.keys(pick([69, 72, 74, 76, 79, 81]), t, 1.2, rnd(0.04, 0.07), lead); t += pick([0.5, 0.75, 1]) * beat } }
        return beat * 4
      })
      return { tick: bar, stop: t => k.stop(t) }
    },
  },
  {
    id: 'seven-blocks', name: 'Seven Blocks', lines: ['SEVEN', 'BLOCKS'], kind: 'Synth pulse', colours: [6, 13, 6], level: 1.4,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), step = 60 / 100 / 4
      const run = [0, 7, 12, 14, 15, 19, 24] // seven notes over bars of sixteen: it comes round again only after seven bars
      const roots = [45, 41, 48, 43], wide = k.place(0, 0.5), right = k.place(0.35, 0.35), left = k.place(-0.35, 0.35)
      const sweep = (at: number) => 700 + 1500 * (0.5 - 0.5 * Math.cos((at - start) / 23))
      const seq = loop(start + 0.1, (at, i) => {
        const bar = Math.floor(i / 16), root = roots[Math.floor(bar / 4) % 4]
        const f = k.filter('lowpass', sweep(at), 3, k.hit(at, i % 4 ? 0.075 : 0.11, 0.26, i % 2 ? right : left, 0.004))
        const third = root === 45 || root === 43 ? 0 : 1 // minor over A and G, major over F and C
        k.osc('sawtooth', hz(root + 12 + run[i % 7] + (run[i % 7] === 15 ? third : 0)), at, at + 0.32, f)
        if (i % 4 === 0) { const o = k.osc('sine', 95, at, at + 0.25, k.hit(at, 0.22, 0.18, out, 0.003)); o.frequency.setValueAtTime(95, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.08) }
        if (i % 8 === 2 || i % 8 === 5) k.osc('triangle', hz(root - 12), at, at + 0.4, k.hit(at, 0.2, 0.34, out, 0.008))
        if (i % 64 === 0) k.pad([root, root + 7, root + 12, root + 15 + third], at, step * 64, 0.11, 700, wide)
        return step
      })
      return { tick: seq, stop: t => k.stop(t) }
    },
  },
  {
    id: 'slow-x', name: 'Slow X', lines: ['SLOW', 'X'], kind: 'Felt piano', colours: [4, 12, 4], level: 1.2,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), left = k.place(-0.25, 0.5), right = k.place(0.2, 0.65)
      const hands = [[45, 52, 60], [41, 48, 57], [48, 55, 64], [43, 50, 59], [38, 45, 53]]
      const scale = [64, 67, 69, 71, 72, 74, 76, 79]
      let spot = 3
      const low = loop(start + 0.1, (at, i) => { hands[i % 5].forEach((n, j) => k.felt(n, at + j * rnd(0.5, 0.7), 0.16, left)); return rnd(5.6, 6.6) })
      const high = loop(start + 3.2, at => {
        // a melody that walks: mostly to a neighbour, at times a rest
        if (Math.random() < 0.24) return rnd(1.6, 3.4)
        spot = Math.max(0, Math.min(scale.length - 1, spot + pick([-2, -1, -1, 1, 1, 2])))
        k.felt(scale[spot], at, rnd(0.08, 0.15), right)
        return pick([0.62, 0.62, 1.24, 1.24, 1.86]) * rnd(0.97, 1.05)
      })
      return { tick: u => { low(u); high(u) }, stop: t => k.stop(t) }
    },
  },
  {
    id: 'rain-on-clay', name: 'Rain on Clay', lines: ['RAIN', 'ON CLAY'], kind: 'Rain', colours: [6, 7, 7], level: 0.9,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall)
      const fall = k.gain(0.34), body = k.filter('lowpass', 5200, 0.3, fall), near = k.gain(0.2)
      k.bed('pink', start, k.filter('highpass', 420, 0.4, body))
      k.bed('brown', start, k.filter('lowpass', 260, 0.5, near))
      k.drift(fall.gain, start, 0.08, 23)
      k.drift(body.frequency, start, 1300, 37)
      const drops = loop(start + 0.3, at => {
        const f = rnd(900, 3200), g = k.hit(at, rnd(0.012, 0.06), rnd(0.02, 0.06), k.place(rnd(-0.9, 0.9), 0.35), 0.001)
        const o = k.osc('sine', f, at, at + 0.12, g); o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.6, at + 0.06)
        return rnd(0.03, 0.22)
      })
      const far = k.place(0, 0.9), chords = [[45, 52, 59, 60], [41, 48, 55, 64], [48, 55, 62, 64], [43, 50, 57, 62]]
      const pads = loop(start + 2, (at, i) => { k.pad(chords[i % 4], at, 16, 0.07, 620, far); return 14 })
      return { tick: u => { drops(u); pads(u) }, stop: t => k.stop(t) }
    },
  },
  {
    id: 'deep-ink', name: 'Deep Ink', lines: ['DEEP', 'INK'], kind: 'Drone', colours: [3, 2, 3], level: 0.6,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), wide = k.place(0, 0.6)
      const body = k.filter('lowpass', 340, 1.2, wide)
      k.drift(body.frequency, start, 170, 41)
      ;[[38, 0.13, 53], [45, 0.09, 31], [50, 0.07, 43], [57, 0.035, 29]].forEach(([n, v, p], i) => {
        const g = k.gain(v, body)
        k.drift(g.gain, start, v * 0.45, p)
        for (const d of [-7, 6]) k.osc(i ? 'sawtooth' : 'triangle', hz(n), start, start + 86400, g, d + i)
      })
      k.bed('brown', start, k.filter('lowpass', 500, 0.4, k.gain(0.12)))
      const swells = loop(start + 9, at => { k.pad([pick([50, 53, 57]), pick([62, 64, 65])], at, 12, 0.07, 800, wide); return rnd(13, 22) })
      return { tick: swells, stop: t => k.stop(t) }
    },
  },
  {
    id: 'still-field', name: 'Still Field', lines: ['STILL', 'FIELD'], kind: 'Brown noise', colours: [8, 15, 8], level: 0.75,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), g = k.gain(0.8), f = k.filter('lowpass', 620, 0.3, g)
      k.bed('brown', start, f)
      k.drift(f.frequency, start, 160, 47)
      k.drift(g.gain, start, 0.07, 19)
      return { tick: () => undefined, stop: t => k.stop(t) }
    },
  },
]
