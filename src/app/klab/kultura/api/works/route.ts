// The wall, for everyone. Kept ready at the edge for half a minute, so a crowd costs one reading.
import { fail, json } from '@/lib/kultura/server/http'
import { storeReady } from '@/lib/kultura/server/store'
import { wall } from '@/lib/kultura/server/works'
import { KULTURA } from '@/lib/kultura/open'

export const dynamic = 'force-dynamic'
export const maxDuration = 30
export async function GET(req: Request) {
  if (!KULTURA.open) return fail('KULTURA opens soon.', 404)
  // one address for the wall: a query string would go round the edge's copy
  const url = new URL(req.url)
  if (url.search) return new Response(null, { status: 308, headers: { location: url.pathname, 'cache-control': 'public, max-age=86400' } })
  if (!storeReady()) return json({ works: [] })
  try {
    return json({ works: await wall() }, 200, { 'cache-control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=30' })
  } catch (e) {
    console.error('kultura wall', e instanceof Error ? e.message : e)
    return fail('The wall did not answer. Try again in a moment.', 503)
  }
}
