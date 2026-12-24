// The keeper's desk: every work with its reports, the K1N0 and the skins someone reported, and taking one down or
// putting it back.
import { fail, handle, json } from '@/lib/kultura/server/http'
import { desk, judge } from '@/lib/kultura/server/works'

export const GET = (req: Request) => handle(req, { who: 'keeper', limit: ['desk', 200, 600] }, async () => json(await desk()))
export const POST = (req: Request) => handle(req, { who: 'keeper', limit: ['judge', 200, 600], body: true }, async ({ body }) => {
  const act = body.act
  if (act !== 'stolen' && act !== 'unsafe' && act !== 'on' && act !== 'clear') return fail('Not readable.', 400)
  await judge(body.id, act)
  return json(await desk())
})
