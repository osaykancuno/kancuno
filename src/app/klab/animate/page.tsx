import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { AnimationBench } from '@/components/lab/AnimationBench'
import './animate.css'

export const metadata: Metadata = labMeta('Animation Bench', 'Make K1N0 move with motions and effects, pick a speed and export a seamless GIF, video or PNG.', '/animate', 'animate')

export default function Page() {
  return <AnimationBench />
}
