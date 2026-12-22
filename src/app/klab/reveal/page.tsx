import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { PASS } from '@/lib/lab/chain'
import RevealView from '@/components/lab/RevealView'
import '../holders.css'

export const metadata: Metadata = labMeta('K1N0 Pass', `${PASS.live ? 'Two steps: get' : 'Coming soon, in two steps: get'} a K1N0 Pass on OpenSea, then reveal it here. It becomes the K1N0 you design in THE K.LAB: four colours of your own, a living look, your number.`, '/reveal', 'reveal')

export default function RevealPage() {
  return <RevealView />
}
