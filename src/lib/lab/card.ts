// The share card of a K1N0: its image as the contract draws it, next to its number, its title and its
// four colours. Server only (sharp). The words are drawn from the site's own two fonts, kept as a small
// picture of their letters (card-glyphs.json, made by scripts/card-glyphs.js): a server has no fonts.
import sharp from 'sharp'
import glyphs from './card-glyphs.json'
import { K1N0, type Colours } from './onchain'

type Glyph = [x: number, y: number, w: number, advance: number] // in the sheet; every glyph is `line` tall
const SHEET = glyphs as unknown as { png: string; width: number; height: number; line: number; pad: number; display: Record<string, Glyph>; mono: Record<string, Glyph> }
const W = 1200, H = 630, ART = 630, X = ART + 48, ROOM = W - X - 44

/** A line of words, its left edge at x and its top at y, `size` px tall, made smaller when it would not fit */
function words(text: string, font: 'display' | 'mono', x: number, y: number, size: number, max = ROOM, colour = 'cream') {
  const set = SHEET[font]
  // the zero of the names is the dotted one, as everywhere on the site (Zt)
  const chars = [...text.replace(/K1N0|K4NCUN0/g, n => n.slice(0, -1) + '\u0000')].map(c => (c === '\u0000' ? SHEET.mono['0'] : set[c])).filter(Boolean)
  const full = chars.reduce((n, g) => n + g[3], 0)
  const k = Math.min(size / SHEET.line, max / full)
  let at = 0
  const out = chars.map(([gx, gy, gw, adv]) => {
    const s = `<svg x="${at - SHEET.pad}" y="0" width="${gw}" height="${SHEET.line}" viewBox="${gx} ${gy} ${gw} ${SHEET.line}"><use href="#sheet"/></svg>`
    at += adv
    return s
  }).join('')
  return `<g transform="translate(${x} ${y + (size - k * SHEET.line) / 2}) scale(${k})" filter="url(#${colour})">${out}</g>`
}
const tint = (id: string, hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  return `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0"/></filter>`
}

export async function cardPng({ id, title, colours, image }: { id: number; title: string; colours: Colours; image: Buffer }): Promise<Buffer> {
  const art = await sharp(image, { density: 72 }).resize(ART, ART, { fit: 'cover' }).png().toBuffer()
  const name = title.trim()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>${tint('cream', '#fff6dc')}${tint('dim', '#b9b09a')}${tint('yellow', '#fbc500')}<image id="sheet" width="${SHEET.width}" height="${SHEET.height}" href="data:image/png;base64,${SHEET.png}"/></defs>
<rect width="${W}" height="${H}" fill="#0f0d0a"/>
${words('THE K.LAB', 'mono', X, 46, 40, ROOM, 'dim')}
${words('K1N0', 'display', X, 120, 150)}
${words(`#${id}`, 'display', X, 250, 150)}
${name ? words(name, 'display', X, 404, 52, ROOM, 'dim') : ''}
${colours.map((c, i) => `<rect x="${X + i * 62}" y="478" width="48" height="48" rx="9" fill="${K1N0[c]}" stroke="#fff6dc" stroke-opacity=".28" stroke-width="2"/>`).join('')}
${words('STAY CREATIVE.', 'display', X, 548, 46, ROOM, 'yellow')}
</svg>`
  return sharp(Buffer.from(svg)).composite([{ input: art, left: 0, top: 0 }]).png({ compressionLevel: 9 }).toBuffer()
}
