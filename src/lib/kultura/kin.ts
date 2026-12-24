// The K1N0 and the skins of KULTURA, as the server sends them and the page reads them: short rows, because there
// can be 8,363 of them.
import type { Colours } from '../lab/onchain'

/** number · colours (8 hex) · look (16 hex) · title · revealed (seconds) · the skin it wears (0: none) · when it was
 *  painted by hand (0: it was not) */
export type KinRow = [id: number, colours: string, look: string, title: string, born: number, skin: number, hand: number]
/** number · name · its artist's address · price (wei, as text) · editions (0: open) · editions taken */
export type SkinRow = [id: number, name: string, artist: string, price: string, editions: number, sold: number]
/** An artist who shows what else is theirs: the key of their card, their wallet, the K1N0 they hold */
export interface Tie { key: string; name: string; x: string; wallet: string; kin: number[] }

export interface Kin { id: number; c: Colours; look: string; title: string; born: number; skin: number; hand: number }
export interface Skin { id: number; name: string; artist: string; price: bigint; editions: number; sold: number }

const HEX = (n: number) => new RegExp(`^[0-9a-f]{${n}}$`)
export const kinOf = ([id, c, look, title, born, skin, hand]: KinRow): Kin | null =>
  HEX(8).test(c) && HEX(16).test(look) ? { id, c: [0, 2, 4, 6].map(i => parseInt(c.slice(i, i + 2), 16) & 15) as Colours, look, title, born, skin, hand } : null
export const skinOf = ([id, name, artist, price, editions, sold]: SkinRow): Skin => ({ id, name, artist, price: BigInt(price), editions, sold })

/** Where a paint is read (density, 2 bytes, then its runs): a skin's never changes, a K1N0's own is a new address each time */
export const paintKey = (k: Kin) => (k.skin ? `s${k.skin}` : k.hand ? `k${k.id}-${k.hand}` : '')
export const soldOut = (s: Skin) => s.editions > 0 && s.sold >= s.editions
