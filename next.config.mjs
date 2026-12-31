import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// THE K.LAB lives on its own domain since 2026-12-10: k1n0.art/editor, k1n0.art/token?id=N, …
// The app keeps its routes under /klab; on k1n0.art the short paths are rewritten to them, and
// every old address (kancuno.com/klab/…, kancuno.com/lab/… written by the first renderer, the
// /klab/… form on k1n0.art itself) redirects for good to the short one. The query string carries over.
const LAB = 'https://k1n0.art'
const SLUGS = 'editor|pixel|animate|svg|touch|wrap|echo|ekho|aura|canvas|kanvas|manifesto|mine|reveal|token|artist|focus|fokus|kultura|mask'
const onLab = [{ type: 'host', value: String.raw`(?:www\.)?k1n0\.art` }]
const onKancuno = [{ type: 'host', value: String.raw`(?:www\.)?kancuno\.com` }]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // this folder is the project root (a stray lockfile higher up must not be taken for it)
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // the pictures the server may resize: these, in one quality and with no query. Without a list anyone could ask for
  // endless versions of the same picture, each one paid for (security review, 2026-12-31)
  images: { qualities: [75], localPatterns: ['/experiments/**', '/8362.png', '/kancuno-logo.png'].map(pathname => ({ pathname, search: '' })) },
  // Browser security headers on every page of both sites. No other site may frame these pages
  // (mint and wallet buttons cannot be clickjacked); the 3D NFT that OpenSea shows is the
  // on-chain HTML, not a page of this site. The CSP only sets what cannot break the pages:
  // scripts, RPCs and wallets are not restricted here.
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      ],
    }, ...['/mask', '/klab/mask'].map(source => ({
      // K MASK, and only K MASK, may ask for the camera
      source,
      headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' }],
    })), ...['/klab/mask/v/:file*', '/klab/mask/face_landmarker.task'].map(source => ({
      // what finds the face, 7 MB: the library's folder is named after its version, and a new model gets a new name
      source,
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    })), ...['/klab/process/:file*', '/experiments/:file*', '/icons/:file*', '/klab/:file(icon-192|icon-512|maskable-512|k1n0-mark).png'].map(source => ({
      // pictures that hardly ever change: a day in the visitor's browser (their names carry no version, so not longer)
      source,
      headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
    })), ...['/agent/:id/image', '/klab/agent/:id/image'].map(source => ({
      // an SVG opened on its own is a page: it may draw, never run or load anything
      source,
      headers: [{ key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; sandbox" }],
    }))]
  },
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
      // Touch Field became a side of K Motion
      { source: '/touch', destination: '/animate?mode=touch', permanent: true },
      { source: '/klab/touch', destination: '/animate?mode=touch', permanent: true },
      // K Canvas is called Kanvas since 2026-12-28; links shared before keep working, with their picture
      { source: '/canvas', destination: '/kanvas', permanent: true },
      { source: '/klab/canvas', destination: '/kanvas', permanent: true },
      { source: '/klab/og/canvas.jpg', destination: '/klab/og/kanvas.jpg', permanent: true },
      // Echo and Focus are Ekho and Fokus since 2026-12-31; an echo shared as a link keeps its collections
      ...[['echo', 'ekho'], ['focus', 'fokus']].flatMap(([was, now]) => [
        { source: `/${was}`, destination: `/${now}`, permanent: true },
        { source: `/klab/${was}`, destination: `/${now}`, permanent: true },
        { source: `/klab/og/${was}.jpg`, destination: `/klab/og/${now}.jpg`, permanent: true },
      ]),
      // links shared before 2026-12-22 show this picture
      { source: '/klab/og-lab.png', destination: '/klab/og/lab.jpg', permanent: true },
    ]
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', has: onLab, destination: '/klab' },
        { source: '/sitemap.xml', has: onLab, destination: '/klab/sitemap.xml' },
        { source: '/robots.txt', has: onLab, destination: '/klab/robots.txt' },
        // the icons asked for by their usual address: each site answers with its own mark
        { source: '/favicon.ico', has: onLab, destination: '/klab/favicon.ico' },
        { source: '/icon.svg', has: onLab, destination: '/klab/logo.svg' },
        { source: '/:icon(apple-icon|apple-touch-icon|apple-touch-icon-precomposed).png', has: onLab, destination: '/klab/apple-icon.png' },
        { source: '/:icon(apple-touch-icon|apple-touch-icon-precomposed).png', destination: '/apple-icon.png' },
      ],
      afterFiles: [
        { source: `/:slug(${SLUGS})`, destination: '/klab/:slug' },
        // a K1N0's agent file and image: the address KLabPassRedeem writes on-chain, so it must stay
        { source: '/agent/:id(\\d{1,4})', destination: '/klab/agent/:id' },
        { source: '/agent/:id(\\d{1,4})/image', destination: '/klab/agent/:id/image' },
      ],
    }
  },
}

export default nextConfig
