import type { Metadata } from 'next'
import { labMeta, soonMeta } from '@/lib/lab/meta'
import { ONCHAIN, PASS } from '@/lib/lab/chain'
import ComingSoon from '@/components/lab/ComingSoon'
import { Gate } from '@/components/lab/Door'
import PassFaq from '@/components/lab/PassFaq'
import RevealView from '@/components/lab/RevealView'
import '../holders.css'

export const metadata: Metadata = !ONCHAIN.open ? soonMeta() : labMeta('K1N0 Pass', `${PASS.live ? 'Two steps: get' : 'Coming soon, in two steps: get'} a K1N0 Pass on OpenSea, then reveal it here. It becomes the K1N0 you design in THE K.LAB: four colours of your own, a living look, your number.`, '/reveal', 'reveal')

export default function RevealPage() {
  return ONCHAIN.open ? <><Gate need="pass"><RevealView /></Gate><PassFaq /></> : <ComingSoon />
}
