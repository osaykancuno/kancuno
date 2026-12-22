// The frequencies of Focus: music and sounds made live in the browser with Web Audio, note by note.
// No files, no streams, no licences: each one is a small score that never plays the same way twice.
// A frequency schedules its notes ahead of time (tick) into its own bus; works on an OfflineAudioContext
// too, which is how their levels are set: `node scripts/focus-check.cjs` measures every one, as loud as the
// others to the ear and never clipping.

export interface Voice { tick(until: number): void; stop(at: number): void }
export interface Frequency {
  id: string
  name: string
  /** the name on K1N0's centre block, one word a line */
  lines: string[]
  kind: string
  /** the row of the dial it sits in: something played, or somewhere to be */
  group: 'melody' | 'place'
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

// A plucked string (Karplus-Strong): a burst of soft noise goes round a loop as long as the note's wave and
// loses its edge at every turn. Worked out once per note and context, then only played.
const strings = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>()
function string(c: BaseAudioContext, midi: number): AudioBuffer {
  const kept = strings.get(c) ?? new Map<number, AudioBuffer>()
  strings.set(c, kept)
  const done = kept.get(midi)
  if (done) return done
  const rate = c.sampleRate, n = Math.floor(rate * 3.6), b = c.createBuffer(1, n, rate), d = b.getChannelData(0)
  const turn = rate / hz(midi) - 0.5, whole = Math.floor(turn), part = turn - whole // the average below is half a sample late
  const loss = 10 ** (-3 / (hz(midi) * 5.5))
  let soft = 0, mean = 0
  for (let i = 0; i <= whole + 1; i++) { soft += (Math.random() * 2 - 1 - soft) * 0.42; d[i] = soft; mean += soft / (whole + 2) }
  for (let i = 0; i <= whole + 1; i++) d[i] -= mean
  let last = 0, top = 0
  for (let i = whole + 2; i < n; i++) {
    const v = d[i - whole] * (1 - part) + d[i - whole - 1] * part
    d[i] = loss * 0.5 * (v + last); last = v
  }
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(d[i]))
  const end = rate * 0.4
  for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / 60, (n - i) / end) / top
  kept.set(midi, b)
  return b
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
  /** noise for a while, longer than the ten seconds kept if need be */
  swell(kind: Kind, at: number, len: number, to: AudioNode) {
    const s = this.keep(this.c.createBufferSource())
    s.buffer = noise(this.c, kind); s.loop = true
    s.connect(to); s.start(at, Math.random() * 9); s.stop(at + len)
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
  /** a string plucked by a finger */
  pluck(n: number, at: number, peak: number, to: AudioNode) {
    const s = this.keep(this.c.createBufferSource()), g = this.c.createGain()
    s.buffer = string(this.c, n); g.gain.value = peak
    s.connect(g).connect(to); s.start(at)
  }
  /** the small steel tooth of a music box */
  tine(n: number, at: number, peak: number, to: AudioNode) {
    const f = hz(n)
    this.osc('sine', f, at, at + 2.5, this.hit(at, peak, 2.4, to, 0.002), rnd(-3, 3))
    this.osc('sine', f * 2.01, at, at + 0.9, this.hit(at, peak * 0.14, 0.8, to, 0.002))
    this.osc('sine', f * 5.42, at, at + 0.2, this.hit(at, peak * 0.09, 0.14, to, 0.001))
  }
  /** a steel handpan: the note, its octave and its twelfth, under a palm */
  steel(n: number, at: number, peak: number, to: AudioNode) {
    const f = hz(n)
    ;[[1, 1, 1.9], [2, 0.42, 1.3], [3, 0.2, 0.7], [5.1, 0.03, 0.2]].forEach(([k, a, d]) => this.osc('sine', f * k, at, at + d + 0.1, this.hit(at, peak * a, d, to, 0.006), rnd(-4, 4)))
    this.puff('brown', at, 0.06, this.hit(at, peak * 0.6, 0.05, to, 0.002))
  }
}

