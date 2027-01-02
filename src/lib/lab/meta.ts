import type { Metadata } from 'next'

// The picture each page shows when its link is shared (1200×630, public/klab/og, made by scripts/og-cards.cjs),
// and what it shows, for who cannot see it.
const SHARE = {
  lab: 'THE K.LAB: one symbol, infinite variations. K1N0 on a lit floor, in a crowd of thousands',
  manifesto: 'The K1N0 manifesto: K1N0 alone under a warm light, the crowd in the dark',
  editor: 'K Editor: K1N0 with cyan, magenta and yellow blocks, next to its 16 colours',
  pixel: 'Pixel Forge: K1N0 built from small square pixels, the last ones still landing',
  animate: 'K Motion: the blocks of K1N0 caught in mid-air',
  svg: 'SVG Suite: K1N0 as yellow outlines on a blueprint grid',
  mask: 'K MASK: K1N0 as a mask in 3D, its blocks and the point of its X, in four colours',
  wrap: 'Image Wrap: K1N0 dressed in a picture of a sunset, its three colours in their place',
  ekho: 'Ekho: three blocks of K1N0 lit, each sending out rings of its colour',
  aura: 'Aura: K1N0 in a ring, on the corner of a profile picture',
  kanvas: 'Kanvas: a white K1N0 covered in brush strokes',
  fokus: 'Fokus: K1N0 in a dark room, only its coloured blocks lit',
  kultura: 'KULTURA: K1N0 in the dark, its blocks lit one by one by pictures of every colour',
  soon: 'K1N0 on-chain, coming soon: K1N0 asleep in the dark',
  reveal: 'K1N0 Pass: a beam of light falls on K1N0 in the dark',
  mine: 'My K1N0: four K1N0, each with its own colours',
  token: 'K1N0: one of thousands, no two alike, seen from above in the crowd',
  artist: 'Skins for K1N0: K1N0 painted in stripes of its own colours',
} as const
export type SharePage = keyof typeof SHARE
interface ShareImage { url: string; width: number; height: number; alt: string }
// v: raise it when the pictures change, or X and the chats go on showing the ones they already keep
export const shareImage = (page: SharePage): ShareImage => ({ url: `/klab/og/${page}.jpg?v=4`, width: 1200, height: 630, alt: SHARE[page] })

/** The share card of a K1N0 (1200×630 PNG): its image, number, title and colours (src/app/klab/card) */
export const cardPath = (id: number) => `/klab/card/${id}`

/** Metadata of the on-chain pages while they are closed (ONCHAIN): all the same room, so one address for search */
export const soonMeta = () => labMeta('K1N0 on-chain · Coming soon', 'Every K1N0 sleeps until someone switches on a light. The on-chain side of THE K.LAB is coming soon; until then create, remix and export in the browser, no wallet needed.', '/reveal', 'soon')

/** Metadata of a K.LAB page: its own title, description, address and picture in the link preview too. */
export function labMeta(title: string, description: string, path: string, image: ShareImage | SharePage): Metadata {
  if (typeof image === 'string') image = shareImage(image)
  const full = `${title} · THE K.LAB`
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: 'THE K.LAB', url: path, title: full, description, images: [image] },
    twitter: { card: 'summary_large_image', site: '@OsayKancuno', creator: '@OsayKancuno', title: full, description, images: [{ url: image.url, alt: image.alt }] },
  }
}
