import type { Shape } from './room'

// What the page needs to know about the room before three.js is here.
/** The shapes the announcement goes through (a type only: three.js stays out of the page's first load) */
export const SHAPES_SOON: Shape[] = ['k1n0', 'globe', 'wall']

/** How many works the room shows at once: as many as a device can keep in its graphics memory. Shuffle brings others */
export const ROOM_FOR = { phone: 240, wide: 480 } as const
export function sample<T>(all: T[], most: number, round: number): T[] {
  if (all.length <= most) return all
  if (!round) return all.slice(0, most) // the newest first
  const a = [...all]
  for (let i = 0; i < most; i++) { const j = i + Math.floor(Math.random() * (a.length - i));[a[i], a[j]] = [a[j], a[i]] }
  return a.slice(0, most)
}
