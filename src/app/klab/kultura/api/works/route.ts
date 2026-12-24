// The works on the wall, and what their artists chose to show next to them.
import { atEdge } from '@/lib/kultura/server/edge'
import { storeReady } from '@/lib/kultura/server/store'
import { ties, wall } from '@/lib/kultura/server/works'

export const dynamic = 'force-dynamic'
export const maxDuration = 30
export const GET = (req: Request) => atEdge(req, 30, async () => (storeReady() ? { works: await wall(), ties: await ties() } : { works: [], ties: [] }))
