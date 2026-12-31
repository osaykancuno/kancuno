// Pure K design → SVG string renderer, shared by every K.LAB tool and every export.
// Animation is a function of time (t, seconds): frame N of a loop is renderSvg(d, { t: N / fps }),
// so previews, GIF and video always match. No scripts, no CSS animation, no external refs.
import { BAR, CANVAS, CENTER, FIGURE_BOX, HEAD, HEAD_BOX, HEAD_H, HEAD_R, HEAD_W } from './base'
import { artOf, periodOf, type Fill, type KDesign, type PartId } from './design'
import { isHex } from './validate'

export interface RenderOpts {
  t?: number // seconds into the loop (0 = still)
  uid?: string // id prefix, unique per SVG on the same page
  size?: number // width/height in px (omit = 100%)
  selected?: PartId | null // draws a selection outline (editor only)
  interactive?: boolean // adds data-part attributes for click-to-select
}

type Box = { x: number; y: number; w: number; h: number }
const CANVAS_BOX: Box = { x: 0, y: 0, w: CANVAS, h: CANVAS }

const n = (v: number) => (Math.round(v * 100) / 100).toString()
const col = (c: string) => (isHex(c) ? c : '#000000')
const esc = (s: string) => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]!)
const TAU = Math.PI * 2

