import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import HoldersView from '@/components/lab/HoldersView'
import '../holders.css'

export const metadata: Metadata = labMeta('My K1N0', 'For K1N0 holders: log in with your wallet, find your pieces and change their look on-chain: an effect for each colour, a motion, a finish, the speed and the 3D view, for the gas only.', '/mine', 'mine')

export default function HoldersPage() {
  return <HoldersView />
}
