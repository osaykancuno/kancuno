// k1n0.art/klab/card/N: the link preview of K1N0 #N on X and elsewhere, a 1200×630 PNG with the image the
// contract draws. A number not minted yet shows the picture of all K1N0.
import { dataOf, isMinted, KLAB, ONCHAIN, tokenMeta } from '@/lib/lab/chain'
import { shareImage } from '@/lib/lab/meta'
import { decodeData, MAX_SUPPLY } from '@/lib/lab/onchain'
import { cardPng } from '@/lib/lab/card'

export const maxDuration = 30
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
// a number not minted (yet): cached briefly at the edge, so looping over ids cannot burn function time and RPC
// quota, while a K1N0 revealed a moment ago still gets its own card within half a minute
// (while the on-chain side is closed no K1N0 has a page: the "Coming soon" picture, and no chain read at all)
const lab = () => new Response(null, { status: 307, headers: { location: shareImage(ONCHAIN.open ? 'token' : 'soon').url, 'cache-control': `public, max-age=0, s-maxage=${ONCHAIN.open ? 30 : 300}` } })

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id
  const id = /^\d{1,4}$/.test(raw) ? Number(raw) : -1
  if (!KLAB.live || id < 0 || id > MAX_SUPPLY) return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } })
  // one address for one card: a query string would go round the edge cache and draw it again each time
  const url = new URL(req.url)
  if (url.search) return new Response(null, { status: 308, headers: { location: url.pathname, 'cache-control': 'public, max-age=86400' } })
  if (!ONCHAIN.open) return lab()
  // right after a reveal a public RPC may lag a block or two, and X keeps the first preview it sees
  for (let i = 0; i < 3; i++) {
    let there = true
    try {
      there = await isMinted(id)
      if (there) {
        const [hex, meta] = await Promise.all([dataOf(id), tokenMeta(id)])
        const m = /^data:image\/(?:svg\+xml|png);base64,([A-Za-z0-9+/=]+)$/.exec(meta.image)
        if (!m) return lab()
        const { colours, title } = decodeData(hex)
        const png = await cardPng({ id, title, colours, image: Buffer.from(m[1], 'base64') })
        return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' } })
      }
    } catch { /* the network: once more, then THE K.LAB's preview */ }
    if (!there && i) break // it answered twice that there is none: almost every number is not minted yet
    if (i < 2) await wait(1500)
  }
  return lab()
}
