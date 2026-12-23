// Who holds a K1N0, asked to the contract itself.
import { KLAB, rpc } from '@/lib/lab/chain'
import { readMany } from '@/lib/lab/chain/many'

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
  const held = await readMany(KLAB.address, wallets.map(balanceData))
  wallets.forEach((a, i) => { if (uint(held[i]) > BigInt(0)) found.add(a) })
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
