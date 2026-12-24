// "Coming soon" next to the pass, until it exists (PASS_DEPLOYED in chain/config.ts)
import { PASS } from '@/lib/lab/chain'

export function MintSoon() {
  return PASS.live ? null : <span className="lab-soon">Coming soon</span>
}
