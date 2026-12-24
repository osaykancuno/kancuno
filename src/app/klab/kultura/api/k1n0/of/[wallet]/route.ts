// The K1N0 a wallet holds, from the list the server already has: a holder finds their own at once.
import { atEdge } from '@/lib/kultura/server/edge'
import { fail } from '@/lib/kultura/server/http'
import { heldBy } from '@/lib/kultura/server/kin'

export const maxDuration = 30
export async function GET(req: Request, { params }: { params: Promise<{ wallet: string }> }) {
  const { wallet } = await params
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) return fail('Not an address.', 400)
  return atEdge(req, 15, async () => ({ ids: (await heldBy([wallet], true)).get(wallet) }))
}
