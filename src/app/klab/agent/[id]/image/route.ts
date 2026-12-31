// k1n0.art/agent/N/image: the image of K1N0 #N as a plain picture, for the apps that list agents (the
// contract keeps it inside the token's metadata, which they do not open). The same bytes, nothing added;
// next.config.mjs gives it a policy of its own (it may draw, never run or load anything).
import { agentOf, AGENT, isMinted, tokenMeta } from '@/lib/lab/chain'
import { MAX_SUPPLY } from '@/lib/lab/onchain'

const none = (status: number) => new Response(null, { status, headers: { 'cache-control': status === 404 ? 'public, max-age=0, s-maxage=30' : 'no-store' } })

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id
  const id = /^\d{1,4}$/.test(raw) ? Number(raw) : -1
  if (!AGENT.live || id < 0 || id > MAX_SUPPLY) return none(404)
  if (new URL(req.url).search) return new Response(null, { status: 308, headers: { location: `/agent/${id}/image`, 'cache-control': 'public, max-age=86400' } })
  try {
    if (!(await isMinted(id)) || (await agentOf(id)) === null) return none(404)
    const m = /^data:(image\/(?:svg\+xml|png));base64,([A-Za-z0-9+/=]+)$/.exec((await tokenMeta(id)).image)
    if (!m) return none(502)
    return new Response(Buffer.from(m[2], 'base64'), {
      headers: {
        'content-type': m[1],
        'cache-control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
        'access-control-allow-origin': '*',
      },
    })
  } catch {
    return none(503)
  }
}
