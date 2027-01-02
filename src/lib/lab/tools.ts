import { ONCHAIN } from './chain/config'

// The live tools of THE K.LAB, in one place: the header's menu and the landing's suite read this.
// trick = what K1N0 does in the landing's 3D world while the tool is pointed at (stage.ts).
export const LAB_TOOLS = [
  { href: '/editor', code: 'T.01', name: 'K Editor', trick: 'editor', desc: 'Any colour on any block, every effect, in marble or bronze. PNG, GLB, SVG, 3D print.' },
  { href: '/pixel', code: 'T.02', name: 'Pixel Forge', trick: 'pixel', desc: 'Pixel art around K1N0, saved as small 3D blocks.' },
  { href: '/animate', code: 'T.03', name: 'K Motion', trick: 'animate', desc: 'Make K1N0 move by itself, under your finger or with your music, or glitch it. GIF and video.' },
  { href: '/svg', code: 'T.04', name: 'SVG Suite', trick: 'svg', desc: 'The flat K1N0 as clean SVG, plus the base files.' },
  { href: '/mask', code: 'T.05', name: 'K Mask', trick: 'mask', desc: 'Open your front camera and wear K1N0. One tap for another one.' },
  { href: '/wrap', code: 'T.06', name: 'Image Wrap', trick: 'wrap', desc: 'Your photograph, video or words: on K1N0, or whole behind it.' },
  { href: '/ekho', code: 'T.07', name: 'Ekho', trick: 'echo', desc: 'Up to three collections you carry light its head.' },
  { href: '/aura', code: 'T.08', name: 'Aura', trick: 'aura', desc: 'K1N0 next to your PFP: badge, ring or halo.' },
  { href: '/kanvas', code: 'T.09', name: 'Kanvas', trick: 'canvas', desc: 'Paint right on K1N0 in 3D: its black base turns into a white canvas.' },
  { href: '/fokus', code: 'T.10', name: 'Fokus', trick: 'focus', desc: 'A quiet, dark room: fourteen frequencies to keep you company while you create.' },
] as const

/** What comes next, with no names and no dates: only what exists is named (user, 2026-12-24) */
export const LAB_NEXT = 'More tools are on the way.'

// The stations of the landing a visitor can jump to from the header. page = its own page, where the link
// goes from everywhere but the landing; KULTURA and the pass always go to their page, from the landing too.
export const LAB_SECTIONS = [
  { id: 'manifesto', name: 'Manifesto', page: '/manifesto' },
  { id: 'framework', name: 'Base form', page: null },
  { id: 'gallery', name: 'Gallery', page: null },
  { id: 'kultura', name: 'Kultura', page: '/kultura' },
  { id: 'mint', name: ONCHAIN.open ? 'K1N0 Pass' : 'On-chain', page: '/reveal' },
] as const
