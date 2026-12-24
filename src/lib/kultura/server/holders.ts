// Who has a place here, asked to the contracts themselves: who holds a K1N0, and the artists THE K.LAB approved for
// K PAINT, who work here with or without one.
import { KLAB, KPAINT, rpc } from '@/lib/lab/chain'
import { readMany } from '@/lib/lab/chain/many'

const balanceData = (who: string) => '70a08231' + who.slice(2).padStart(64, '0')
const uint = (h: string) => { if (!/^0x[0-9a-f]{64}$/i.test(h)) throw new Error('No answer from the contract'); return BigInt(h) }

/** True when this wallet holds at least one K1N0 now. An error is an error: it never means "no" */
const holds = async (who: string) => uint(await rpc('eth_call', [{ to: KLAB.address, data: '0x' + balanceData(who) }, 'latest'])) > BigInt(0)
const artistData = (who: string) => '6b2f65b0' + who.slice(2).padStart(64, '0')
export const approved = async (who: string) => KPAINT.live && uint(await rpc('eth_call', [{ to: KPAINT.address, data: '0x' + artistData(who) }, 'latest'])) > BigInt(0)
export const hasPlace = async (who: string) => await holds(who) || await approved(who)

export async function placesAmong(wallets: string[]): Promise<Set<string>> {
  const found = new Set<string>()
  if (wallets.length <= 4) {
    await Promise.all(wallets.map(async a => { if (await hasPlace(a)) found.add(a) }))
    return found
  }
  const held = await readMany(KLAB.address, wallets.map(balanceData))
  wallets.forEach((a, i) => { if (uint(held[i]) > BigInt(0)) found.add(a) })
  const rest = KPAINT.live ? wallets.filter(a => !found.has(a)) : []
  if (rest.length) (await readMany(KPAINT.address, rest.map(artistData))).forEach((h, i) => { if (uint(h) > BigInt(0)) found.add(rest[i]) })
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
