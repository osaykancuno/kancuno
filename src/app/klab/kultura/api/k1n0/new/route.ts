// The last K1N0 to come to light: who is looking asks every few seconds.
import { atEdge } from '@/lib/kultura/server/edge'
import { kinNew } from '@/lib/kultura/server/kin'

export const dynamic = 'force-dynamic'
export const maxDuration = 30
export const GET = (req: Request) => atEdge(req, 8, kinNew)
