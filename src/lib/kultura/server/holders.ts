// Who holds a K1N0, asked to the contract itself.
import { KLAB, rpc } from '@/lib/lab/chain'

const MULTICALL = '0xca11bde05977b3631167028862be2a173976ca11' // Multicall3: many reads in one call
const w = (n: number | bigint) => BigInt(n).toString(16).padStart(64, '0')
const balanceData = (who: string) => '70a08231' + who.slice(2).padStart(64, '0')
const uint = (h: string) => { if (!/^0x[0-9a-f]{64}$/i.test(h)) throw new Error('No answer from the contract'); return BigInt(h) }

/** True when this wallet holds at least one K1N0 now. An error is an error: it never means "no" */
export const holds = async (who: string) => uint(await rpc('eth_call', [{ to: KLAB.address, data: '0x' + balanceData(who) }, 'latest'])) > BigInt(0)

export async function holdersAmong(wallets: string[]): Promise<Set<string>> {
  const found = new Set<string>()
  if (wallets.length <= 4) {
    await Promise.all(wallets.map(async a => { if (await holds(a)) found.add(a) }))
    return found
  }
  for (let i = 0; i < wallets.length; i += 300) {
    const part = wallets.slice(i, i + 300), n = part.length
    // aggregate3((address target, bool allowFailure, bytes callData)[])
    const data = '0x82ad56cb' + w(32) + w(n) + part.map((_, k) => w(n * 32 + k * 192)).join('') +
      part.map(a => KLAB.address.slice(2).padStart(64, '0') + w(0) + w(96) + w(36) + balanceData(a).padEnd(128, '0')).join('')
    const h = (await rpc('eth_call', [{ to: MULTICALL, data }, 'latest'])).slice(2)
    const at = (word: number) => BigInt('0x' + (h.slice(word * 64, word * 64 + 64) || 'x'))
    if (Number(at(1)) !== n) throw new Error('No answer from the contract')
    part.forEach((a, k) => {
      const e = 2 + Number(at(2 + k)) / 32 // success · where the bytes are · their length · the balance
      if (at(e) !== BigInt(1) || Number(at(e + 2)) !== 32) throw new Error('No answer from the contract')
      if (at(e + 3) > BigInt(0)) found.add(a)
    })
  }
  return found
}

let keeper: { at: number; who: string } | null = null
/** The wallet that looks after the room: the owner of the K1N0 contract */
export async function keeperWallet(): Promise<string> {
  if (!keeper || Date.now() - keeper.at > 600_000) {
    const h = await rpc('eth_call', [{ to: KLAB.address, data: '0x8da5cb5b' }, 'latest'])
    uint(h)
    keeper = { at: Date.now(), who: '0x' + h.slice(-40).toLowerCase() }
  }
  return keeper.who
}
