// The pictures of K1N0 and skins: drawn here by the pen, in the colours of the K1N0, with the paint it wears.
import { K1N0, type Colours } from '../lab/onchain'
import { API } from './types'
import { paintKey, type Kin, type Skin } from './kin'
import type { Shot } from './pen'

const kept = new Map<string, Promise<Uint8Array>>()
/** A paint, asked for once; the oldest are let go when there are too many */
export function paint(key: string): Promise<Uint8Array> {
  let p = kept.get(key)
  if (!p) {
    p = fetch(`${API}/paint/${key}`, { signal: AbortSignal.timeout(20_000) }).then(async r => { if (!r.ok) throw new Error('No paint'); return new Uint8Array(await r.arrayBuffer()) })
    p.catch(() => kept.delete(key))
    kept.set(key, p)
    if (kept.size > 500) kept.delete(kept.keys().next().value!)
  }
  return p
}
export type Put = (g: CanvasRenderingContext2D, size: number) => void
async function put(shot: Omit<Shot, 'paint'>, key: string): Promise<Put> {
  const [{ thePen }, p] = await Promise.all([import('./pen').then(async m => { await m.thePen().ready; return m }), key ? paint(key).catch(() => null) : null]) // its clay, until its paint can be read
  return (g, size) => thePen().draw(g, size, { ...shot, paint: p })
}
/** A K1N0 as it is now */
export const drawKin = (k: Kin) => () => put({ c: k.c, look: k.look }, paintKey(k))
/** How a skin is shown: from the front, near; in its own window a little further, so that all of it is in */
const FRONT = '000000000100448a'
export const WHOLE = '0000000001004471'
export const drawSkin = (s: Skin, on?: Colours) => () => put({ c: on ?? sample(s), look: FRONT }, 's' + s.id)
/** The colours a skin is shown in until someone chooses others: always the same for the same skin */
const SAMPLES: Colours[] = [[2, 14, 15, 0], [15, 9, 2, 6], [14, 0, 2, 6], [6, 9, 4, 0], [0, 4, 4, 9], [4, 0, 2, 9], [3, 15, 6, 2], [12, 7, 8, 9], [9, 0, 4, 2], [8, 4, 0, 2], [7, 15, 4, 2], [10, 6, 4, 15]]
export const sample = (s: Skin): Colours => SAMPLES[s.id % SAMPLES.length]
export const ground = (c: Colours) => K1N0[c[0]]
