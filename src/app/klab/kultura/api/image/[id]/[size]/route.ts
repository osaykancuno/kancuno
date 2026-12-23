// The picture of a work: our own drawing of it (server/art.ts), always WebP, nothing else.
import { storeReady } from '@/lib/kultura/server/store'
import { imageOf } from '@/lib/kultura/server/works'
import { KULTURA } from '@/lib/kultura/open'

const none = (status: number, seconds = 0) => new Response(null, { status, headers: { 'cache-control': seconds ? `public, max-age=0, s-maxage=${seconds}` : 'no-store' } })
export async function GET(req: Request, { params }: { params: Promise<{ id: string; size: string }> }) {
  const { id, size } = await params
  if (!KULTURA.open || !storeReady()) return none(404)
  // one address for one picture: a query string would go round the edge's copy, and read the store each time
  const url = new URL(req.url)
  if (url.search) return new Response(null, { status: 308, headers: { location: url.pathname, 'cache-control': 'public, max-age=86400' } })
  try {
    const b = await imageOf(id, size)
    // five minutes at most: a work taken down is off the wall at once, and its picture soon after
    return b ? new Response(new Uint8Array(b), { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=300, s-maxage=300' } }) : none(404, 30)
  } catch { return none(503) }
}
