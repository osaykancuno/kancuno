'use client'
// Whether a K1N0 can be revealed yet. The direct mint is closed for good: a K1N0 comes from a
// K1N0 Pass (minted on OpenSea) revealed in the Lab. Until the pass and its redeem contract are
// set in chain/config.ts (PASS_DEPLOYED), every reveal button reads "Coming soon".
import { PASS } from '@/lib/lab/chain'

/** true once the K1N0 Pass exists and can be revealed here */
export function usePassLive() {
  return PASS.live
}

export function MintSoon() {
  return usePassLive() ? null : <span className="lab-soon">Coming soon</span>
}
