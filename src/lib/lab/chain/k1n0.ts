// The K1N0 contract: how many there are, who holds what, a K1N0's data, its looks.
import { coloursHex, encodeLook, FIRST_REVEAL, PASS_SUPPLY, toHex, type Colours, type Look } from '../onchain'
import { decBytes, decString, decUint, encUint, left, SEL, TRANSFER, word } from './codec'
import { KLAB } from './config'
import { readMany } from './many'
import { call } from './rpc'
import { send, waitTx, type Eip1193 } from './tx'

/** How many K1N0 there are, #0 included */
export const supply = async (): Promise<number> => Number(decUint(await call('0x' + SEL.totalSupply)))
/** false when these colours are free, else the number of the K1N0 that has them (#0 included) */
export async function coloursTaken(c: Colours): Promise<number | false> {
  const h = await call('0x' + SEL.coloursTaken + left(coloursHex(c)))
  return decUint(h, 0) === BigInt(1) ? Number(decUint(h, 1)) : false
}
/** The numbers in use, #0 included, from the contract's map of them (one call) */
async function usedNumbers(): Promise<Set<number>> {
  const h = (await call('0x' + SEL.usedMap)).slice(2), used = new Set([0]) // #0 came with the contract
  // a uint256[] of about 33 words (8,363 bits): never trust a bigger length from an RPC
  const words = Math.min(Number(BigInt('0x' + h.slice(64, 128))), 40)
  for (let i = 0; i < words; i++) {
    const w = BigInt('0x' + h.slice(128 + i * 64, 192 + i * 64))
    if (w) for (let b = 0; b < 256; b++) if ((w >> BigInt(b)) & BigInt(1)) used.add(i * 256 + b)
  }
  return used
}
/** The numbers a pass can still become */
export async function freeNumbers(): Promise<number[]> {
  const used = await usedNumbers()
  return Array.from({ length: PASS_SUPPLY }, (_, i) => FIRST_REVEAL + i).filter(id => !used.has(id))
}
/** Whether K1N0 #id exists (no revert data needed) */
export const isMinted = async (id: number): Promise<boolean> => (await usedNumbers()).has(id)

/** The K1N0 held by `who`: balanceOf says how many, then ownerOf over the minted numbers,
 *  hundreds in one call, stopping as soon as all of them are found. */
export async function ownedBy(who: string, onFound?: (ids: number[]) => void): Promise<number[]> {
  const me = who.toLowerCase()
  const total = Number(decUint(await call('0x' + SEL.balanceOf + word(BigInt(me)))))
  if (!total) return []
  const ids = [...await usedNumbers()]
  const found: number[] = []
  let step = 300
  for (let i = 0; i < ids.length && found.length < total; i += step) {
    let batch = ids.slice(i, i + step)
    // every number in the map is minted, so ownerOf never reverts here: any error is the network,
    // and it must surface rather than silently drop a piece
    let owners = step > 8 ? await readMany(KLAB.address, batch.map(id => encUint(SEL.ownerOf, id))).catch(() => null) : null
    if (!owners) { // a node that takes no large reads: a few at a time
      step = 8; batch = batch.slice(0, step)
      owners = await Promise.all(batch.map(id => call(encUint(SEL.ownerOf, id))))
    }
    owners.forEach((o, j) => { if (o.length >= 66 && '0x' + o.slice(-40).toLowerCase() === me) found.push(batch[j]) })
    onFound?.([...found])
  }
  return found
}

/** KLab.dataOf: colours (4) · look (8) · looks (2) · title — what the image and the 3D piece draw */
export async function dataOf(id: number): Promise<string> {
  return toHex(decBytes(await call(encUint(SEL.dataOf, id))))
}
export async function ownerOf(id: number): Promise<string> {
  return '0x' + (await call(encUint(SEL.ownerOf, id))).slice(26)
}
export async function tokenMeta(id: number): Promise<{ name: string; description: string; image: string; attributes: { trait_type: string; value: string | number }[] }> {
  const uri = decString(await call(encUint(SEL.tokenURI, id)))
  const b64 = uri.slice(uri.indexOf(',') + 1)
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0))))
}
export interface LookEntry { n: number; look: string; by: string; time: number }
const HISTORY_SHOWN = 40
/** The latest looks of a K1N0 (up to HISTORY_SHOWN), oldest first: the look, who set it, when.
 * Read a few at a time so public RPCs are not flooded; `n` is the look's number in its whole story. */
export async function lookHistory(id: number): Promise<LookEntry[]> {
  const count = Number(decUint(await call(encUint(SEL.looksCount, id))))
  const first = Math.max(1, count - HISTORY_SHOWN + 1)
  const rows: LookEntry[] = []
  for (let n = first; n <= count; n += 8) {
    const batch = Array.from({ length: Math.min(8, count - n + 1) }, (_, i) => n + i)
    rows.push(...(await Promise.all(batch.map(v =>
      call('0x' + SEL.lookAt + word(id) + word(v)).then(h => ({
        n: v,
        look: '0x' + h.slice(2, 18),
        by: '0x' + h.slice(2 + 64 + 24, 2 + 128),
        time: Number(decUint(h, 2)),
      }))))))
  }
  return rows
}
/** How many looks in all (the last row's number) */
export const looksTotal = (h: LookEntry[]) => (h.length ? h[h.length - 1].n : 0)
/** May this address change the look of K1N0 #id? (the holder, or an app the holder made a look operator) */
export async function canSetLook(id: number, who: string): Promise<boolean> {
  const o = (await ownerOf(id)).toLowerCase()
  if (o === who.toLowerCase()) return true
  const op = await call('0x' + SEL.isLookOperator + word(BigInt(o)) + word(BigInt(who)))
  return decUint(op) === BigInt(1)
}

export const sendLook = (w: Eip1193, from: string, id: number, look: Look) =>
  send(w, { from, to: KLAB.address, data: '0x' + SEL.setLook + word(id) + left(encodeLook(look)) })

// Waits for the transaction; returns the new token id
export async function waitMinted(hash: string, signal?: AbortSignal): Promise<number> {
  const r = await waitTx(hash, signal)
  // the mint's own Transfer: from the K1N0 contract, from the zero address
  const log = r.logs.find(l => l.address.toLowerCase() === KLAB.address && l.topics[0] === TRANSFER && BigInt(l.topics[1] ?? '0x1') === BigInt(0))
  if (!log) throw new Error('Minted, but the token id was not found.')
  return Number(BigInt(log.topics[3]))
}
