import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import KMotion from '@/components/lab/KMotion'
import './animate.css'

export const metadata: Metadata = labMeta('K Motion', 'Make K1N0 move: motions and effects in a seamless loop, saved as a GIF or a video, or blocks that make way for your finger, recorded as a clip.', '/animate', 'animate')

export default function Page() {
  return <KMotion />
}
