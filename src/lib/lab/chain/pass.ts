// The K1N0 Pass: the passes a wallet holds, and the reveal.
import { PASS_SUPPLY, type Colours, type Look } from '../onchain'
import { decUint, encDesign, SEL, word } from './codec'
import { PASS } from './config'
import { PASS_FINDER } from './pass-finder'
import { call, callAt, rpc } from './rpc'
import { send, type Eip1193 } from './tx'

/** Where the reveal is: no pass yet, on its way, open, or paused (it was open: some passes have been redeemed).
 *  It is open exactly while KLab lets the redeem contract mint: one signature of the artist, either way */
export type RevealState = 'none' | 'soon' | 'open' | 'paused'
export async function revealState(): Promise<RevealState> {
  const cfg = PASS.config
  if (!cfg) return 'none'
  if (!cfg.redeem) return 'soon'
  if (decUint(await call('0xf847ed48' + word(BigInt(cfg.redeem)))) === BigInt(1)) return 'open' // isExtension
  return decUint(await callAt(cfg.redeem, '0xe231bff0')) > BigInt(0) ? 'paused' : 'soon'
}

/** How many passes `who` holds */
export async function passBalance(who: string): Promise<number> {
  const cfg = PASS.config
  if (!cfg) return 0
  const me = word(BigInt(who))
  return Number(decUint(await callAt(cfg.pass, cfg.is1155 ? '0x00fdd58e' + me + word(cfg.passId1155 ?? 0) : '0x' + SEL.balanceOf + me)))
}

/** The K1N0 Passes `who` holds, ready to reveal (pass numbers; for an ERC-1155 pass, the same id once per pass
 *  held). A drop made on OpenSea has no list of what a wallet holds, and public nodes no longer give the history
 *  of transfers: PassFinder asks for the owner of every pass, thousands in one read (contracts/lens). */
export async function passesOf(who: string): Promise<number[]> {
  const cfg = PASS.config
  if (!cfg) return []
  const me = word(BigInt(who)), total = await passBalance(who)
  if (cfg.is1155) return Array.from({ length: Math.min(total, 50) }, () => cfg.passId1155 ?? 0)
  if (!total) return []
  const find = async (from: number, to: number): Promise<number[]> => {
    try {
      const h = await rpc('eth_call', [{ data: PASS_FINDER + word(BigInt(cfg.pass)) + me + word(from) + word(to) + word(total) }, 'latest'])
      return Array.from({ length: (h.length - 2) / 64 }, (_, i) => Number(decUint(h, i)))
    } catch (e) { // a node that takes no large reads: half at a time
      if (to - from < 500) throw e
      const half = (from + to) >> 1
      return [...await find(from, half), ...await find(half + 1, to)]
    }
  }
  const found: number[] = []
  for (let from = 0; from <= PASS_SUPPLY && found.length < total; from += AT_ONCE) found.push(...await find(from, Math.min(PASS_SUPPLY, from + AT_ONCE - 1)))
  // the wallet holds some and none was found: say so, never "no pass here"
  if (!found.length) throw new Error('The passes could not be read.')
  return found
}
const AT_ONCE = 4_500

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
  // from the rules a drop may set on its transfers (Limit Break's validator)
  '0x42d0e0e4': 'The pass does not let a smart contract wallet (Safe, Coinbase Smart Wallet…) send it yet. It stays yours: write to @OsayKancuno on X.',
}
