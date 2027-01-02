import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import KMotion from '@/components/lab/KMotion'
import './animate.css'

export const metadata: Metadata = labMeta('K Motion', 'Make K1N0 move: motions and effects in a seamless loop, saved as a GIF or a video, blocks that make way for your finger or dance to your own track, or eight kinds of glitch to pick from and save.', '/animate', 'animate')

export default function Page() {
  return <KMotion />
}
