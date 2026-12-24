import { ONCHAIN } from './chain/config'

// The live tools of THE K.LAB, in one place: the header's menu and the landing's suite read this.
// trick = what K1N0 does in the landing's 3D world while the tool is pointed at (stage.ts).
export const LAB_TOOLS = [
  { href: '/editor', code: 'T.01', name: 'K Editor', trick: 'editor', desc: 'Any colour on any block, every effect, in 3D. PNG, GLB, SVG.' },
  { href: '/pixel', code: 'T.02', name: 'Pixel Forge', trick: 'pixel', desc: 'Draw K1N0 pixel by pixel, see it as 3D voxels.' },
  { href: '/animate', code: 'T.03', name: 'K Motion', trick: 'animate', desc: 'Make K1N0 move by itself or under your finger. GIF and video.' },
  { href: '/svg', code: 'T.04', name: 'SVG Suite', trick: 'svg', desc: 'The flat K1N0 as clean SVG, plus the base files.' },
  { href: '/mask', code: 'T.05', name: 'K Mask', trick: 'mask', desc: 'Open your front camera and wear K1N0. One tap for another one.' },
  { href: '/wrap', code: 'T.06', name: 'Image Wrap', trick: 'wrap', desc: 'Dress the whole K1N0 in your picture, in 3D.' },
  { href: '/echo', code: 'T.07', name: 'Echo', trick: 'echo', desc: 'Up to three collections you carry light its head.' },
  { href: '/aura', code: 'T.08', name: 'Aura', trick: 'aura', desc: 'K1N0 next to your PFP: badge, ring or halo.' },
  { href: '/canvas', code: 'T.09', name: 'K Canvas', trick: 'canvas', desc: ONCHAIN.open ? 'Paint right on K1N0 in 3D: a white canvas, or your K1N0, which starts black, in ink and its three block colours.' : 'Paint right on K1N0 in 3D: its black base turns into a white canvas.' },
  { href: '/focus', code: 'T.10', name: 'Focus', trick: 'focus', desc: 'A quiet, dark room: fourteen frequencies to keep you company while you create.' },
] as const

export const LAB_NEXT = ['Prompt Lab', 'Gallery Wall', 'K Arcade']

// The stations of the landing a visitor can jump to from the header. page = its own page, where the link
// goes from everywhere but the landing; KULTURA and the pass always go to their page, from the landing too.
export const LAB_SECTIONS = [
  { id: 'manifesto', name: 'Manifesto', page: '/manifesto' },
  { id: 'framework', name: 'Base form', page: null },
  { id: 'gallery', name: 'Gallery', page: null },
  { id: 'kultura', name: 'Kultura', page: '/kultura' },
  { id: 'mint', name: ONCHAIN.open ? 'K1N0 Pass' : 'On-chain', page: '/reveal' },
] as const
