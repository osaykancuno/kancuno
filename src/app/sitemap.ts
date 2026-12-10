import type { MetadataRoute } from 'next'

// THE K.LAB has its own domain and sitemap: k1n0.art/sitemap.xml (src/app/klab/sitemap.ts)
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: 'https://www.kancuno.com/', changeFrequency: 'weekly', priority: 1 },
    { url: 'https://www.kancuno.com/llms.txt', changeFrequency: 'weekly', priority: 0.5 },
  ]
}
