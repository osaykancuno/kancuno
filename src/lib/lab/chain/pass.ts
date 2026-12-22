// The K1N0 Pass: the passes a wallet holds, and the reveal.
import type { Colours, Look } from '../onchain'
import { decUint, encDesign, encUint, SEL, TRANSFER, word } from './codec'
import { PASS } from './config'
import { callAt, rpc } from './rpc'
import { send, type Eip1193 } from './tx'

/** The K1N0 Passes `who` holds, ready to reveal (pass numbers; for an ERC-1155 pass, the same id
 *  once per pass held). An ERC-721 drop has no list of a holder's tokens: tokensOfOwner when the
 *  contract has it, else the pass's Transfer logs to `who`, each checked with ownerOf. */
export async function passesOf(who: string): Promise<number[]> {
  const cfg = PASS.config
  if (!cfg) return []
  const me = who.toLowerCase()
  if (cfg.is1155) {
    const id = cfg.passId1155 ?? 0
    const n = Number(decUint(await callAt(cfg.pass, '0x00fdd58e' + word(BigInt(me)) + word(id))))
    return Array.from({ length: Math.min(n, 50) }, () => id)
  }
  const total = Number(decUint(await callAt(cfg.pass, '0x' + SEL.balanceOf + word(BigInt(me)))))
  if (!total) return []
  try {
    const h = (await callAt(cfg.pass, '0x8462151c' + word(BigInt(me)))).slice(2) // ERC721AQueryable
    const n = Number(BigInt('0x' + h.slice(64, 128)))
    if (n === total) return Array.from({ length: n }, (_, i) => Number(BigInt('0x' + h.slice(128 + i * 64, 192 + i * 64))))
  } catch { /* not queryable: read the logs */ }
  const latest = Number(BigInt(await rpc<string>('eth_blockNumber', [])))
  const seen = new Set<number>()
  const STEP = 40_000 // public RPCs limit the block range of one log query
  for (let from = cfg.fromBlock; from <= latest; from += STEP) {
    const logs = await rpc<{ topics: string[] }[]>('eth_getLogs', [{
      address: cfg.pass, topics: [TRANSFER, null, '0x' + word(BigInt(me))],
      fromBlock: '0x' + from.toString(16), toBlock: '0x' + Math.min(latest, from + STEP - 1).toString(16),
    }])
    logs.forEach(l => { if (l.topics[3]) seen.add(Number(BigInt(l.topics[3]))) })
  }
  const mine: number[] = []
  for (const id of seen) {
    const o = await callAt(cfg.pass, encUint(SEL.ownerOf, id)).catch(() => '')
    if (o.length >= 66 && '0x' + o.slice(-40).toLowerCase() === me) mine.push(id)
  }
  return mine.sort((a, b) => a - b)
}

/** Reveal: send pass #passId to the redeem contract with the design; K1N0 #id comes back in the
 *  same transaction (or nothing happens and the pass stays). */
export function sendReveal(w: Eip1193, from: string, passId: number, c: Colours, title: string, look: Look, id: number) {
  const cfg = PASS.config
  if (!cfg) throw Object.assign(new Error('The K1N0 Pass is not out yet.'), { explained: true })
  const design = encDesign(c, title, look, id)
  const bytes = word(design.length / 2) + design
  const data = cfg.is1155
    ? '0xf242432a' + word(BigInt(from)) + word(BigInt(cfg.redeem)) + word(passId) + word(1) + word(160) + bytes
    : '0xb88d4fde' + word(BigInt(from)) + word(BigInt(cfg.redeem)) + word(passId) + word(128) + bytes
  return send(w, { from, to: cfg.pass, data }, REVEAL_ERRORS)
}
const REVEAL_ERRORS: Record<string, string> = {
  '0xea8e4eb5': 'The reveal is not open yet. Keep your pass: it will work as soon as it opens.',
  '0x30f8b362': 'This is not a K1N0 Pass.',
  '0x41b77e37': 'One pass at a time: each pass becomes one K1N0.',
}
