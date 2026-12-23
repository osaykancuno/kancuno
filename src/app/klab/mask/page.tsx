import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import MaskView from '@/components/lab/MaskView'
import './mask.css'

export const metadata: Metadata = labMeta('K MASK', 'Put on K1N0: open your front camera and wear the mask, live and in 3D. One tap for another colour and style, one more to share it. Nothing leaves your phone.', '/mask', 'mask')

export default function MaskPage() {
  return <MaskView />
}