/** Plays `step` again and again, each time `step` says how long until the next */
const loop = (start: number, step: (at: number, i: number) => number) => {
  let at = start, i = 0
  return (until: number) => { while (at < until) at += step(at, i++) }
}

// ── The frequencies ───────────────────────────────────────────────────────
// The melodies first, then the places: the dial shows them in two rows, in this order.
export const FREQUENCIES: Frequency[] = [
  {
    id: 'first-light', name: 'First Light', lines: ['FIRST', 'LIGHT'], kind: 'Ambient', group: 'melody', colours: [2, 15, 2], level: 1,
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
    id: 'night-clay', name: 'Night Clay', lines: ['NIGHT', 'CLAY'], kind: 'Lo-fi beat', group: 'melody', colours: [10, 0, 10], level: 1.65,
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
    id: 'seven-blocks', name: 'Seven Blocks', lines: ['SEVEN', 'BLOCKS'], kind: 'Synth pulse', group: 'melody', colours: [6, 13, 6], level: 1.4,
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
    id: 'slow-x', name: 'Slow X', lines: ['SLOW', 'X'], kind: 'Felt piano', group: 'melody', colours: [4, 12, 4], level: 1.2,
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
    id: 'tin-moon', name: 'Tin Moon', lines: ['TIN', 'MOON'], kind: 'Music box', group: 'melody', colours: [4, 3, 3], level: 1,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), left = k.place(-0.25, 0.55), right = k.place(0.22, 0.8), beat = 0.62
      const bars = [[55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57], [55, 59, 62], [47, 50, 54], [48, 52, 55], [55, 59, 62]]
      // a small tune of four bars, [beat, note of the chord]; it comes back, answered by another, then both are forgotten
      const compose = () => Array.from({ length: 4 }, (_, b) => b === 3 ? [[0, pick([0, 1, 2])]] : [[0, pick([1, 2, 3])], ...(Math.random() < 0.55 ? [[1, pick([0, 2, 3, 4])]] : []), ...(Math.random() < 0.7 ? [[2, pick([1, 2, 3])]] : []), ...(Math.random() < 0.35 ? [[2.5, pick([2, 3, 4])]] : [])])
      let tune = compose(), answer = compose()
      const bar = loop(start + 0.1, (at, i) => {
        if (i && i % 32 === 0) { tune = compose(); answer = compose() }
        const ch = bars[i % 8], slow = beat * (i % 8 === 7 ? 1.09 : 1), high = [...ch, ch[0] + 12, ch[1] + 12]
        ;[ch[0], ch[1] + 12, ch[2] + 12].forEach((n, b) => { if (b || i % 2 === 0 || Math.random() < 0.8) k.tine(n + 12, at + b * slow + rnd(0, 0.012), b ? 0.11 : 0.19, left) })
        if (i % 16 > 1) for (const [b, n] of (i % 16 < 8 ? tune : answer)[i % 4]) k.tine(high[n] + 24, at + b * slow + rnd(0, 0.015), rnd(0.15, 0.22), right)
        return slow * 3
      })
      return { tick: bar, stop: t => k.stop(t) }
    },
  },
  {
    id: 'round-stone', name: 'Round Stone', lines: ['ROUND', 'STONE'], kind: 'Handpan', group: 'melody', colours: [12, 10, 12], level: 1.15,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), sides = [k.place(-0.3, 0.5), k.place(0.3, 0.5)], mid = k.place(0, 0.45), step = 0.29
      const ring = [57, 58, 60, 62, 64, 65, 69] // round the low D, as on a D Kurd
      // a hand pattern of sixteen: three, three, two, with some of the rest filled; a new one every eight bars
      const learn = () => { let at = pick([1, 3, 4]); return Array.from({ length: 16 }, (_, i) => { at = Math.max(0, Math.min(6, at + pick([-2, -1, 1, 1, 2, -1]))); return [0, 3, 6].includes(i % 8) || Math.random() < 0.34 ? at : -1 }) }
      let hands = learn()
      const seq = loop(start + 0.1, (at, i) => {
        const s = i % 16, t = at + rnd(0, 0.012)
        if (i && i % 128 === 0) hands = learn()
        if (s === 0 || (s === 10 && i % 32 > 15)) k.steel(50, t, s ? 0.13 : 0.2, mid)
        else if (hands[s] >= 0 && !(i % 128 > 111 && s > 7)) k.steel(ring[hands[s]], t, (s % 8 ? 0.1 : 0.14) * rnd(0.8, 1.1), sides[i % 2])
        else if (Math.random() < 0.4) k.puff('pink', t, 0.05, k.filter('bandpass', 900, 1, k.hit(t, rnd(0.03, 0.07), 0.04, sides[i % 2], 0.002)))
        if (i % 64 === 0) k.pad([38, 45, i % 128 ? 53 : 50], at, step * 60, 0.06, 420, mid)
        return step * (i % 2 ? 0.96 : 1.04)
      })
      return { tick: seq, stop: t => k.stop(t) }
    },
  },
  {
    id: 'red-thread', name: 'Red Thread', lines: ['RED', 'THREAD'], kind: 'Plucked strings', group: 'melody', colours: [9, 2, 9], level: 1,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), body = k.filter('peaking', 210, 0.9, k.place(-0.08, 0.35)), air = k.place(0.25, 0.6), step = 0.31
      body.gain.value = 4
      const shapes = [[48, 55, 59, 64, 67], [45, 52, 55, 60, 64], [41, 48, 57, 60, 64], [43, 50, 59, 62, 64], [40, 52, 55, 59, 67], [45, 52, 57, 60, 64], [38, 50, 57, 60, 65], [43, 50, 57, 59, 62]]
      const ways = [[0, 2, 3, 4, 3, 2, 1, 3], [0, 1, 3, 2, 4, 3, 2, 3], [0, 3, 2, 4, 1, 3, 2, 4]], over = [67, 69, 71, 72, 74, 76]
      let way = ways[0]
      const bar = loop(start + 0.1, (at, i) => {
        const s = shapes[i % 8], rest = i % 8 === 7
        if (i % 4 === 0) way = pick(ways)
        way.forEach((n, j) => { if (!rest || j < 5) k.pluck(s[n], at + j * step + rnd(0, 0.018), (j ? 0.33 : 0.56) * rnd(0.82, 1.1), body) })
        if (i > 3 && !rest && Math.random() < 0.6) { let b = pick([0, 2, 3]), n = pick([0, 1, 2, 3, 4, 5]); while (b < 8) { k.pluck(over[n], at + b * step + rnd(0, 0.02), rnd(0.22, 0.34), air); b += pick([2, 3, 4]); n = Math.max(0, Math.min(5, n + pick([-2, -1, 1, 1]))) } }
        return step * (rest ? 8.7 : 8)
      })
      return { tick: bar, stop: t => k.stop(t) }
    },
  },
  {
    id: 'low-orbit', name: 'Low Orbit', lines: ['LOW', 'ORBIT'], kind: 'Dub techno', group: 'melody', colours: [7, 15, 7], level: 1.6,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), step = 60 / 114 / 4, wide = k.place(0, 0.45)
      // the echo of the chords: three steps later, a little darker each time round
      const echo = c.createDelay(2), again = c.createGain(), dark = k.filter('lowpass', 1500, 0.3, wide)
      echo.delayTime.value = step * 3; again.gain.value = 0.62
      echo.connect(dark); dark.connect(again).connect(echo)
      const send = k.gain(1, echo); send.connect(wide)
      const chords = [[57, 60, 64, 67], [57, 60, 64, 67], [53, 57, 60, 67], [55, 58, 62, 65]], lows = [33, 33, 29, 31]
      k.bed('pink', start, k.filter('bandpass', 1400, 0.5, k.gain(0.03)))
      const seq = loop(start + 0.1, (at, i) => {
        const part = Math.floor(i / 64) % 4, s = i % 16, open = 420 + 1300 * (0.5 - 0.5 * Math.cos((at - start) / 17))
        if (s % 4 === 0) { const o = k.osc('sine', 50, at, at + 0.34, k.hit(at, 0.34, 0.27, out, 0.003)); o.frequency.setValueAtTime(125, at); o.frequency.exponentialRampToValueAtTime(47, at + 0.07) }
        if ([3, 6, 10, 14].includes(s)) k.osc('triangle', hz(lows[part] + (s === 14 ? 12 : 0)), at, at + 0.3, k.hit(at, 0.22, 0.24, out, 0.012))
        if (s % 4 === 2) k.puff('white', at, 0.06, k.filter('highpass', 7000, 0.5, k.hit(at, 0.05, 0.05, out, 0.001)))
        else if (s % 2) k.puff('white', at, 0.03, k.filter('highpass', 8500, 0.5, k.hit(at, rnd(0.008, 0.02), 0.02, out, 0.001)))
        if (i % 32 === 6 || (i % 32 === 25 && i % 128 > 63)) { const f = k.filter('lowpass', open, 2, k.hit(at, 0.085, 0.24, send, 0.006)); for (const n of chords[part]) k.osc('sawtooth', hz(n), at, at + 0.3, f, rnd(-7, 7)) }
        if (i % 64 === 0) k.pad([lows[part] + 24, chords[part][1], chords[part][2]], at, step * 62, 0.05, 520, wide)
        return step
      })
      return { tick: seq, stop: t => { k.stop(t); again.gain.setTargetAtTime(0, t, 0.1) } }
    },
  },
  {
    id: 'rain-on-clay', name: 'Rain on Clay', lines: ['RAIN', 'ON CLAY'], kind: 'Rain', group: 'place', colours: [6, 7, 7], level: 0.9,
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
    id: 'deep-ink', name: 'Deep Ink', lines: ['DEEP', 'INK'], kind: 'Drone', group: 'place', colours: [3, 2, 3], level: 0.6,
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
    id: 'still-field', name: 'Still Field', lines: ['STILL', 'FIELD'], kind: 'Brown noise', group: 'place', colours: [8, 15, 8], level: 0.75,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), g = k.gain(0.8), f = k.filter('lowpass', 620, 0.3, g)
      k.bed('brown', start, f)
      k.drift(f.frequency, start, 160, 47)
      k.drift(g.gain, start, 0.07, 19)
      return { tick: () => undefined, stop: t => k.stop(t) }
    },
  },
  {
    id: 'open-shore', name: 'Open Shore', lines: ['OPEN', 'SHORE'], kind: 'Ocean waves', group: 'place', colours: [6, 4, 7], level: 1.2,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), sides = [k.place(-0.45, 0.12), k.place(0.4, 0.12), k.place(0, 0.12)]
      const deep = k.gain(0.3)
      k.bed('brown', start, k.filter('lowpass', 240, 0.4, deep))
      k.drift(deep.gain, start, 0.08, 29)
      // a wave: it gathers far away, breaks, then runs back over the stones
      const waves = loop(start + 0.2, (at, i) => {
        const big = rnd(0.6, 1), rise = rnd(2.6, 4), side = sides[i % 3], away = rnd(4.5, 6.5), end = at + rise + away
        const g = c.createGain(); g.connect(side)
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.12 * big, at + rise * 0.7); g.gain.linearRampToValueAtTime(0.5 * big, at + rise); g.gain.linearRampToValueAtTime(0.17 * big, at + rise + away * 0.36); g.gain.linearRampToValueAtTime(0, end)
        const f = k.filter('lowpass', 300, 0.2, g)
        f.frequency.setValueAtTime(260, at); f.frequency.linearRampToValueAtTime(700, at + rise * 0.7); f.frequency.linearRampToValueAtTime(1500 + 2600 * big, at + rise + 0.1); f.frequency.linearRampToValueAtTime(420, end)
        k.swell('pink', at, rise + away + 0.2, f)
        k.swell('white', at + rise, away * 0.8, k.filter('bandpass', 4200, 0.5, k.env(at + rise, 0.045 * big, 0.7, 0.3, away * 0.8 - 1, side)))
        return rnd(5, 8.5)
      })
      return { tick: waves, stop: t => k.stop(t) }
    },
  },
  {
    id: 'warm-ember', name: 'Warm Ember', lines: ['WARM', 'EMBER'], kind: 'Fireplace', group: 'place', colours: [10, 9, 9], level: 1.1,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), low = k.gain(0.5), breath = k.gain(0.1), spots = [-0.5, -0.15, 0.2, 0.55].map(p => k.place(p, 0.1))
      k.bed('brown', start, k.filter('lowpass', 210, 0.5, low))
      k.bed('pink', start, k.filter('bandpass', 620, 0.5, breath))
      k.drift(low.gain, start, 0.12, 3.7); k.drift(low.gain, start, 0.1, 11); k.drift(breath.gain, start, 0.04, 5.3)
      const snap = (at: number, loudness: number) => k.puff('white', at, 0.05, k.filter('bandpass', rnd(900, 5200), rnd(0.8, 3), k.hit(at, loudness, rnd(0.006, 0.03), pick(spots), 0.0008)))
      const crackle = loop(start + 0.2, at => {
        snap(at, rnd(0.05, 0.28))
        if (Math.random() < 0.09) for (let j = 0, t = at; j < pick([3, 5, 8]); j++) { t += rnd(0.015, 0.09); snap(t, rnd(0.08, 0.4)) } // a twig gives way
        return 0.03 - Math.log(1 - Math.random()) * 0.16
      })
      const logs = loop(start + 6, at => { const o = k.osc('sine', 90, at, at + 0.3, k.hit(at, rnd(0.12, 0.24), 0.2, pick(spots), 0.003)); o.frequency.setValueAtTime(rnd(120, 180), at); o.frequency.exponentialRampToValueAtTime(55, at + 0.12); snap(at, 0.4); return rnd(7, 19) })
      return { tick: u => { crackle(u); logs(u) }, stop: t => k.stop(t) }
    },
  },
  {
    id: 'tall-grass', name: 'Tall Grass', lines: ['TALL', 'GRASS'], kind: 'Summer night', group: 'place', colours: [8, 0, 8], level: 1.35,
    make(c, out, hall, start) {
      const k = new Kit(c, out, hall), wind = k.gain(0.26), leaves = k.filter('bandpass', 520, 0.4, wind)
      k.bed('pink', start, leaves); k.bed('brown', start, k.filter('lowpass', 300, 0.4, k.gain(0.16)))
      k.drift(wind.gain, start, 0.12, 17); k.drift(leaves.frequency, start, 220, 31)
      // crickets, each at its own place, pitch and pace; now and then one is quiet for a while
      const field = [[-0.7, 3900, 0.62, 0.03], [0.6, 4350, 0.83, 0.024], [-0.2, 4700, 1.12, 0.012], [0.25, 3650, 1.47, 0.014]].map(([pan, f, pace, v], n) => {
        const to = k.place(pan, 0.3)
        return loop(start + 0.4 + n * 1.3, at => {
          if (Math.random() < 0.04) return rnd(4, 11)
          const g = c.createGain(), pulses = n % 2 ? 4 : 3
          g.connect(to); g.gain.setValueAtTime(0, at)
          for (let p = 0; p < pulses; p++) { const t = at + p * 0.042; g.gain.linearRampToValueAtTime(v * (0.6 + p * 0.13), t + 0.012); g.gain.linearRampToValueAtTime(0, t + 0.034) }
          k.osc('sine', f * rnd(0.997, 1.003), at, at + pulses * 0.042 + 0.02, g)
          return pace * rnd(0.97, 1.04)
        })
      })
      const far = k.place(0.5, 1)
      const owl = loop(start + 14, at => { for (const [d, len] of [[0, 0.32], [0.62, 0.75]]) { const o = k.osc('sine', 350, at + d, at + d + len + 0.3, k.env(at + d, 0.028, 0.09, len - 0.2, 0.3, far)); o.frequency.setValueAtTime(335, at + d); o.frequency.linearRampToValueAtTime(362, at + d + 0.12); o.frequency.linearRampToValueAtTime(330, at + d + len) } return rnd(24, 60) })
      return { tick: u => { field.forEach(f => f(u)); owl(u) }, stop: t => k.stop(t) }
    },
  },
]
