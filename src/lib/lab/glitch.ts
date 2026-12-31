// K Motion, Glitch: the picture of K1N0 breaks up for a moment, then it is whole again. The effect goes on the
// finished picture (k3d.ts, its last pass), so the clay, the light and the colours under it never change, and the
// preview, the GIF, the video and the PNG are the same drawing.
// Time-driven like the rest: the same moment of the loop always gives the same picture, and a loop starts and
// ends on a whole K1N0.
import { BRAND } from './base'
import { hash } from './render'
import type { KDesign } from './design'

export const GLITCHES = [
  { kind: 'split', label: 'Split', does: 'its colours come apart' },
  { kind: 'slice', label: 'Slice', does: 'cut in strips that slip sideways' },
  { kind: 'blocks', label: 'Blocks', does: 'squares of it land in the wrong place' },
  { kind: 'tape', label: 'Tape', does: 'an old video tape, with its lines and noise' },
  { kind: 'roll', label: 'Roll', does: 'a screen that loses the signal' },
  { kind: 'melt', label: 'Melt', does: 'its colours run down the picture' },
  { kind: 'pixels', label: 'Pixels', does: 'it falls to big pixels and comes back' },
  { kind: 'static', label: 'Static', does: 'lost in noise made of its own colours' },
] as const
export type GlitchKind = (typeof GLITCHES)[number]['kind']
export interface Glitch { kind: GlitchKind; amount: number; seed: number }

export const AMOUNTS = [{ label: 'Light', value: 0.45 }, { label: 'Medium', value: 0.72 }, { label: 'Strong', value: 1 }] as const
export const GLITCH_DEFAULT: Glitch = { kind: 'split', amount: 0.72, seed: 7 }
/** A glitch kept in this browser is untrusted, as an imported design is */
export function parseGlitch(v: unknown): Glitch {
  const o = (typeof v === 'object' && v ? v : {}) as Partial<Glitch>
  return {
    kind: GLITCHES.some(g => g.kind === o.kind) ? o.kind! : GLITCH_DEFAULT.kind,
    amount: AMOUNTS.some(a => a.value === o.amount) ? o.amount! : GLITCH_DEFAULT.amount,
    seed: Number.isInteger(o.seed) && o.seed! >= 0 && o.seed! < 1000 ? o.seed! : GLITCH_DEFAULT.seed,
  }
}

// ── When ──
// A burst about every 1.6 seconds, 0.6 s long (Roll and Melt, a second), in seven steps: the strength of each
const STEPS = [0.5, 1, 0.7, 0.2, 1, 0.75, 0.35]
const PEAK = 4 // the step where a kind is at its strongest (Roll: while K1N0 is still all there)
const bursts = (period: number) => Math.max(1, Math.round(period / 1.6))
const burst = (g: Glitch, period: number, i: number) => { // from, to, in parts of the loop
  const n = bursts(period)
  const half = Math.min((g.kind === 'roll' || g.kind === 'melt' ? 0.5 : 0.3) / period, 0.32 / n) // it never reaches the ends of the loop
  const mid = (i + 0.5 + (hash(g.seed + i * 7.7) - 0.5) * 0.3) / n
  return [mid - half, mid + half]
}
/** The moment of the loop (0-1) when the glitch is at its strongest: the still, and where the bar starts */
export function peakOf(g: Glitch, period: number): number {
  const [a, b] = burst(g, period, 0)
  return a + (((g.kind === 'roll' ? 1 : PEAK) + 0.5) / STEPS.length) * (b - a)
}

interface Moment { on: boolean; amt: number; env: number; run: number; step: number; tick: number; ph: number }
function momentOf(g: Glitch, ph: number, period: number): Moment {
  const ticks = Math.max(4, Math.round(period * 12)), tick = Math.floor(ph * ticks)
  for (let i = 0; i < bursts(period); i++) {
    const [a, b] = burst(g, period, i)
    if (ph <= a || ph >= b) continue
    const run = (ph - a) / (b - a), s = Math.min(STEPS.length - 1, Math.floor(run * STEPS.length))
    return { on: true, amt: STEPS[s] * g.amount, env: Math.pow(Math.sin(Math.PI * run), 0.7) * g.amount, run, step: g.seed * 3 + i * 41 + s * 5, tick, ph: tick / ticks }
  }
  return { on: false, amt: 0, env: 0, run: 0, step: g.seed, tick, ph: tick / ticks }
}

