import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import TouchField from '@/components/lab/TouchField'
import './touch.css'

export const metadata: Metadata = labMeta('Touch Field', 'Move your pointer over K1N0 in 3D and the blocks make way. Push, lift, pull or ripple. Record a clip.', '/touch', 'touch')

export default function TouchPage() {
  return <TouchField />
}
