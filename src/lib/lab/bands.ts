// K Motion, Sound: what a track does to the seven blocks, worked out once when it is opened. Plain numbers, no browser.
// Seven parts of the sound from the deepest to the highest; how high each block stands and how much light it gives.
export const BANDS = [[30, 85], [85, 190], [190, 420], [420, 950], [950, 2100], [2100, 5200], [5200, 14000]] as const
/** the part each block of the head follows: the bass in front, the voices in the centre, the highest sounds behind */
export const BLOCK_BAND = [5, 6, 2, 3, 4, 0, 1] as const
export const LEVEL_FPS = 40
/** numbers for each moment: seven heights, then seven lights */
export const STRIDE = 14

const N = 2048

/** both halves of a complex FFT in place, N a power of two */
function fft(re: Float32Array, im: Float32Array, cos: Float32Array, sin: Float32Array, rev: Uint16Array) {
  for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b } }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size
    for (let at = 0; at < N; at += size) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const i = at + k, j = i + half
        const x = re[j] * cos[t] + im[j] * sin[t], y = im[j] * cos[t] - re[j] * sin[t]
        re[j] = re[i] - x; im[j] = im[i] - y
        re[i] += x; im[i] += y
      }
    }
  }
}

/** mono samples → heights and lights, LEVEL_FPS moments a second. `pause` lets the page breathe (a phone needs seconds) */
export async function analyse(mono: Float32Array, rate: number, pause?: (done: number) => Promise<void>): Promise<Float32Array> {
  const frames = Math.max(1, Math.ceil((mono.length / rate) * LEVEL_FPS)), hop = rate / LEVEL_FPS
  const cos = new Float32Array(N / 2), sin = new Float32Array(N / 2), win = new Float32Array(N), rev = new Uint16Array(N)
  for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / N); sin[i] = Math.sin((2 * Math.PI * i) / N) }
  for (let i = 0; i < N; i++) { win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? N >> 1 : 0) }
  // which points of the spectrum belong to each part, the ones on a border shared
  const width = rate / N
  const bins = BANDS.map(([a, b]) => {
    const out: [number, number][] = []
    for (let k = 1; k < N / 2; k++) { const w = Math.min(b, (k + 0.5) * width) - Math.max(a, (k - 0.5) * width); if (w > 0) out.push([k, w / width]) }
    return out
  })
  const db = BANDS.map(() => new Float32Array(frames).fill(-120))
  const re = new Float32Array(N), im = new Float32Array(N)
  for (let f = 0; f < frames; f += 2) { // two moments in one go: one in the real half, one in the other
    const a = Math.round(f * hop) - N / 2, b = Math.round((f + 1) * hop) - N / 2
    for (let i = 0; i < N; i++) { re[i] = (mono[a + i] ?? 0) * win[i]; im[i] = (mono[b + i] ?? 0) * win[i] }
    fft(re, im, cos, sin, rev)
    bins.forEach((list, n) => {
      let p = 0, q = 0
      for (const [k, w] of list) {
        const m = N - k
        p += w * ((re[k] + re[m]) ** 2 + (im[k] - im[m]) ** 2)
        q += w * ((im[k] + im[m]) ** 2 + (re[k] - re[m]) ** 2)
      }
      db[n][f] = 10 * Math.log10((p * 4) / (N * N) + 1e-12)
      if (f + 1 < frames) db[n][f + 1] = 10 * Math.log10((q * 4) / (N * N) + 1e-12)
    })
    if (pause && f % 240 === 0) await pause(f / frames)
  }
  // each part against itself: a soft high sound moves its block as much as a loud bass moves its own
  const top = db.map(v => { const s = Float32Array.from(v).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * 0.97))] })
  const loudest = Math.max(...top)
  const out = new Float32Array(frames * STRIDE)
  const dt = 1 / LEVEL_FPS, fall = Math.exp(-dt / 0.15), slow = 1 - Math.exp(-dt / 0.4), up = 1 - Math.exp(-dt / 0.12), down = 1 - Math.exp(-dt / 0.7)
  const heard = loudest > -75 // an empty track moves nothing
  for (let block = 0; heard && block < 7; block++) {
    const n = BLOCK_BAND[block], v = db[n]
    const high = Math.max(top[n], loudest - 45, -72), low = high - 26
    let mean = 0, y = 0, light = 0
    for (let f = 0; f < frames; f++) {
      const x = Math.min(1, Math.max(0, (v[f] - low) / (high - low)))
      const hit = Math.max(0, x - mean) // what just came in, more than what goes on
      mean += (x - mean) * slow
      y = Math.max(Math.min(1, 0.3 * x * x + 1.05 * hit), y * fall)
      light += (y - light) * (y > light ? up : down) // never fast enough to flash
      out[f * STRIDE + block] = y
      out[f * STRIDE + 7 + block] = light
    }
  }
  return out
}

/** the levels at a moment, between one measure and the next */
export function levelsAt(all: Float32Array, t: number, into: Float32Array, height = 1, light = 1): Float32Array {
  const last = all.length / STRIDE - 1, at = Math.min(last, Math.max(0, t * LEVEL_FPS)), i = Math.floor(at), k = at - i, a = i * STRIDE, b = Math.min(last, i + 1) * STRIDE
  for (let n = 0; n < STRIDE; n++) into[n] = (all[a + n] + (all[b + n] - all[a + n]) * k) * (n < 7 ? height : light)
  return into
}
