// Every K1N0 there is, the newest first.
import { atEdge } from '@/lib/kultura/server/edge'
import { kinList } from '@/lib/kultura/server/kin'

export const dynamic = 'force-dynamic'
export const maxDuration = 30
export const GET = (req: Request) => atEdge(req, 60, async () => ({ kin: await kinList() }))
