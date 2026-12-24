// K PAINT (KLabPaint): paint on a K1N0, skins, editions and an artist's earnings.
import { decBytes, decUint, encBytes, encUint, utf, word } from './codec'
import { KPAINT } from './config'
import { kcall, rpc } from './rpc'
import { send, type Eip1193 } from './tx'

const PAINT_ERRORS: Record<string, string> = {
  '0x7623fb52': 'Only the holder of this K1N0 (or an app they chose) can paint it.',
  '0x8aa0e18c': 'This paint is too detailed to save on-chain. Simplify it a little and try again.',
  '0x87b6ba54': 'The paint could not be prepared. Reload the page and try again.',
  '0xbad1e8f8': 'Nothing painted yet: the K1N0 stays its clay.',
  '0x79d93f49': 'This K1N0 does not exist.',
  '0x6bebaa53': 'Only artists approved by THE K.LAB can publish skins, each their own.',
  '0x54a54615': 'A skin is 35 to 300 px per block face.',
  '0x153736cd': 'A skin name uses letters, digits, spaces and - _ . \' ! # (48 at most).',
  '0x305d5a1a': 'This skin is not finished yet.',
  '0x34498c95': 'This skin is already finished: it never changes.',
  '0xd5a28dc7': 'This skin does not exist.',
  '0x52df9fe5': 'Every edition of this skin is taken.',
  '0xf7760f25': 'The price of this skin changed. Look again and try again.',
  '0x05d1bb75': 'An open skin has no price: set editions to give it one.',
  '0xd0d04f60': 'Nothing to withdraw yet.',
  '0x81063e51': 'The ETH could not be sent to this address.',
}
/** KLabPaint.paint(id, data, image): the paint's runs and its image (src/lib/lab/paint) */
export function sendPaint(w: Eip1193, from: string, id: number, data: Uint8Array, image: Uint8Array) {
  const a = encBytes(data)
  return send(w, { from, to: KPAINT.address, data: '0xaefe77dd' + word(id) + word(96) + word(96 + a.length / 2) + a + encBytes(image) }, PAINT_ERRORS)
}
/** KLabPaint.clear(id): back to the clay */
export const sendClear = (w: Eip1193, from: string, id: number) =>
  send(w, { from, to: KPAINT.address, data: '0xc0fe1af8' + word(id) }, PAINT_ERRORS)
/** KLabPaint.startSkin(name, density): returns the hash; the skin's id is in its SkinStarted log (skinStarted) */
export function sendStartSkin(w: Eip1193, from: string, name: string, density: number) {
  const t = utf(name)
  return send(w, { from, to: KPAINT.address, data: '0xae9c0d83' + word(64) + word(density) + word(t.length / 2) + t.padEnd(Math.ceil(t.length / 64) * 64, '0') }, PAINT_ERRORS)
}
const SKIN_STARTED = '0xad91e9ab158ef175c3741b25cd5ceaa543acbd19a04cc7bb6fd8be8bf5c33c2c'
/** The id of the skin a mined startSkin created */
export function skinStarted(r: { logs: { address: string; topics: string[] }[] }): number {
  const log = r.logs.find(l => l.address.toLowerCase() === KPAINT.address && l.topics[0] === SKIN_STARTED)
  if (!log) throw Object.assign(new Error('The skin was started, but its number was not found. Reload the page to go on.'), { explained: true })
  return Number(BigInt(log.topics[1]))
}
/** KLabPaint.addToSkin(skin, part): up to 24,000 bytes, in order */
export const sendAddToSkin = (w: Eip1193, from: string, skin: number, part: Uint8Array) =>
  send(w, { from, to: KPAINT.address, data: '0xa28a5fed' + word(skin) + word(64) + encBytes(part) }, PAINT_ERRORS)
/** KLabPaint.finishSkin(skin, image, price, editions): from then on the skin never changes and anyone can
 *  apply it; editions 0 = an open skin (price 0), else at most `editions` K1N0, each paying `price` once */
export const sendFinishSkin = (w: Eip1193, from: string, skin: number, image: Uint8Array, price: bigint, editions: number) =>
  send(w, { from, to: KPAINT.address, data: '0x7708ad88' + word(skin) + word(128) + word(price) + word(editions) + encBytes(image) }, PAINT_ERRORS)
/** KLabPaint.applySkin(id, skin, tip): sends exactly `price` (an edition this K1N0 holds none of yet, as
 *  last read; a changed price makes it fail, never charge more) plus the tip, all of it to the artist */
export function sendApplySkin(w: Eip1193, from: string, id: number, skin: number, price = BigInt(0), tip = BigInt(0)) {
  const value = price + tip
  return send(w, { from, to: KPAINT.address, data: '0xb530412c' + word(id) + word(skin) + word(tip), ...(value > BigInt(0) ? { value: '0x' + value.toString(16) } : {}) }, PAINT_ERRORS)
}
/** KLabPaint.withdraw(to): the caller's tips and editions, sent to `to` */
export const sendWithdraw = (w: Eip1193, from: string, to = from) =>
  send(w, { from, to: KPAINT.address, data: '0x51cff8d9' + word(BigInt(to)) }, PAINT_ERRORS)

