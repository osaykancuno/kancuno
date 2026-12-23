// A link becomes a preview. Only for holders who signed in: the server reads nothing for strangers.
import { parseLink, PLATFORMS } from '@/lib/kultura/platforms'
import { fail, handle, json } from '@/lib/kultura/server/http'
import { prepare } from '@/lib/kultura/server/works'

export const maxDuration = 60
export const POST = (req: Request) => handle(req, { who: 'holder', limit: ['read', 20, 1800], body: true }, async ({ body, who }) => {
  const link = parseLink(typeof body.url === 'string' ? body.url : '')
  if (link === 'platform') return fail(`Use a link from ${PLATFORMS.slice(0, -1).join(', ')} or ${PLATFORMS.at(-1)}.`, 400)
  if (link === 'work') return fail('Open the page of one work on that platform and copy its link.', 400)
  return json({ work: await prepare(who, link) })
})
