// Many reads in one call: Multicall3, the same contract at the same address on every network we use.
import { word } from './codec'
import { rpc } from './rpc'

const MULTICALL = '0xca11bde05977b3631167028862be2a173976ca11'
const AT_ONCE = 300
/** What `to` answers to each of these reads, each of them one 32-byte word (a balance, an owner). All of them or an error */
export async function readMany(to: string, reads: string[]): Promise<string[]> {
  const out: string[] = []
  for (let i = 0; i < reads.length; i += AT_ONCE) {
    const part = reads.slice(i, i + AT_ONCE).map(x => x.replace(/^0x/, '')), n = part.length
    // aggregate3((address target, bool allowFailure, bytes callData)[]): every read here is 36 bytes, a selector and a word
    const data = '0x82ad56cb' + word(32) + word(n) + part.map((_, k) => word(n * 32 + k * 192)).join('') +
      part.map(x => to.slice(2).padStart(64, '0') + word(0) + word(96) + word(36) + x.padEnd(128, '0')).join('')
    const h = (await rpc('eth_call', [{ to: MULTICALL, data }, 'latest'])).slice(2)
    const at = (k: number) => { const x = h.slice(k * 64, k * 64 + 64); if (x.length !== 64) throw new Error('No answer from the contract'); return x }
    if (BigInt('0x' + at(1)) !== BigInt(n)) throw new Error('No answer from the contract')
    for (let k = 0; k < n; k++) {
      const e = 2 + Number(BigInt('0x' + at(2 + k))) / 32 // success · where the bytes are · their length · the word
      if (BigInt('0x' + at(e)) !== BigInt(1) || BigInt('0x' + at(e + 2)) !== BigInt(32)) throw new Error('No answer from the contract')
      out.push('0x' + at(e + 3))
    }
  }
  return out
}