// Deterministic hash → 0..1 (glitch slices and rain must repeat exactly every loop)
export const hash = (k: number) => {
  const x = Math.sin(k * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

// Colour helpers for the NFT effects (art): finishes may only move the design's own colours toward
// one another, toward ink or toward white light, never bring in a colour of their own
const INK = '#0f0d0a'
const rgbOf = (c: string) => {
  const v = parseInt(col(c).slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const mixHex = (a: string, b: string, k: number) => {
  const p = rgbOf(a)
  const q = rgbOf(b)
  return '#' + p.map((c, i) => Math.round(c + (q[i] - c) * k).toString(16).padStart(2, '0')).join('')
}
const mixFill = (f: Fill, to: string, k: number): Fill =>
  f.kind === 'solid' ? { ...f, a: mixHex(f.a, to, k) } : { ...f, a: mixHex(f.a, to, k), b: mixHex(f.b, to, k) }
const isDark = (c: string) => {
  const [r, g, b] = rgbOf(c)
  return r * 0.2126 + g * 0.7152 + b * 0.0722 < 110 // as the on-chain image picks its pattern ink
}
const isInk = (c: string) => { const [r, g, b] = rgbOf(c); return r * 0.2126 + g * 0.7152 + b * 0.0722 < 51 }
// The glow of the NFT (filter kg): two copies of the blur under the shape
const GLOW = '<feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>'
// A texture tile for the art finishes, as the on-chain _tile: a w x h flood at (x, y), repeated every p
const tile = (c: string, x: number, y: number, w: number, h: number, p: number, r: string) =>
  `<feFlood flood-color="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/><feComposite in2="z" width="${p}" height="${p}"/><feTile result="${r}"/>`

function paint(fill: Fill, id: string, box: Box, defs: string[]): string {
  if (fill.kind === 'solid') return col(fill.a)
  if (fill.kind === 'gradient') {
    const a = (fill.angle * Math.PI) / 180
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    const half = (Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) / 2
    const dx = Math.cos(a) * half
    const dy = Math.sin(a) * half
    defs.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(cx - dx)}" y1="${n(cy - dy)}" x2="${n(cx + dx)}" y2="${n(cy + dy)}">` +
        `<stop offset="0" stop-color="${col(fill.a)}"/><stop offset="1" stop-color="${col(fill.b)}"/></linearGradient>`,
    )
    return `url(#${id})`
  }
  const s = fill.scale
  const a = col(fill.a)
  const b = col(fill.b)
  let body = ''
  let w = s
  let tf = ''
  switch (fill.pattern) {
    case 'stripes':
      body = `<rect width="${n(s)}" height="${n(s)}" fill="${a}"/><rect width="${n(s / 2)}" height="${n(s)}" fill="${b}"/>`
      tf = ' patternTransform="rotate(45)"'
      break
    case 'dots':
      body = `<rect width="${n(s)}" height="${n(s)}" fill="${a}"/><circle cx="${n(s / 2)}" cy="${n(s / 2)}" r="${n(s * 0.22)}" fill="${b}"/>`
      break
    case 'checker':
      w = s * 2
      body = `<rect width="${n(w)}" height="${n(w)}" fill="${a}"/><rect width="${n(s)}" height="${n(s)}" fill="${b}"/><rect x="${n(s)}" y="${n(s)}" width="${n(s)}" height="${n(s)}" fill="${b}"/>`
      break
    case 'scan':
      body = `<rect width="${n(s)}" height="${n(s)}" fill="${a}"/><rect width="${n(s)}" height="${n(s * 0.35)}" fill="${b}"/>`
      break
    case 'grid':
      body = `<rect width="${n(s)}" height="${n(s)}" fill="${a}"/><path d="M0 0H${n(s)}M0 0V${n(s)}" stroke="${b}" stroke-width="${n(Math.max(0.2, s * 0.08))}"/>`
      break
  }
  defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" x="${n(box.x)}" y="${n(box.y)}" width="${n(w)}" height="${n(w)}"${tf}>${body}</pattern>`)
  return `url(#${id})`
}

const LINE_W = 1.4

function capsule(angle: number, attrs: string, inset = 0): string {
  const L = BAR.length - inset * 2
  const T = BAR.thickness - inset * 2
  return `<rect x="${n(BAR.cx - L / 2)}" y="${n(BAR.cy - T / 2)}" width="${n(L)}" height="${n(T)}" rx="${n(T / 2)}" transform="rotate(${angle} ${BAR.cx} ${BAR.cy})" ${attrs}/>`
}

export function renderSvg(d: KDesign, o: RenderOpts = {}): string {
  const uid = (o.uid ?? 'k').replace(/[^a-zA-Z0-9_-]/g, '')
  const t = o.t ?? 0
  const defs: string[] = []
  const has = (l: KDesign['anim']['loops'][number]) => d.anim.loops.includes(l)
  const P = periodOf(d)
  const ph = P > 0 ? ((t % P) + P) % P / P : 0
  const dp = (p: string) => (o.interactive ? ` data-part="${p}"` : '')
  const out: string[] = []

  // The NFT's effects (art), as the on-chain image draws them. Every value 0 adds nothing at all,
  // so designs without them render byte for byte as before.
  const art = artOf(d)
  const fin = art.finish
  const kc = (i: number) => col(d.head.useFill ? d.head.fill.a : d.head.cubes[i])
  const [k1, k2, k3] = [kc(3), kc(5), kc(6)] // centre, front left, front right: the on-chain k1-k3
  const pu = 0.5 - 0.5 * Math.cos(TAU * ph) // eased 0 → 1 → 0 over the loop, as the 3D piece
  const made = new Set<string>()
  const filt = (key: string, body: string, region = 'x="-50%" y="-50%" width="200%" height="200%"') => {
    if (!made.has(key)) defs.push(`<filter id="${uid}-${key}" ${region} color-interpolation-filters="sRGB">${body}</filter>`)
    made.add(key)
    return ` filter="url(#${uid}-${key})"`
  }
  const PICTURE = 'x="0" y="0" width="100" height="100" filterUnits="userSpaceOnUse"'
  // Dyed, Tinted and Stained glass recolour a part (i: head square 0-6, 7 the X) with its own colours
  const recol = (f: Fill, i: number): Fill => {
    if (fin === 5 && i === 7) return { kind: 'solid', a: k1 }
    if (fin === 6 && i === 7) return mixFill(f, k2, 0.6)
    if (fin === 6 && ![3, 5, 6].includes(i)) return mixFill(f, k3, 0.6)
    if (fin === 13) return mixFill(f, '#ffffff', 0.2) // lit from behind
    return f
  }

  // ── Background ────────────────────────────────────────────────
  if (d.bg.visible) out.push(`<rect width="${CANVAS}" height="${CANVAS}" fill="${paint(d.bg.fill, `${uid}-bg`, CANVAS_BOX, defs)}"${dp('bg')}/>`)
  else if (o.interactive) out.push(`<rect width="${CANVAS}" height="${CANVAS}" fill="transparent"${dp('bg')}/>`)

  // ── Background effect of the NFT (art.bg), over the fill ──────
  if (d.bg.visible && art.bg > 0) {
    const B = art.bg
    const ink = isDark(d.bg.fill.a) ? '#ffffff' : '#000000' // patterns contrast with the background
    const pe = ' pointer-events="none"'
    const full = (fill: string, extra = '') => `<rect width="${CANVAS}" height="${CANVAS}" fill="${fill}"${extra}${pe}/>`
    const pat = (w: number, body: string, op: number, tf = '', h = w) => {
      defs.push(`<pattern id="${uid}-ap" patternUnits="userSpaceOnUse" width="${w}" height="${h}"${tf}>${body}</pattern>`)
      return full(`url(#${uid}-ap)`, ` opacity="${op}"`)
    }
    const grad = (tag: string, attrs: string, stops: string) => {
      defs.push(`<${tag} id="${uid}-ab" ${attrs}>${stops}</${tag}>`)
      return `url(#${uid}-ab)`
    }
    if (B === 1) out.push(full(grad('radialGradient', 'cx="50%" cy="46%" r="62%"', '<stop offset="0" stop-color="#ffffff" stop-opacity="0.42"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>')))
    else if (B === 2) out.push(full('#ffffff', ` opacity="${n(0.2 * pu)}"`))
    else if (B === 3) out.push(pat(2, `<rect width="2" height="0.55" fill="${ink}"/>`, 0.2, '', 1.6))
    else if (B === 4) {
      defs.push(`<filter id="${uid}-ar" ${PICTURE}><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter>`)
      out.push(`<rect width="${CANVAS}" height="${CANVAS}" filter="url(#${uid}-ar)" opacity="0.32" style="mix-blend-mode:overlay"${pe}/>`)
    } else if (B === 5) {
      // pixel rain in the colours of the head (and the pattern ink), falling once per loop
      const tones = [k1, k2, k3]
      const drops: string[] = []
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(hash(i * 9.7 + 5) * 24) * 4 + 2
        const f = ph + hash(i * 4.3 + 8)
        const y = -6 + 110 * (f - Math.floor(f))
        drops.push(`<rect x="${x}" y="${n(y)}" width="2.4" height="2.4" fill="${i % 4 === 3 ? ink : tones[i % 3]}" opacity="0.55"/>`)
      }
      out.push(`<g${pe}>${drops.join('')}</g>`)
    } else if (B === 6) out.push(pat(6, `<path d="M0 0H6M0 0V6" stroke="${ink}" stroke-width="0.35"/>`, 0.22))
    else if (B === 7) out.push(pat(6, `<rect width="2.2" height="6" fill="${ink}"/>`, 0.14, ' patternTransform="rotate(45)"'))
    else if (B === 8) out.push(pat(6, `<circle cx="3" cy="3" r="0.9" fill="${ink}"/>`, 0.14))
    else if (B === 9) {
      // gradient: the background turns toward the centre block's colour, bottom left to top right
      out.push(full(grad('linearGradient', 'x1="0" y1="1" x2="1" y2="0"', `<stop offset="0.2" stop-color="${k1}" stop-opacity="0"/><stop offset="1" stop-color="${k1}" stop-opacity="0.55"/>`)))
    } else if (B === 10) out.push(pat(12, `<path d="M0 0H6V6H0ZM6 6H12V12H6Z" fill="${ink}"/>`, 0.12))
    else if (B === 11) {
      // spotlight: the room is dark around the light on K1N0
      out.push(full(grad('radialGradient', 'cx="50" cy="44" r="66" gradientUnits="userSpaceOnUse"', '<stop offset="0.21" stop-opacity="0"/><stop offset="1" stop-opacity="0.62"/>')))
    } else if (B === 12) {
      // scan beam: a band of light that sweeps down the room once per loop
      const p = grad('linearGradient', 'x1="0" y1="0" x2="0" y2="1"', '<stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.4"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>')
      out.push(`<rect y="${n(-12 + 112 * ph)}" width="${CANVAS}" height="12" fill="${p}"${pe}/>`)
    }
  }

  // ── Pixel rain, behind the figure ─────────────────────────────
  if (has('rain')) {
    const tones = [d.head.cubes[3], d.head.cubes[5], d.form === 'pixel' ? '#fbc500' : d.head.cubes[0]].map(col)
    const drops: string[] = []
    for (let i = 0; i < 22; i++) {
      const x = Math.floor(hash(i + d.fx.seed) * 25) * 4
      const sz = 2 + Math.floor(hash(i * 7.3 + 1) * 3)
      const speed = 1 + Math.floor(hash(i * 3.1 + 2) * 2)
      const y = ((hash(i * 1.7 + 3) * 120 + ph * 120 * speed) % 120) - 10
      drops.push(`<rect x="${n(x)}" y="${n(y)}" width="${sz}" height="${sz}" fill="${tones[i % 3]}" opacity="${n(0.35 + hash(i * 5.1) * 0.5)}"/>`)
    }
    out.push(`<g>${drops.join('')}</g>`)
  }

  // ── Figure ────────────────────────────────────────────────────
  const fig: string[] = []
  if (d.form === 'pixel') {
    const size = d.grid.size
    const c = CANVAS / size
    const g = d.grid.gap * c
    const s = c - g + (g === 0 ? 0.04 : 0) // tiny overlap avoids hairline seams when gap is 0
    const cells: string[] = []
    d.grid.cells.forEach((v, i) => {
      if (!v || !isHex(v)) return
      const x = (i % size) * c + g / 2
      const y = Math.floor(i / size) * c + g / 2
      cells.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(s)}" height="${n(s)}" fill="${v}"/>`)
    })
    fig.push(`<g shape-rendering="crispEdges"${dp('pixels')}>${cells.join('')}</g>`)
  } else {
    // One block's own effect (art.fx: head squares 0-6, the X 7) and the finish's lines on it, as
    // attributes for its group plus outlines drawn inside its edge (the shape never grows).
    // edge(w, attrs): the block's outline inset by w / 2.
    const block = (i: number, hex: string, edge: (w: number, attrs: string) => string) => {
      const fx = art.fx[i] ?? 0
      let lines = ''
      const line = (c: string, w: number, extra = '') => (lines += edge(w, `fill="none" stroke="${c}" stroke-width="${w}"${extra} stroke-linejoin="round"`))
      // neon finish: every edge lit, the X in the front left colour, the other blocks in the centre's
      if (fin === 1) line(mixHex(i === 7 ? k2 : [3, 5, 6].includes(i) ? hex : k1, '#ffffff', 0.25), 1.6)
      else if (fin === 9 || fin === 10 || fin === 11) line(INK, 1.6) // toon, pop art, sketch: an ink line
      else if (fin === 13) line(INK, 2.6) // stained glass: the lead
      else if (fin === 14) line(isInk(hex) ? mixHex(hex, '#ffffff', 0.25) : mixHex(hex, INK, 0.42), 0.9) // mosaic: grout around the block
      else if (fx === 6) line(mixHex(hex, '#ffffff', 0.35), 1.6) // neon: the light runs along the edges
      else if (fx === 7) line(mixHex(hex, '#ffffff', 0.45), 1.6) // metal: a bright edge
      if (fin === 2) line('#ffffff', 0.45, ' opacity="0.85"') // outline: a thin light line
      let a = ''
      if (fx === 1 || fx === 6) a = filt('ag', GLOW)
      else if (fx === 2) a = filt('aq', `<feGaussianBlur stdDeviation="${n(0.3 + 2.3 * pu)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>`)
      else if (fx === 5) {
        // shimmer: a flash of light in the middle of the loop
        const fn = `type="linear" slope="${n(1 + 0.75 * Math.max(0, 1 - Math.abs(ph - 0.5) / 0.15))}"`
        a = filt('as', `<feComponentTransfer><feFuncR ${fn}/><feFuncG ${fn}/><feFuncB ${fn}/></feComponentTransfer>`)
      } else if (fx === 7) {
        // metal: a white glint sweeping across, light added on top of the unchanged colour
        a = filt('am', `<feSpecularLighting in="SourceAlpha" surfaceScale="1" specularConstant="1.1" specularExponent="22" lighting-color="#ffffff" result="l"><fePointLight x="${n(10 + 80 * (1 - Math.abs(2 * ph - 1)))}" y="18" z="14"/></feSpecularLighting><feComposite in="l" in2="SourceAlpha" operator="in" result="m"/><feComposite in="SourceGraphic" in2="m" operator="arithmetic" k2="1" k3="0.55"/>`, PICTURE)
      } else if (fx === 8) {
        // glitch: the block jumps sideways in steps, with a red ghost
        const dx = [0, 1.4, -1, 0, 0, 0.8, 0][Math.min(6, Math.floor(ph * 7))]
        a = filt('ax', `<feOffset in="SourceGraphic" dx="${dx}" result="o"/><feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.9 0" result="r"/><feOffset in="r" dx="-0.8" result="ro"/><feBlend in="o" in2="ro" mode="screen"/>`, 'x="-20%" y="-20%" width="140%" height="140%"')
      } else if (fin === 1) a = filt('ag', GLOW) // neon finish: what has no light of its own glows too
      // blink dims around the middle of the loop, never to nothing
      if (fx === 3) a += ` opacity="${n(1 - 0.88 * Math.max(0, 1 - Math.abs(ph - 0.5) / 0.06))}"`
      // float: each block rises and settles a little after the one before
      if (fx === 4) a += ` transform="translate(0 ${n(-2.6 * (0.5 - 0.5 * Math.cos(TAU * (ph - i * 0.06))))})"`
      return { a, lines }
    }
    if (d.body.visible) {
      const f = recol(d.body.fill, 7)
      const p = paint(f, `${uid}-bd`, FIGURE_BOX, defs)
      const attrs = d.body.line ? `fill="none" stroke="${p}" stroke-width="${LINE_W}"` : `fill="${p}"`
      const inset = d.body.line ? LINE_W / 2 : 0
      const x = block(7, col(f.a), (w, at) => capsule(BAR.angle, at, w / 2) + capsule(-BAR.angle, at, w / 2))
      fig.push(`<g${dp('body')}${x.a}>${capsule(BAR.angle, attrs, inset)}${capsule(-BAR.angle, attrs, inset)}${x.lines}</g>`)
    }
    if (d.head.visible) {
      const shared = d.head.useFill ? paint(d.head.fill, `${uid}-hd`, HEAD_BOX, defs) : ''
      let sharedArt = '' // the shared fill as a finish recolours it (the same for every block it changes)
      const cubes = HEAD.map((h, i) => {
        const own: Fill = d.head.useFill ? d.head.fill : { kind: 'solid', a: d.head.cubes[i] }
        const f = recol(own, i)
        const hex = col(f.a)
        let p = shared || col(d.head.cubes[i])
        if (f !== own) p = d.head.useFill ? (sharedArt ||= paint(f, `${uid}-ha`, HEAD_BOX, defs)) : hex
        let y = h.y
        let hh = HEAD_H
        // gentle, so the 2-3-2 head never breaks apart
        if (has('wave')) y += Math.sin(TAU * (ph - i / 7)) * 0.9
        if (has('blink') && h.row === 2) {
          // a quick blink of the front (pink) row around the middle of the loop
          const k = Math.max(0, 1 - Math.abs(ph - 0.5) / 0.06)
          hh = HEAD_H * (1 - 0.55 * k) // the block narrows, never disappears
          y += (HEAD_H - hh) / 2
        }
        const ins = d.head.line ? LINE_W / 2 : 0
        const attrs = d.head.line ? `fill="none" stroke="${p}" stroke-width="${LINE_W}"` : `fill="${p}"`
        const box = (k: number, at: string) =>
          `<rect x="${n(h.x + k)}" y="${n(y + k)}" width="${n(HEAD_W - k * 2)}" height="${n(hh - k * 2)}" rx="${n(Math.max(0, Math.min(HEAD_R, hh / 2) - k))}" ${at}/>`
        const shape = box(ins, attrs)
        const x = block(i, hex, (w, at) => box(w / 2, at))
        return x.a || x.lines ? `<g${x.a}>${shape}${x.lines}</g>` : shape
      })
      fig.push(`<g${dp('head')}>${cubes.join('')}</g>`)
    }
  }

  // Finishes over the whole figure (and only the figure), as the on-chain filters: grain, the art
  // textures (tiles in picture units, 100 across), the riso ghost. Pixel art has no blocks to light,
  // so its neon finish glows as a whole.
  let fp = ''
  const Z = '<feFlood flood-opacity="0" result="z"/>'
  const onFig = '<feComposite in2="SourceAlpha" operator="in"/><feComposite in2="SourceGraphic" operator="over"/>'
  const alpha = (k: number) => `<feComponentTransfer><feFuncA type="linear" slope="${k}"/></feComponentTransfer>`
  if (fin === 4) fp = '<feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.1 0.75" result="n"/><feComposite in="n" in2="SourceAlpha" operator="in" result="m"/><feComposite in="m" in2="SourceGraphic" operator="over"/>'
  else if (fin === 10) fp = Z + tile(INK, 0.7, 0.7, 1.6, 1.6, 3, 't') + '<feGaussianBlur in="t" stdDeviation="0.4"/><feComponentTransfer><feFuncA type="discrete" tableValues="0 0 0.35 0.35"/></feComponentTransfer>' + onFig // pop art: halftone dots
  else if (fin === 11) fp = Z + tile(INK, 0, 0, 0.36, 1.8, 1.8, 'a') + tile(INK, 0, 0, 1.8, 0.36, 1.8, 'b') + '<feMerge><feMergeNode in="a"/><feMergeNode in="b"/></feMerge>' + alpha(0.22) + onFig // sketch: cross-hatching
  else if (fin === 12) fp = `<feFlood flood-color="${k2}" flood-opacity="0.8"/><feComposite in2="SourceAlpha" operator="in"/><feOffset dx="1.2" dy="0.8"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>` // riso: printed again off register
  else if (fin === 14) {
    // mosaic: tiles, with grout in the colour under it, darker (lighter on ink)
    const f = 'type="table" tableValues="0 0.06 0.16 0.29 0.44 0.62"'
    fp = Z + tile(INK, 0, 0, 0.35, 2.5, 2.5, 'a') + tile(INK, 0, 0, 2.5, 0.35, 2.5, 'b') + `<feMerge result="m"><feMergeNode in="a"/><feMergeNode in="b"/></feMerge><feComponentTransfer in="SourceGraphic"><feFuncR ${f}/><feFuncG ${f}/><feFuncB ${f}/></feComponentTransfer><feComposite in2="m" operator="in" result="g"/><feColorMatrix in="SourceGraphic" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -0.47 -1.57 -0.16 0.5 0"/><feComposite in2="m" operator="in" result="h"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/><feMergeNode in="h"/></feMerge>`
  }
  else if (fin === 15) fp = Z + tile(INK, 0, 0, 1.2, 0.45, 1.2, 't') + alpha(0.4) + onFig // engraving: fine lines
  else if (fin === 1 && d.form === 'pixel') fp = GLOW
  if (fp) {
    fig.unshift(`<g${filt('af', fp, PICTURE)}>`)
    fig.push('</g>')
  }

  // Motion
  let ty = 0
  let rot = 0
  if (has('bounce')) ty -= Math.sin(Math.PI * ph) * 7
  if (has('spin')) rot += Math.sin(TAU * ph) * 8 // flat view: a gentle sway (3D: a full turn)
  if (has('float')) {
    ty += Math.sin(TAU * ph) * 2.5
    rot += Math.sin(TAU * ph + Math.PI / 2) * 2
  }
  const motion = ty || rot ? ` transform="translate(0 ${n(ty)})${rot ? ` rotate(${n(rot)} ${CENTER} ${CENTER})` : ''}"` : ''

  // Glow (pulse animates it), pixelate
  let glow = d.fx.glow
  if (has('pulse')) glow = (glow || 0.6) * (0.3 + 0.7 * (0.5 - 0.5 * Math.cos(TAU * ph)))
  const pixel = d.fx.pixel
  const fxPrims: string[] = []
  let src = 'SourceGraphic'
  if (pixel > 0) {
    const B = 1 + pixel * 2.6 // at most ~3 pixels across a head block: the K keeps its shape
    const f = B * 0.3
    fxPrims.push(
      `<feFlood x="${n((B - f) / 2)}" y="${n((B - f) / 2)}" width="${n(f)}" height="${n(f)}"/>` +
        `<feComposite width="${n(B)}" height="${n(B)}"/><feTile result="${uid}t"/>` +
        `<feComposite in="SourceGraphic" in2="${uid}t" operator="in"/>` +
        `<feMorphology operator="dilate" radius="${n((B - f) / 2)}" result="${uid}p"/>`,
    )
    src = `${uid}p`
  }
  if (glow > 0.001) {
    fxPrims.push(
      `<feGaussianBlur in="${src}" stdDeviation="${n(0.4 + glow * 1.4)}" result="${uid}b1"/>` +
        `<feGaussianBlur in="${src}" stdDeviation="${n(1 + glow * 4.5)}" result="${uid}b2"/>` +
        `<feMerge><feMergeNode in="${uid}b2"/><feMergeNode in="${uid}b1"/><feMergeNode in="${src}"/></feMerge>`,
    )
  }
  const fxAttr = fxPrims.length ? ` filter="url(#${uid}-fx)"` : ''
  if (fxPrims.length) defs.push(`<filter id="${uid}-fx" filterUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120" color-interpolation-filters="sRGB">${fxPrims.join('')}</filter>`)

  // Glitch: RGB split + shifted slices (animated in steps when the glitch loop is on)
  let glitch = d.fx.glitch
  let gseed = d.fx.seed
  if (has('glitch')) {
    const step = Math.floor(ph * 12)
    gseed += step * 13
    glitch = hash(step + d.fx.seed) > 0.5 ? Math.max(glitch, 0.4) : glitch * 0.25
  }
  const figId = `${uid}-fig`
  const layers: string[] = []
  if (d.fx.depth > 0) {
    defs.push(`<filter id="${uid}-sh" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${n(0.25 + d.fx.depth * 0.3)} 0"/></filter>`)
    layers.push(`<use href="#${figId}" transform="translate(${n(d.fx.depth * 2)} ${n(d.fx.depth * 2.8)})" filter="url(#${uid}-sh)"/>`)
  }
  let splitAttr = ''
  if (glitch > 0.01) {
    const k = glitch * 1.4
    defs.push(
      `<filter id="${uid}-sp" filterUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120" color-interpolation-filters="sRGB">` +
        `<feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="${uid}r"/><feOffset in="${uid}r" dx="${n(-k)}" result="${uid}ro"/>` +
        `<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0" result="${uid}c"/><feOffset in="${uid}c" dx="${n(k)}" result="${uid}co"/>` +
        `<feBlend in="${uid}ro" in2="${uid}co" mode="screen"/></filter>`,
    )
    splitAttr = ` filter="url(#${uid}-sp)"`
  }
  // deep finish: a strong ink shadow under the figure (the flat stand-in for its stronger light and shade)
  if (fin === 3) layers.push(`<use href="#${figId}" transform="translate(1.6 2.2)"${filt('ad', '<feColorMatrix type="matrix" values="0 0 0 0 0.06 0 0 0 0 0.05 0 0 0 0 0.04 0 0 0 0.6 0"/>')}/>`)
  layers.push(`<g${splitAttr}><g id="${figId}">${fig.join('')}</g></g>`)
  if (glitch > 0.01) {
    for (let i = 0; i < 4; i++) {
      const y = 20 + hash(gseed + i * 11) * 60
      const h = 1.5 + hash(gseed + i * 5) * 5
      const dx = (hash(gseed + i * 3) - 0.5) * 7 * glitch // slices shift a little: the K stays whole
      defs.push(`<clipPath id="${uid}-c${i}"><rect x="0" y="${n(y)}" width="${CANVAS}" height="${n(h)}"/></clipPath>`)
      layers.push(`<g clip-path="url(#${uid}-c${i})" pointer-events="none"><use href="#${figId}" transform="translate(${n(dx)} 0)"/></g>`)
    }
  }
  // the NFT's motion of the whole K1N0 around the middle of the figure: bounce lifts it, sway turns it,
  // breathe swells it (shadows included, as in the on-chain image)
  const mo = [
    '',
    `translate(0 ${n(-2.8 * pu)})`,
    `rotate(${n(5 * Math.sin(TAU * ph))} ${CENTER} ${CENTER})`,
    `translate(${CENTER} ${CENTER}) scale(${n(1 + 0.06 * pu)}) translate(-${CENTER} -${CENTER})`,
  ][art.motion] ?? ''
  const figure = `<g${fxAttr}${motion}>${layers.join('')}</g>`
  out.push(mo ? `<g transform="${mo}">${figure}</g>` : figure)
  // pixel finish: the whole picture in big square pixels (2 units, 50 across), as the 3D piece at low
  // resolution. A small sample per square grown to just fill it (as fx.pixel): the on-chain 1-unit
  // sample grown by 1 overlaps its neighbours, and the dilate then lets light colours eat dark blocks.
  if (fin === 7) {
    const all = out.join('')
    out.length = 0
    out.push(`<g${filt('az', '<feFlood flood-opacity="0" result="z"/><feFlood x="0.7" y="0.7" width="0.6" height="0.6"/><feComposite in2="z" width="2" height="2"/><feTile result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/><feMorphology operator="dilate" radius="0.7"/>', PICTURE)}>${all}</g>`)
  }

  // ── Overlays: scan band, scanlines, grain ─────────────────────
  if (has('scan')) {
    const y = ph * 112 - 6
    out.push(`<rect x="0" y="${n(y)}" width="${CANVAS}" height="5" fill="#ffffff" opacity="0.07" pointer-events="none"/><rect x="0" y="${n(y + 4)}" width="${CANVAS}" height="0.5" fill="#ffffff" opacity="0.22" pointer-events="none"/>`)
  }
  if (d.fx.scan > 0) {
    defs.push(`<pattern id="${uid}-sl" patternUnits="userSpaceOnUse" width="2" height="1.6"><rect width="2" height="0.55" fill="#000000"/></pattern>`)
    out.push(`<rect width="${CANVAS}" height="${CANVAS}" fill="url(#${uid}-sl)" opacity="${n(d.fx.scan * 0.4)}" pointer-events="none"/>`)
  }
  if (d.fx.grain > 0) {
    defs.push(
      `<filter id="${uid}-gr" filterUnits="userSpaceOnUse" x="0" y="0" width="${CANVAS}" height="${CANVAS}"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="${d.fx.seed % 1000}"/><feColorMatrix type="saturate" values="0"/></filter>`,
    )
    out.push(`<rect width="${CANVAS}" height="${CANVAS}" filter="url(#${uid}-gr)" opacity="${n(d.fx.grain * 0.45)}" style="mix-blend-mode:overlay" pointer-events="none"/>`)
  }

  // ── Selection outline (editor only) ───────────────────────────
  if (o.selected) {
    const ring = (shape: string) => `<g fill="none" pointer-events="none">${shape.replace('/>', ' stroke="#0f0d0a" stroke-width="1.1"/>')}${shape.replace('/>', ' stroke="#fff6dc" stroke-width="0.5" stroke-dasharray="1.6 1.2"/>')}</g>`
    const rect = (b: Box, pad: number) => `<rect x="${n(b.x - pad)}" y="${n(b.y - pad)}" width="${n(b.w + pad * 2)}" height="${n(b.h + pad * 2)}"/>`
    if (o.selected === 'bg') out.push(ring(rect(CANVAS_BOX, -1.5)))
    if (o.selected === 'head') out.push(ring(rect(HEAD_BOX, 1.5)))
    if (o.selected === 'body') out.push(ring(rect({ x: 30, y: 47, w: 40, h: 32 }, 1)))
  }

  const size = o.size ? `width="${o.size}" height="${o.size}"` : 'width="100%" height="100%"'
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" ${size}>` +
    `<title>${esc(d.name)} · THE K.LAB</title>` +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    out.join('') +
    `</svg>`
  )
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
