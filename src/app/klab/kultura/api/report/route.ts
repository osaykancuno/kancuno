// "Something wrong with this work?" No account needed; it is counted once for each visitor.
import { fail, handle, json, visitor } from '@/lib/kultura/server/http'
import { report } from '@/lib/kultura/server/works'
import { REASONS, type Reason } from '@/lib/kultura/types'

export const POST = (req: Request) => handle(req, { limit: ['report', 40, 3600], body: true }, async ({ body }) => {
  const why = String(body.why ?? '')
  if (!Object.hasOwn(REASONS, why)) return fail('Choose a reason.', 400)
  await report(body.id, why as Reason, visitor(req))
  return json({}) // the same answer whether the work exists or not
})
