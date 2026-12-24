// Signing in: POST asks for the text to sign, PUT brings the signature, GET says who is in, DELETE leaves.
import { closeSession, cookie, isAddress, newMessage, openSession, whoIs } from '@/lib/kultura/server/auth'
import { fail, handle, host, json } from '@/lib/kultura/server/http'
import { approved, hasPlace, keeperWallet } from '@/lib/kultura/server/holders'
import { myShelf } from '@/lib/kultura/server/works'
import type { Me } from '@/lib/kultura/types'

export const maxDuration = 30
const me = async (account: string): Promise<Me> => {
  const [holder, artist, keeper, shelf] = await Promise.all([hasPlace(account), approved(account), keeperWallet().then(k => k === account), myShelf(account)])
  return { account, holder, artist, keeper, ...shelf }
}
export const GET = (req: Request) => handle(req, { limit: ['me', 1500, 600] }, async () => {
  const who = await whoIs(req)
  return json({ me: who ? await me(who) : null })
})
export const POST = (req: Request) => handle(req, { limit: ['in', 300, 600], body: true }, async ({ body }) => {
  const address = String(body.address ?? '').toLowerCase()
  return isAddress(address) ? json(await newMessage(address, host(req), req.headers.get('origin')!)) : fail('Not an address.', 400)
})
export const PUT = (req: Request) => handle(req, { limit: ['in2', 300, 600], body: true }, async ({ body }) => {
  const s = await openSession(String(body.nonce ?? ''), String(body.signature ?? ''))
  if (!s) return fail('The signature does not match. Try again.', 401)
  return json({ me: await me(s.address) }, 200, { 'set-cookie': cookie(s.token) })
})
export const DELETE = (req: Request) => handle(req, { limit: ['out', 300, 600] }, async () => {
  await closeSession(req)
  return json({}, 200, { 'set-cookie': cookie(null) })
})
