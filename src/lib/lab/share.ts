// What a visitor posts after making something: one line for each tool, the address where the next one starts, and K1N0's
// own page on X, so that it is seen. The visitor reads it in X and changes what they like before posting.
// And the remix link: a K1N0 written in the address itself (colours, effects, motion, view), for the next person to go on
// from. No server holds it. Pictures, words and names never travel in it: a link says nothing in anybody's name.
import { defaultDesign, roomOf, wrapped, type KDesign } from './design'

const SITE = 'https://k1n0.art'
const LINES: Record<string, string> = {
  editor: 'My K1N0. Seven blocks, one X, no owner.',
  pixel: 'K1N0, pixel by pixel.',
  animate: 'I made K1N0 move.',
  touch: 'K1N0 makes way for my hand.',
  sound: 'K1N0 dances to my music.',
  glitch: 'I broke K1N0, and it came back.',
  on: 'K1N0 wears my work.',
  behind: 'My picture, and K1N0 in it.',
  five: 'Five pictures of mine, one K1N0.',
  words: 'Seven blocks, seven words.',
  ekho: 'The collections I carry light up K1N0.',
  aura: 'My PFP, and K1N0 next to it.',
  kanvas: 'I painted K1N0.',
}
const SIDES: Partial<Record<NonNullable<ReturnType<typeof wrapped>>, string>> = { back: 'behind', pics: 'five', words: 'words' }

export function shareOf(d: KDesign, path: string, search: string): { text: string; url: string } {
  const tool = path.split('/').filter(Boolean).pop() ?? '', mode = new URLSearchParams(search).get('mode') ?? ''
  const side = tool === 'wrap' ? SIDES[wrapped(d) ?? 'on'] ?? 'on' : mode
  const line = (side && LINES[side]) || LINES[tool] || LINES.editor
  const page = LINES[tool] || tool === 'wrap' ? `/${tool}${side && side !== 'on' ? `?mode=${side}` : ''}` : ''
  const own = (tool === 'editor' || tool === 'animate') && !wrapped(d) && !roomOf(d) ? remixCode(d) : null
  return { text: `${line}\n\nSTAY KREATIVE. @K1N0_art\n\nYour turn:`, url: `${SITE}${page}${own ? `#r=${own}` : ''}` }
}
export const postUrl = (s: { text: string; url: string }) => `https://x.com/intent/post?text=${encodeURIComponent(s.text)}&url=${encodeURIComponent(s.url)}`

// ── Remix link ────────────────────────────────────────────────────────────────
const PARTS = ['view', 'bg', 'body', 'head', 'fx', 'anim', 'cam', 'art', 'stuff'] as const
/** only what differs from the K1N0 everybody starts from. null: painted pixels do not fit in an address */
export function remixCode(d: KDesign): string | null {
  if (d.form !== 'vector') return null
  const o = defaultDesign(), x: Record<string, unknown> = { v: 1, look: d.look ?? null } // without it a K1N0 would lose its effects
  for (const k of PARTS) if (JSON.stringify(d[k] ?? null) !== JSON.stringify(o[k] ?? null)) x[k] = d[k] ?? null
  const s = btoa(JSON.stringify(x)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return s.length <= REMIX_MAX ? s : null
}
const REMIX_MAX = 4000
export const remixUrl = (d: KDesign): string | null => { const c = remixCode(d); return c ? `${SITE}/editor#r=${c}` : null }
/** what such a link holds, as it was written: who reads it must check it (parseDesign), it can come from anyone */
export function readRemix(hash: string): unknown {
  const m = /[#&]r=([A-Za-z0-9_-]{4,4000})(?:&|$)/.exec(hash)
  if (!m) return null
  try {
    const x = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>
    if (typeof x !== 'object' || x === null) return null
    const { v, look, view, bg, body, head, fx, anim, cam, art, stuff } = x
    return { v, look, view, bg, body, head, fx, anim, cam, art, stuff, name: 'Remix' } // nothing else gets in
  } catch { return null }
}
export const REMIX_EVENT = 'klab:remix'
