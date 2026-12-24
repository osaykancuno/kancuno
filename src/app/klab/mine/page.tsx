import type { Metadata } from 'next'
import { labMeta, soonMeta } from '@/lib/lab/meta'
import { ONCHAIN } from '@/lib/lab/chain'
import ComingSoon from '@/components/lab/ComingSoon'
import { Gate } from '@/components/lab/Door'
import HoldersView from '@/components/lab/HoldersView'
import '../holders.css'

// behind the door: a page for its holders, not for search engines
export const metadata: Metadata = !ONCHAIN.open ? soonMeta() : { robots: { index: false }, ...labMeta('My K1N0', 'For K1N0 holders: log in with your wallet, find your pieces and change their look on-chain: an effect for each colour, a motion, a finish, the speed and the 3D view, for the gas only.', '/mine', 'mine') }

export default function HoldersPage() {
  return ONCHAIN.open ? <Gate need="holder"><HoldersView /></Gate> : <ComingSoon />
}
