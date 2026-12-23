import type { MetadataRoute } from 'next'
import { ONCHAIN } from '@/lib/lab/chain'

// THE K.LAB on its own domain: served as k1n0.art/sitemap.xml (a rewrite in next.config.mjs)
const LAB = 'https://k1n0.art'
const PAGES: [string, MetadataRoute.Sitemap[number]['changeFrequency'], number][] = [
  ['', 'weekly', 1], ['/manifesto', 'yearly', 0.7], ['/editor', 'monthly', 0.8], ['/pixel', 'monthly', 0.6],
  ['/animate', 'monthly', 0.6], ['/svg', 'monthly', 0.5], ['/touch', 'monthly', 0.6], ['/wrap', 'monthly', 0.6],
  ['/echo', 'monthly', 0.6], ['/aura', 'monthly', 0.6], ['/canvas', 'monthly', 0.7], ['/focus', 'monthly', 0.6], ['/kultura', 'weekly', 0.7], ['/reveal', 'monthly', 0.6],
  ...(ONCHAIN.open ? [['/mine', 'monthly', 0.5] as [string, 'monthly', number]] : []),
]

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(([p, changeFrequency, priority]) => ({ url: LAB + (p || '/'), changeFrequency, priority }))
}