// ── What ──
const FRAG = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 uRes; uniform vec3 uC[4];
uniform float uKind, uAmt, uEnv, uRun, uStep, uTick, uPh, uSeed;
varying vec2 vUv;
// without sin(): every GPU gives the same numbers
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 at(vec2 p) { p = abs(p); return texture2D(tDiffuse, 1.0 - abs(1.0 - p)); } // past an edge the picture goes on mirrored
vec4 apart(vec2 p, vec2 d) { vec4 r = at(p + d), g = at(p), b = at(p - d); return vec4(r.r, g.g, b.b, max(g.a, max(r.a, b.a))); }
vec3 own(float r) { return r < 0.3 ? uC[0] : r < 0.6 ? uC[1] : r < 0.85 ? uC[2] : uC[3]; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 p = vUv; vec4 c;
  if (uKind < 0.5) { // split
    float side = h(vec2(uStep, 3.0)) > 0.5 ? 1.0 : -1.0, r = h(vec2(floor(p.y * 7.0), uStep));
    float jolt = step(0.72, r) * (r - 0.86) * 0.35 * uAmt;
    c = apart(p + vec2(jolt, 0.0), vec2(side * (0.016 + 0.03 * r), 0.006) * uAmt);
  } else if (uKind < 1.5) { // slice
    float n = 6.0 + floor(h(vec2(uStep, 1.0)) * 6.0), b = floor(p.y * n + h(vec2(uStep, 2.0))), f = floor(p.y * n * 5.0);
    float dx = step(h(vec2(b, uStep)), 0.25 + 0.5 * uAmt) * (h(vec2(b, uStep + 7.0)) - 0.5) * 0.5
      + step(h(vec2(f, uStep + 3.0)), 0.16 * uAmt) * (h(vec2(f, uStep + 11.0)) - 0.5) * 0.7;
    c = apart(p + vec2(dx * uAmt, 0.0), vec2(0.007 * uAmt, 0.0));
  } else if (uKind < 2.5) { // blocks: large squares, and small ones in some of them
    vec2 g = floor(p * 9.0); float n = 9.0;
    if (h(g + uStep) > 0.6) { n = 27.0; g = floor(p * n); }
    float r = h(g + uStep * 1.7);
    vec2 to = floor((vec2(h(g + uStep + 5.0), h(g + uStep + 9.0)) - 0.5) * 0.62 * n) / n;
    c = at(r < 0.62 * uAmt ? p + to : p);
    if (n > 10.0 && r > 1.0 - 0.1 * uAmt) c = vec4(own(h(g + 2.0)), 1.0);
  } else if (uKind < 3.5) { // tape: always a little loose, with a band of noise that crosses it
    float ln = floor(p.y * 230.0), y = 1.14 - 1.28 * uRun, band = uRun > 0.0 ? 1.0 - smoothstep(0.0, 0.13, abs(p.y - y)) : 0.0;
    p.x += sin(p.y * 19.0 + uPh * 12.5664) * 0.0016 + (h(vec2(ln, uTick)) - 0.5) * (0.003 + 0.012 * uAmt);
    p.x += band * (0.05 + (h(vec2(ln, uTick + 5.0)) - 0.5) * 0.3) * (0.4 + 0.6 * uEnv);
    vec4 s = at(p), m = (at(p - vec2(0.004, 0.0)) + at(p - vec2(0.011, 0.0)) + at(p - vec2(0.018, 0.0)) + at(p - vec2(0.025, 0.0))) * 0.25;
    c = vec4(m.rgb + luma(s.rgb) - luma(m.rgb), max(s.a, m.a)); // the light is sharp, the colour drags behind
    float dash = step(0.9, h(vec2(floor(p.x * 26.0 + h(vec2(ln, 1.0)) * 26.0), ln + uTick * 7.0)));
    c = mix(c, vec4(1.0), dash * band * 0.85);
    c.rgb = clamp(c.rgb * (1.0 - (0.05 + 0.07 * uAmt) * step(0.5, fract(p.y * 230.0))), 0.0, c.a);
  } else if (uKind < 4.5) { // roll: the picture leaves and comes in again, a dark bar between the two; in six jumps: sliding,
    // a quarter of it flashed more than three times a second, the limit for eyes that suffer from flashes (WCAG 2.3.1)
    float q = (floor(uRun * 6.0) + 0.5) / 6.0, e = q * q * (3.0 - 2.0 * q), y = mod(p.y + e * 1.14, 1.14), ln = floor(p.y * 160.0);
    p.x += uEnv * (0.1 * sin(p.y * 7.0 + uRun * 9.0) * p.y + (h(vec2(ln, uTick)) - 0.5) * 0.02);
    c = y > 1.0 ? vec4(mix(uC[3], own(h(vec2(ln, uTick + 2.0))), step(0.93, h(vec2(floor(p.x * 34.0), ln + uTick)))), 1.0) : apart(vec2(p.x, y), vec2(0.011 * uEnv, 0.0));
    c.rgb *= 1.0 - 0.14 * uEnv * step(0.5, fract(p.y * 160.0));
  } else if (uKind < 5.5) { // melt: from a point of a column the colour holds and runs down, the background never does
    float k = floor(p.x * 90.0), x = (k + 0.5) / 90.0; c = at(p);
    for (int i = 0; i < 3; i++) {
      float q = float(i) * 13.0 + uSeed, y0 = 0.22 + 0.58 * h(vec2(k, q)), len = uEnv * (0.06 + 0.5 * h(vec2(k, q + 4.0)) * h(vec2(floor(k / 4.0), q + 8.0)));
      if (p.y < y0 && p.y > y0 - len) { vec4 a = at(vec2(x, y0)); if (distance(a, at(vec2(x, 0.985))) > 0.16) c = a; }
    }
  } else if (uKind < 6.5) { // pixels: each quarter of a quarter falls to its own size
    float r = h(floor(p * 4.0) + uStep), n = r < 0.3 * uAmt ? 16.0 : r < 0.75 * uAmt + 0.1 ? 32.0 : r < uAmt + 0.2 ? 64.0 : 0.0;
    c = at(n > 0.0 ? (floor(p * n) + 0.5) / n : p); // one point of it for each pixel: its own colours, never a mix
  } else { // static
    vec2 g = floor(p * 150.0); float row = h(vec2(floor(p.y * 21.0), uStep)), k = uEnv * (0.18 + 0.72 * row * row);
    p.x += (row - 0.5) * 0.09 * uEnv * step(0.55, row); c = at(p);
    if (h(vec2(floor(g.x / (1.0 + floor(row * 3.0))), g.y) + uTick * 13.0) < k) c = vec4(own(h(g + uTick * 3.0)), 1.0);
  }
  gl_FragColor = c;
}`

export const GLITCH_SHADER = {
  uniforms: {
    tDiffuse: { value: null as unknown }, uC: { value: new Array<number>(12).fill(0) }, // four colours, one after the other
    uKind: { value: 0 }, uAmt: { value: 0 }, uEnv: { value: 0 }, uRun: { value: 0 }, uStep: { value: 0 }, uTick: { value: 0 }, uPh: { value: 0 }, uSeed: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: FRAG,
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
/** Sets the shader for this moment (ph: 0-1 in the loop); false: K1N0 is whole now, nothing to draw over it */
export function setGlitch(u: Record<string, { value: unknown }>, g: Glitch, d: KDesign, ph: number, period: number): boolean {
  const m = momentOf(g, ph, period)
  if (!m.on && g.kind !== 'tape') return false // a tape is never quite still
  const cube = (i: number) => (d.head.useFill ? d.head.fill.a : d.head.cubes[i])
  u.uC.value = [cube(3), cube(5), cube(6), BRAND.ink].flatMap(rgb)
  u.uKind.value = GLITCHES.findIndex(x => x.kind === g.kind)
  u.uAmt.value = m.amt; u.uEnv.value = m.env; u.uRun.value = m.run; u.uStep.value = m.step; u.uTick.value = m.tick; u.uPh.value = m.ph; u.uSeed.value = g.seed
  return true
}
