// The skins of THE K.LAB's artists.
import { atEdge } from '@/lib/kultura/server/edge'
import { skinList } from '@/lib/kultura/server/kin'

export const dynamic = 'force-dynamic'
export const maxDuration = 30
export const GET = (req: Request) => atEdge(req, 60, async () => ({ skins: await skinList() }))
