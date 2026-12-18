import type { Metadata } from 'next'

/** The share preview image of THE K.LAB (1200×630), served from public/klab. */
export const LAB_OG_IMAGE = { url: '/klab/og-lab.png', width: 1200, height: 630, alt: 'THE K.LAB: one symbol, infinite variations' }

/** The share card of a K1N0 (1200×630 PNG): its image, number, title and colours (src/app/klab/card) */
export const cardPath = (id: number) => `/klab/card/${id}`

/** Metadata of a K.LAB page: its own title, description and address in the link preview too. */
export function labMeta(title: string, description: string, path: string, image = LAB_OG_IMAGE): Metadata {
  const full = `${title} · THE K.LAB`
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: 'THE K.LAB', url: path, title: full, description, images: [image] },
    twitter: { card: 'summary_large_image', site: '@OsayKancuno', creator: '@OsayKancuno', title: full, description, images: [{ url: image.url, alt: image.alt }] },
  }
}
