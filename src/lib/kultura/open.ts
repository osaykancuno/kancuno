import { KPAINT } from '@/lib/lab/chain/config'
import { LAUNCH } from '@/lib/lab/launch'

// KULTURA has a switch of its own: once open everyone can look, whatever happens to the on-chain side. Until
// then the page is its announcement. It opens with the
// reveal, when there are people who hold a K1N0 (LAUNCH.open); NEXT_PUBLIC_KULTURA=1 opens it for a rehearsal.
export const KULTURA = {
  get open(): boolean { return process.env.NEXT_PUBLIC_KULTURA === '1' || LAUNCH.open },
  /** what it is, for the pages that name it. Until it opens they say what it will be, never its rules (user, 2026-12-24) */
  get what(): string { return this.open ? `a living gallery in 3D for every K1N0 someone has revealed${KPAINT.live ? ', the skins artists draw for them' : ''} and the art of the people who hold one` : 'a living gallery in 3D for K1N0 and the art of the people who hold one' },
}
