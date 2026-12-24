// What a skin, or a K1N0 painted by hand, looks like: the bytes KLabPaint keeps (two for the density, then the
// runs), which the page draws in the colours of the K1N0 that wears them.
import { KULTURA } from '@/lib/kultura/open'
import { paintBytes } from '@/lib/kultura/server/kin'

export const maxDuration = 30
const none = (status: number, seconds = 0) => new Response(null, { status, headers: { 'cache-control': seconds ? `public, max-age=0, s-maxage=${seconds}` : 'no-store' } })
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!KULTURA.open) return none(404)
  const url = new URL(req.url)
  if (url.search) return new Response(null, { status: 308, headers: { location: url.pathname, 'cache-control': 'public, max-age=86400' } })
  try {
    const b = await paintBytes(key)
    // an hour at most: what the keeper shows plain is off the wall at once, and gone from here soon after
    return b ? new Response(new Uint8Array(b), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=3600, s-maxage=3600' } }) : none(404, 10)
  } catch { return none(503) }
}
