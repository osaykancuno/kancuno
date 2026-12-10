import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// THE K.LAB lives on its own domain since 2026-12-10: k1n0.art/editor, k1n0.art/token?id=N, …
// The app keeps its routes under /klab; on k1n0.art the short paths are rewritten to them, and
// every old address (kancuno.com/klab/…, kancuno.com/lab/… written by the first renderer, the
// /klab/… form on k1n0.art itself) redirects for good to the short one. The query string carries over.
const LAB = 'https://k1n0.art'
const SLUGS = 'editor|pixel|animate|svg|touch|wrap|echo|aura|canvas|manifesto|mine|token'
const onLab = [{ type: 'host', value: String.raw`(?:www\.)?k1n0\.art` }]
const onKancuno = [{ type: 'host', value: String.raw`(?:www\.)?kancuno\.com` }]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // this folder is the project root (a stray lockfile higher up must not be taken for it)
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  async redirects() {
    const move = (from, to, has) => [
      { source: from, has, destination: to || '/', permanent: true },
      { source: `${from}/:slug(${SLUGS})`, has, destination: `${to}/:slug`, permanent: true },
    ]
    return [
      ...move('/klab', LAB, onKancuno),
      ...move('/lab', LAB, onKancuno),
      { source: `/:slug(${SLUGS})`, has: onKancuno, destination: `${LAB}/:slug`, permanent: true },
      ...move('/klab', '', onLab),
      ...move('/lab', '', onLab),
      // any other host (previews, localhost): the first move, /lab → /klab
      { source: '/lab', destination: '/klab', permanent: true },
      { source: '/lab/:path*', destination: '/klab/:path*', permanent: true },
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', has: onLab, destination: '/klab' },
        { source: '/sitemap.xml', has: onLab, destination: '/klab/sitemap.xml' },
        { source: '/robots.txt', has: onLab, destination: '/klab/robots.txt' },
        { source: '/favicon.ico', has: onLab, destination: '/klab/icon.png' },
      ],
      afterFiles: [{ source: `/:slug(${SLUGS})`, destination: '/klab/:slug' }],
    }
  },
}

export default nextConfig
