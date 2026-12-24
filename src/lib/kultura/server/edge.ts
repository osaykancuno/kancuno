// What everyone can read: one address for one answer, kept ready at the edge, so a crowd costs one reading.
import { KULTURA } from '../open'
import { fail, json } from './http'

export async function atEdge(req: Request, seconds: number, run: () => Promise<unknown>): Promise<Response> {
  if (!KULTURA.open) return fail('KULTURA opens soon.', 404)
  // a query string would go round the edge's copy
  const url = new URL(req.url)
  if (url.search) return new Response(null, { status: 308, headers: { location: url.pathname, 'cache-control': 'public, max-age=86400' } })
  try {
    return json(await run(), 200, { 'cache-control': `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds}` })
  } catch (e) {
    console.error('kultura', url.pathname, e instanceof Error ? e.message : e)
    return fail('KULTURA did not answer. Try again in a moment.', 503)
  }
}
