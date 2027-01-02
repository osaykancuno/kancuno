// Imported K design JSON is untrusted: rebuild a clean design from the defaults,
// copying only known fields with checked types, clamped numbers and #rrggbb colours.
import { clampCam } from './orbit'
import { IMAGE_DEFAULT, isImageSrc, KS_MAX, KS_MIN } from './image'
import { parseSeven } from './seven'
import { STUFFS } from './stuff'
import { withFigure, withoutOldFigure } from './pixel'
import { ANIM_LOOPS, defaultDesign, GRID_SIZES, type AnimLoop, type Fill, type KDesign, type PartStyle, type PatternKind } from './design'

const HEX = /^#[0-9a-fA-F]{6}$/
const PATTERNS: PatternKind[] = ['stripes', 'dots', 'checker', 'scan', 'grid']

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const color = (v: unknown, fb: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fb)
const num = (v: unknown, fb: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb
const bool = (v: unknown, fb: boolean) => (typeof v === 'boolean' ? v : fb)

export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v)

function fill(v: unknown, fb: Fill): Fill {
  if (!isObj(v)) return fb
  const a = color(v.a, 'a' in fb ? fb.a : '#000000')
  if (v.kind === 'solid') return { kind: 'solid', a }
  if (v.kind === 'gradient') return { kind: 'gradient', a, b: color(v.b, '#000000'), angle: num(v.angle, 90, -360, 360) }
  if (v.kind === 'pattern') {
    const pattern = PATTERNS.includes(v.pattern as PatternKind) ? (v.pattern as PatternKind) : 'stripes'
    return { kind: 'pattern', pattern, a, b: color(v.b, '#000000'), scale: num(v.scale, 4, 1, 20) }
  }
  return fb
}

function partStyle(v: unknown, fb: PartStyle): PartStyle {
  if (!isObj(v)) return fb
  return { visible: bool(v.visible, fb.visible), line: bool(v.line, fb.line), fill: fill(v.fill, fb.fill) }
}