/** An approved artist may publish skins */
export async function isArtist(who: string): Promise<boolean> {
  return decUint(await kcall('0x6b2f65b0' + word(BigInt(who)))) !== BigInt(0)
}
export interface SkinInfo { id: number; artist: string; name: string; density: number; finished: boolean; bytes: number }
export async function skinInfo(id: number): Promise<SkinInfo> {
  const h = await kcall('0x6989dbcc' + word(id))
  const s = h.slice(2), at = (i: number) => s.slice(i * 64, i * 64 + 64)
  const off = Number(BigInt('0x' + at(1))) * 2
  const len = Number(BigInt('0x' + s.slice(off, off + 64)))
  const name = new TextDecoder().decode(Uint8Array.from(s.slice(off + 64, off + 64 + len * 2).match(/.{2}/g) ?? [], x => parseInt(x, 16)))
  return { id, artist: '0x' + at(0).slice(24), name, density: Number(BigInt('0x' + at(2))), finished: BigInt('0x' + at(3)) !== BigInt(0), bytes: Number(BigInt('0x' + at(4))) }
}
/** Every skin, newest first (unfinished ones included: the caller filters) */
export async function listSkins(): Promise<SkinInfo[]> {
  const n = Number(decUint(await kcall('0x78041043')))
  const out: SkinInfo[] = []
  for (let id = n; id >= 1; id -= 8) {
    const ids = Array.from({ length: Math.min(8, id) }, (_, k) => id - k)
    out.push(...(await Promise.all(ids.map(skinInfo))))
  }
  return out
}
export type SkinForSale = SkinInfo & { price: bigint; editions: number; sold: number }
/** The finished skins of one artist, newest first, with their price and editions */
export async function skinsBy(artist: string): Promise<SkinForSale[]> {
  const mine = (await listSkins()).filter(s => s.finished && s.artist.toLowerCase() === artist.toLowerCase())
  return Promise.all(mine.map(async s => ({ ...s, ...(await skinSale(s.id)) })))
}
/** What K1N0 #id wears: its paint (density and runs), the skin it comes from (0: painted by hand) and who
 *  put it on; null for the clay */
export async function paintOf(id: number): Promise<{ density: number; data: Uint8Array; skin: number; by: string } | null> {
  const h = await kcall('0x0a6e46f1' + word(id))
  const density = Number(decUint(h, 0))
  if (!density) return null
  // the bytes are the second value: read them from their own offset
  const s = h.slice(2), off = Number(decUint(h, 1)) * 2, len = Number(BigInt('0x' + s.slice(off, off + 64)))
  return { density, data: Uint8Array.from(s.slice(off + 64, off + 64 + len * 2).match(/.{2}/g) ?? [], x => parseInt(x, 16)), skin: Number(decUint(h, 2)), by: '0x' + s.slice(3 * 64 + 24, 4 * 64) }
}
/** The same in words: the skin, its artist and the edition this K1N0 holds (0 for an open skin) */
export interface Worn { skin: number; name: string; artist: string; edition: number; editions: number }
export async function wornSkin(id: number, skin: number): Promise<Worn> {
  const [s, sale, edition] = await Promise.all([skinInfo(skin), skinSale(skin), editionOf(id, skin)])
  return { skin, name: s.name, artist: s.artist, edition, editions: sale.editions }
}
/** An edition skin's price (wei), size and editions taken: editions 0 for an open skin */
export async function skinSale(id: number): Promise<{ price: bigint; editions: number; sold: number }> {
  const h = await kcall('0xb05f9445' + word(id))
  return { price: decUint(h, 0), editions: Number(decUint(h, 1)), sold: Number(decUint(h, 2)) }
}
/** The edition of a skin K1N0 #id holds (0: none) */
export async function editionOf(id: number, skin: number): Promise<number> {
  return Number(decUint(await kcall('0x87dcb8bc' + word(id) + word(skin))))
}
/** ETH waiting for an artist (wei) */
export async function earningsOf(who: string): Promise<bigint> {
  return decUint(await kcall('0x543fd313' + word(BigInt(who))))
}
/** THE K.LAB's share of an edition's price, in basis points */
export async function houseFee(): Promise<number> {
  return Number(decUint(await kcall('0xddca3f43')))
}
/** A skin's runs (KLabPaint's format, at its density) */
export async function skinData(id: number): Promise<Uint8Array> {
  return decBytes(await kcall('0x02dd5672' + word(id)))
}
/** Whether K1N0 #id has K PAINT on-chain (its own paint or a skin) */
export async function isPainted(id: number): Promise<boolean> {
  return decUint(await rpc('eth_call', [{ to: KPAINT.address, data: encUint('0a6e46f1', id) }, 'latest'])) !== BigInt(0)
}
