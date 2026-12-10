// K Canvas brushes: stamp-based, like the drawing apps of tablets. A stroke lays dabs into a
// stroke buffer (flow builds up inside it), then the buffer joins the layer at the brush opacity,
// so a marker never darkens where it crosses itself, while an airbrush builds up by flow.

export type BrushShape = 'round' | 'grain' | 'flat' | 'square' | 'spray'

export interface Brush {
  id: string
  name: string
  shape: BrushShape
  size: number // diameter, document px
  opacity: number // 0..1, the whole stroke
  flow: number // 0..1, each dab
  hardness: number // 0..1 (round): soft edge to crisp
  spacing: number // fraction of the size between dabs
  minSize: number // 0..1: size at no pressure (pen)
  minFlow: number // 0..1: flow at no pressure (pen)
  jitter: number // 0..1 scatter around the path (spray)
  angle: number // degrees, flat nib
  roundness: number // 0.1..1, flat nib
}

export const BRUSHES: Brush[] = [
  { id: 'ink', name: 'Ink', shape: 'round', size: 14, opacity: 1, flow: 1, hardness: 0.92, spacing: 0.06, minSize: 0.12, minFlow: 1, jitter: 0, angle: 0, roundness: 1 },
  { id: 'pencil', name: 'Pencil', shape: 'grain', size: 7, opacity: 0.9, flow: 0.55, hardness: 0.7, spacing: 0.12, minSize: 0.55, minFlow: 0.15, jitter: 0, angle: 0, roundness: 1 },
  { id: 'marker', name: 'Marker', shape: 'round', size: 34, opacity: 0.55, flow: 1, hardness: 0.75, spacing: 0.08, minSize: 0.7, minFlow: 1, jitter: 0, angle: 0, roundness: 1 },
  { id: 'brush', name: 'Paint brush', shape: 'round', size: 40, opacity: 1, flow: 0.35, hardness: 0.45, spacing: 0.06, minSize: 0.35, minFlow: 0.25, jitter: 0, angle: 0, roundness: 1 },
  { id: 'airbrush', name: 'Airbrush', shape: 'round', size: 160, opacity: 1, flow: 0.06, hardness: 0, spacing: 0.08, minSize: 1, minFlow: 0.1, jitter: 0, angle: 0, roundness: 1 },
  { id: 'nib', name: 'Calligraphy', shape: 'flat', size: 30, opacity: 1, flow: 1, hardness: 0.95, spacing: 0.04, minSize: 0.3, minFlow: 1, jitter: 0, angle: 40, roundness: 0.22 },
  { id: 'spray', name: 'Spray', shape: 'spray', size: 90, opacity: 1, flow: 0.5, hardness: 1, spacing: 0.25, minSize: 0.6, minFlow: 0.3, jitter: 1, angle: 0, roundness: 1 },
  { id: 'pixel', name: 'Pixel', shape: 'square', size: 8, opacity: 1, flow: 1, hardness: 1, spacing: 0.5, minSize: 1, minFlow: 1, jitter: 0, angle: 0, roundness: 1 },
]

export const brushById = (id: string) => BRUSHES.find(b => b.id === id) ?? BRUSHES[0]

const STAMP = 128

// A dab of the brush tip in one colour, drawn once and reused (by colour, shape and hardness)
const cache = new Map<string, HTMLCanvasElement>()
export function stampOf(b: Brush, colour: string): HTMLCanvasElement {
  const key = `${b.shape}|${b.shape === 'round' || b.shape === 'grain' ? Math.round(b.hardness * 20) : 0}|${colour}`
  const hit = cache.get(key)
  if (hit) return hit
  if (cache.size > 48) cache.clear()
  const c = document.createElement('canvas')
  c.width = c.height = STAMP
  const g = c.getContext('2d')!
  const r = STAMP / 2
  if (b.shape === 'square') {
    g.fillStyle = colour
    g.fillRect(0, 0, STAMP, STAMP)
  } else if (b.shape === 'spray') {
    // a cluster of fine droplets
    g.fillStyle = colour
    let s = 7
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 260; i++) {
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * (r - 2)
      g.globalAlpha = 0.35 + rnd() * 0.65
      g.beginPath()
      g.arc(r + Math.cos(a) * d, r + Math.sin(a) * d, 0.6 + rnd() * 1.4, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    const hard = b.shape === 'flat' ? 0.95 : b.hardness
    const grad = g.createRadialGradient(r, r, 0, r, r, r)
    grad.addColorStop(0, colour)
    grad.addColorStop(Math.min(0.98, Math.max(0.02, hard)), colour)
    grad.addColorStop(1, transparent(colour))
    g.fillStyle = grad
    g.beginPath()
    g.arc(r, r, r, 0, Math.PI * 2)
    g.fill()
    if (b.shape === 'grain') {
      // paper tooth: knock random specks out of the dab
      const im = g.getImageData(0, 0, STAMP, STAMP)
      let s = 11
      for (let i = 3; i < im.data.length; i += 4) {
        s = (s * 16807) % 2147483647
        const n = s / 2147483647
        im.data[i] = im.data[i] * (n < 0.42 ? 0.15 : 0.55 + n * 0.45)
      }
      g.putImageData(im, 0, 0)
    }
  }
  cache.set(key, c)
  return c
}

function transparent(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0)`
}

export interface Dab { x: number; y: number; size: number; alpha: number; rot: number }

/** Lay one dab into the stroke buffer */
export function drawDab(g: CanvasRenderingContext2D, b: Brush, stamp: HTMLCanvasElement, d: Dab) {
  g.globalAlpha = Math.max(0, Math.min(1, d.alpha))
  if (b.shape === 'square') {
    const s = Math.max(1, Math.round(d.size))
    g.drawImage(stamp, Math.round(d.x - s / 2), Math.round(d.y - s / 2), s, s)
    return
  }
  const s = Math.max(0.5, d.size)
  if (b.shape === 'flat' || d.rot) {
    g.save()
    g.translate(d.x, d.y)
    g.rotate(b.shape === 'flat' ? (b.angle * Math.PI) / 180 : d.rot)
    const h = b.shape === 'flat' ? s * b.roundness : s
    g.drawImage(stamp, -s / 2, -h / 2, s, h)
    g.restore()
    return
  }
  g.drawImage(stamp, d.x - s / 2, d.y - s / 2, s, s)
}