export function parseDesign(input: unknown): KDesign {
  if (!isObj(input)) throw new Error('Not a K design file.')
  if (input.v !== 1) throw new Error('Unknown K design version.')
  const d = defaultDesign()
  const name = typeof input.name === 'string' ? input.name.replace(/[\u0000-\u001f]/g, '').slice(0, 60).trim() : ''
  d.name = name || 'Imported K'
  d.form = input.form === 'pixel' ? 'pixel' : 'vector'
  d.view = input.view === 'flat' ? 'flat' : '3d'
  d.bg = partStyle(input.bg, d.bg)
  d.body = partStyle(input.body, d.body)
  if (isObj(input.head)) {
    const cubes = Array.isArray(input.head.cubes) ? input.head.cubes : []
    d.head = {
      ...partStyle(input.head, d.head),
      useFill: bool(input.head.useFill, false),
      cubes: d.head.cubes.map((c, i) => color(cubes[i], c)),
    }
  }
  if (isObj(input.fx)) {
    const f = input.fx
    d.fx = {
      glow: num(f.glow, 0, 0, 1), glitch: num(f.glitch, 0, 0, 1), pixel: num(f.pixel, 0, 0, 1),
      grain: num(f.grain, 0, 0, 1), scan: num(f.scan, 0, 0, 1), depth: num(f.depth, 0, 0, 1),
      seed: Math.round(num(f.seed, 8362, 0, 1e9)),
    }
  }
  if (isObj(input.grid)) {
    const size = (GRID_SIZES as readonly number[]).includes(input.grid.size as number) ? (input.grid.size as number) : 32
    const raw = Array.isArray(input.grid.cells) ? input.grid.cells : null
    const gap = num(input.grid.gap, 0, 0, 0.4), cells = raw && raw.length === size * size ? raw.map(c => (isHex(c) ? c.toLowerCase() : '')) : []
    const around = input.grid.v === 2 ? cells : withoutOldFigure(cells, size)
    // a grid with nothing drawn around the old K1N0 begins again, larger
    d.grid = input.grid.v !== 2 && !around.some(Boolean) ? { ...d.grid, gap } : { size, gap, cells: withFigure(around, size, d.head.cubes, d.body.fill.a, d.bg.visible ? d.bg.fill.a : undefined), v: 2 }
  }
  if (isObj(input.anim)) {
    const loops = Array.isArray(input.anim.loops) ? input.anim.loops.filter((l): l is AnimLoop => ANIM_LOOPS.includes(l as AnimLoop)) : []
    d.anim = { loops: Array.from(new Set(loops)), period: num(input.anim.period, 2.4, 0.6, 8) }
  }
  if (isObj(input.img) && isImageSrc(input.img.src)) {
    const m = input.img
    const D = IMAGE_DEFAULT
    d.img = {
      src: m.src as string,
      w: Math.round(num(m.w, 0, 0, 4096)),
      h: Math.round(num(m.h, 0, 0, 4096)),
      target: m.target === 'all' || m.target === 'body' ? m.target : 'head',
      mode: m.mode === 'tile' ? 'tile' : 'print',
      fit: m.fit === 'contain' ? 'contain' : 'cover',
      zoom: num(m.zoom, D.zoom, 0.2, 6),
      x: num(m.x, 0, -2, 2),
      y: num(m.y, 0, -2, 2),
      rot: num(m.rot, 0, -360, 360),
      bright: num(m.bright, 0, -1, 1),
      contrast: num(m.contrast, 0, -1, 1),
      sat: num(m.sat, 1, 0, 2),
      palette: m.palette === 'brand' || m.palette === 'duo' ? m.palette : 'off',
      back: bool(m.back, false),
      kx: num(m.kx, D.kx, 0, 1),
      ky: num(m.ky, D.ky, 0, 1),
      ks: num(m.ks, D.ks, KS_MIN, KS_MAX),
      shade: num(m.shade, D.shade, 0, 1),
      sun: num(m.sun, 0, -180, 180),
    }
    if (typeof m.clip === 'string' && /^[a-z0-9]{6,24}$/.test(m.clip)) { d.img.clip = m.clip; d.img.from = num(m.from, 0, 0, 36_000) }
    if (!(d.img.w > 0 && d.img.h > 0)) d.img.back = false // a room needs its size
  }
  d.seven = parseSeven(input.seven)
  d.stuff = STUFFS.find(x => x.value === input.stuff)?.value ?? null
  if (isObj(input.cam)) {
    const c = input.cam
    d.cam = clampCam({ yaw: num(c.yaw, d.cam.yaw, -360, 360), pitch: num(c.pitch, d.cam.pitch, 0, 90), zoom: num(c.zoom, d.cam.zoom, 0.1, 5) })
  }
  // the NFT's effects in the Lab: whole numbers in the ranges of the on-chain lists
  if (isObj(input.art)) {
    const a = input.art
    const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0)
    const fx = Array.isArray(a.fx) ? a.fx : []
    d.art = { bg: n(a.bg, 12), fx: Array.from({ length: 8 }, (_, i) => n(fx[i], 8)), motion: n(a.motion, 3), finish: n(a.finish, 15) }
  }
  // K1N0 mode only with a look the contract accepts; anything else imports as a free remix
  d.look = null
  if (isObj(input.look) && Array.isArray(input.look.fx) && input.look.fx.length === 4) {
    const l = input.look
    const int = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b ? v : null)
    const fx = (l.fx as unknown[]).map((v, i) => int(v, 0, i ? 8 : 12))
    const look = { speed: int(l.speed, 0, 3), yaw: int(l.yaw, -180, 178), pitch: int(l.pitch, 20, 89), zoom: int(l.zoom, 60, 190), motion: l.motion === undefined ? 0 : int(l.motion, 0, 3), finish: l.finish === undefined ? 0 : int(l.finish, 0, 15) }
    if (fx.every(v => v !== null) && Object.values(look).every(v => v !== null) && (look.yaw as number) % 2 === 0) {
      d.art = undefined // K1N0 mode: the look holds the effects
      d.look = { fx: fx as [number, number, number, number], speed: look.speed!, yaw: look.yaw!, pitch: look.pitch!, zoom: look.zoom!, motion: look.motion!, finish: look.finish! }
    }
  }
  return d
}

/** the largest design file: one picture and seven small ones */
export const DESIGN_MAX = 4_200_000
export function parseDesignText(text: string): KDesign {
  if (text.length > DESIGN_MAX) throw new Error('File too large for a K design.')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON.')
  }
  return parseDesign(data)
}
