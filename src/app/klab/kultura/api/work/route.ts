// The artist's own works: POST hangs the one just prepared, PUT changes the card (name, X, what is shown next to the
// works), DELETE takes one down.
import { fail, handle, json } from '@/lib/kultura/server/http'
import { cleanName, hang, myShelf, setCard, takeDown } from '@/lib/kultura/server/works'
import { NAME_MAX, X_HANDLE } from '@/lib/kultura/types'

const card = (b: Record<string, unknown>) => {
  const name = cleanName(b.name, NAME_MAX), x = String(b.x ?? '').trim().replace(/^@/, '')
  return name.length < 2 ? 'Write the name you sign your art with.' : x && !X_HANDLE.test(x) ? 'That X name is not written right.' : { name, x, tie: b.tie === true }
}
export const POST = (req: Request) => handle(req, { who: 'holder', limit: ['hang', 20, 1800], body: true }, async ({ body, who }) => {
  const c = card(body)
  if (typeof c === 'string') return fail(c, 400)
  if (body.mine !== true) return fail('Confirm that you made this work.', 400)
  await hang(who, String(body.id ?? ''), c)
  return json(await myShelf(who))
})
export const PUT = (req: Request) => handle(req, { who: 'holder', limit: ['card', 20, 1800], body: true }, async ({ body, who }) => {
  const c = card(body)
  if (typeof c === 'string') return fail(c, 400)
  await setCard(who, c)
  return json(await myShelf(who))
})
// also for a wallet that sold its K1N0: what is one's own can always be taken away
export const DELETE = (req: Request) => handle(req, { who: 'signed', limit: ['down', 30, 1800], body: true }, async ({ body, who }) => {
  await takeDown(who, String(body.id ?? ''))
  return json(await myShelf(who))
})
