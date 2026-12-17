import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import RevealView from '@/components/lab/RevealView'

export const metadata: Metadata = labMeta('Reveal your K1N0', 'Coming soon: a K1N0 Pass from OpenSea becomes the K1N0 you design in THE K.LAB: four colours of your own, a living look, your number. Log in, design it, reveal it: one transaction, gas only.', '/reveal')

export default function RevealPage() {
  return <RevealView />
}
