// Putting a skin on a K1N0, the same in K Canvas and in KULTURA: an open skin for the gas only, an edition by paying
// its price once, after which that K1N0 wears it again for the gas only.
import { editionOf, ensureChain, sendApplySkin, skinSale, waitTx, type Eip1193 } from './chain'

const plain = (m: string) => Object.assign(new Error(m), { explained: true })
interface Wear {
  provider: Eip1193; from: string
  id: number; skin: { id: number; name: string }
  tip?: bigint
  /** what is happening, and the transaction once there is one */
  say(text: string, hash?: string): void
  signal?: AbortSignal
}
/** Done when it is on-chain; true when an edition was bought */
export async function wearSkin({ provider, from, id, skin, tip = BigInt(0), say, signal }: Wear): Promise<boolean> {
  await ensureChain(provider)
  // as it is now: the artist may have lowered the price, others may have taken the last edition
  const [sale, held] = await Promise.all([skinSale(skin.id), editionOf(id, skin.id)])
  const buying = sale.editions > 0 && !held
  if (buying && sale.sold >= sale.editions) throw plain('Every edition of this skin is taken.')
  say('Confirm in your wallet…')
  const hash = await sendApplySkin(provider, from, id, skin.id, buying ? sale.price : BigInt(0), tip)
  say(`K1N0 #${id} puts on “${skin.name}”…`, hash)
  await waitTx(hash, signal)
  return buying
}
