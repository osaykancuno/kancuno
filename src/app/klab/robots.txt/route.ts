// k1n0.art/robots.txt (a rewrite in next.config.mjs): open to every crawler, AI assistants included
export const dynamic = 'force-static'

export function GET() {
  return new Response('User-Agent: *\nAllow: /\n\nHost: https://k1n0.art\nSitemap: https://k1n0.art/sitemap.xml\n', { headers: { 'content-type': 'text/plain' } })
}
