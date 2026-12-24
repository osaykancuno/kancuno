import { LAUNCH } from '@/lib/lab/launch'

// KULTURA has a switch of its own: once open everyone can look, whatever happens to the on-chain side. Until
// then the page is its announcement. It opens with the
// reveal, when there are people who hold a K1N0 (LAUNCH.open); NEXT_PUBLIC_KULTURA=1 opens it for a rehearsal.
export const KULTURA = {
  get open(): boolean { return process.env.NEXT_PUBLIC_KULTURA === '1' || LAUNCH.open },
}
