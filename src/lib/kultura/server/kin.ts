// Every K1N0 and every skin, read from their contracts. A K1N0's number, colours, title and day never change; its
// look, its paint and its holder do. All of them are read again after a minute, and in between only the new ones, so
// that who is looking sees a K1N0 come to light seconds after its reveal. What this reads is kept in the memory of
// the server for a moment, and the edge keeps the answers: a crowd costs one reading.
import { KLAB, KPAINT, listSkins, paintOf, skinData, skinSale, type SkinInfo } from '@/lib/lab/chain'
import { decUint, SEL, word } from '@/lib/lab/chain/codec'
import { call, rpc } from '@/lib/lab/chain/rpc'
import { KIN_READER } from '../kin-reader'
import type { KinRow, SkinRow } from '../kin'
import { db, storeReady } from './store'

interface Row { id: number; holder: string; colours: string; look: string; looks: number; born: number; when: number; skin: number; density: number; title: string }
/** Only what the contracts let in a title or a name, whatever a node answers */
const text = (t: string, max: number) => t.replace(/[^A-Za-z0-9 _.'!#-]/g, '').slice(0, max)
const AT_ONCE = 6, ALL_FOR = 60_000, NEW_FOR = 7_000
const WORDS = 33 // 8,363 numbers, 256 to a word

let known = new Map<number, Row>(), allAt = 0, newAt = 0
let reading: Promise<void> | null = null, quietUntil = 0 // the network did not answer: what is known, for a moment

/** Which numbers are in use: a word of 256 at a time */
async function used(): Promise<bigint[]> {
  const h = await call('0x' + SEL.usedMap), n = Number(decUint(h, 1))
  if (n < 1 || n > WORDS + 7) throw new Error('The list of numbers could not be read.')
  const words = Array.from({ length: n }, (_, i) => decUint(h, 2 + i))
  words[0] |= BigInt(1) // #0 came with the contract
  return words
}
/** Up to 256 K1N0 in one read (contracts/lens/KinReader.sol) */
export async function page(base: number, mask: bigint): Promise<Row[]> {
  const h = await rpc('eth_call', [{ data: KIN_READER + word(BigInt(KLAB.address)) + word(BigInt(KPAINT.address || 0)) + word(base) + word(mask) }, 'latest'])
  if (!h.startsWith('0x00') || h.length % 2) throw new Error('No answer from the contract')
  const rows: Row[] = [], int = (at: number, bytes: number) => parseInt(h.slice(at, at + bytes * 2), 16)
  for (let p = 4; p < h.length;) {
    const n = int(p + 100, 1)
    if (!(p + 102 + n * 2 <= h.length) || n > 32) throw new Error('No answer from the contract')
    rows.push({
      id: int(p, 2), holder: '0x' + h.slice(p + 4, p + 44).toLowerCase(), colours: h.slice(p + 44, p + 52).toLowerCase(), look: h.slice(p + 52, p + 68).toLowerCase(), looks: int(p + 68, 2), born: int(p + 72, 4),
      when: int(p + 80, 4), skin: int(p + 88, 4), density: int(p + 96, 2), title: text(Buffer.from(h.slice(p + 102, p + 102 + n * 2), 'hex').toString('latin1'), 32),
    })
    p += 102 + n * 2
  }
  return rows
}
async function read(jobs: [number, bigint][]): Promise<Row[]> {
  const out: Row[] = [], left = jobs.filter(j => j[1])
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let j = left.shift(); j; j = left.shift()) out.push(...await page(j[0] * 256, j[1])) }))
  return out
}
async function refresh(all: boolean) {
  const words = await used()
  // what is known stays: a node a block behind never makes a K1N0 disappear
  const next = new Map(known)
  for (const r of await read(words.map((w, i) => {
    let mask = w
    if (!all) for (let b = 0; b < 256; b++) if (known.has(i * 256 + b)) mask &= ~(BigInt(1) << BigInt(b))
    return [i, mask]
  }))) { const was = next.get(r.id); if (!was || r.looks >= was.looks) next.set(r.id, r) }
  known = next; newAt = Date.now()
  if (all) allAt = newAt
}
/** The K1N0 as they are now, at most a minute old (the new ones a few seconds). When the network does not answer, as they were */
async function rows(fresh = false): Promise<Map<number, Row>> {
  const now = Date.now(), all = !known.size || (!fresh && now - allAt > ALL_FOR)
  if (all || (fresh && now - newAt > NEW_FOR)) {
    if (known.size && now < quietUntil) return known
    reading ??= refresh(all).finally(() => { reading = null })
    try { await reading } catch (e) { quietUntil = Date.now() + 10_000; if (!known.size) throw e; console.warn('kultura k1n0', e instanceof Error ? e.message : e) }
  }
  return known
}

// ── what the keeper shows plain: 'k12' in its clay and without its title, 's3' not at all ──
let plainAt = 0, plainRead = false, plain = new Set<string>()
export const forgetPlain = () => { plainAt = 0 }
async function plainOnes(): Promise<Set<string>> {
  if (storeReady() && Date.now() - plainAt > 15_000) {
    // never read, and no answer: better nothing than what the keeper took away
    try { plain = new Set(await db<string[]>('SMEMBERS', 'kult:plain')); plainRead = true } catch (e) { if (!plainRead) throw e }
    plainAt = Date.now()
  }
  return plain
}
const shown = (r: Row, off: Set<string>): KinRow => {
  const bare = off.has('k' + r.id), dressed = r.density > 0 && !bare && !(r.skin && off.has('s' + r.skin))
  return [r.id, r.colours, r.look, bare ? '' : r.title, r.born, dressed ? r.skin : 0, dressed && !r.skin ? r.when : 0]
}
const newest = (a: Row, b: Row) => b.born - a.born || b.id - a.id

/** All of them, the newest first */
export async function kinList(): Promise<KinRow[]> {
  const [all, off] = await Promise.all([rows(), plainOnes()])
  return [...all.values()].sort(newest).map(r => shown(r, off))
}
/** The last to come to light, and how many there are */
export async function kinNew(): Promise<{ n: number; kin: KinRow[] }> {
  const [all, off] = await Promise.all([rows(true), plainOnes()])
  return { n: all.size, kin: [...all.values()].sort(newest).slice(0, 60).map(r => shown(r, off)) }
}
export async function heldBy(wallets: string[], fresh = false): Promise<Map<string, number[]>> {
  const held = new Map(wallets.map(a => [a, [] as number[]]))
  if (wallets.length) for (const r of [...(await rows(fresh)).values()].sort((a, b) => a.id - b.id)) held.get(r.holder)?.push(r.id)
  return held
}
/** What the link of a K1N0 or a skin may say: nothing when it is not there, or the keeper shows it plain */
export const linkName = async (piece: string): Promise<string | null> => ((await plainOnes()).has(piece) ? null : pieceName(piece))
/** Whether a K1N0 ('k12') or a skin ('s3') is there, and its name */
export async function pieceName(piece: string): Promise<string | null> {
  const n = Number(piece.slice(1))
  if (piece[0] === 's') return (await finished()).find(s => s.id === n)?.name ?? null
  const r = (await rows()).get(n)
  return r ? r.title : null
}

// ── skins ──
const done = new Map<number, SkinInfo>() // a finished skin never changes
let skinsAt = 0, skinsQuiet = 0, sales: SkinRow[] = [], asking: Promise<void> | null = null
async function readSkins() {
  const list = (await listSkins()).filter(s => s.finished)
  const next: SkinRow[] = []
  for (let i = 0; i < list.length; i += 8) next.push(...await Promise.all(list.slice(i, i + 8).map(async (s): Promise<SkinRow> => { const { price, editions, sold } = await skinSale(s.id); return [s.id, text(s.name, 48), s.artist.toLowerCase(), String(price), editions, sold] })))
  list.forEach(s => done.set(s.id, s))
  sales = next; skinsAt = Date.now()
}
async function finished(): Promise<SkinInfo[]> {
  if (!KPAINT.live) return []
  if (Date.now() - skinsAt > ALL_FOR && Date.now() >= skinsQuiet) {
    asking ??= readSkins().finally(() => { asking = null })
    try { await asking } catch (e) { if (!skinsAt) throw e; skinsQuiet = Date.now() + 10_000; console.warn('kultura skins', e instanceof Error ? e.message : e) }
  }
  return [...done.values()]
}
/** The finished skins, the newest first */
export async function skinList(): Promise<SkinRow[]> {
  const [, off] = await Promise.all([finished(), plainOnes()])
  return sales.filter(s => !off.has('s' + s[0]))
}

let againAt = 0
const skinBytes = new Map<number, Buffer>() // a finished skin never changes
/** The paint behind an address of paintKey(): only one that is shown, so nobody makes this read for nothing */
export async function paintBytes(key: string): Promise<Buffer | null> {
  const m = /^(?:s([1-9]\d{0,5})|k(0|[1-9]\d{0,3})-([1-9]\d{0,9}))$/.exec(key) // one spelling for each
  if (!m || !KPAINT.live) return null
  const off = await plainOnes()
  const pack = (density: number, data: Uint8Array) => Buffer.concat([Buffer.from([density >> 8, density & 255]), data])
  if (m[1]) {
    const id = Number(m[1]), s = (await finished()).find(x => x.id === id)
    if (!s || off.has('s' + id)) return null
    let b = skinBytes.get(id)
    if (!b) { b = pack(s.density, await skinData(id)); if (skinBytes.size < 200) skinBytes.set(id, b) }
    return b
  }
  if (off.has('k' + m[2])) return null
  const id = Number(m[2]), is = (r?: Row) => !!r && shown(r, off)[6] === Number(m[3])
  let r = (await rows()).get(id)
  // painted a moment ago, after the last reading: this one is read again, now and then
  if (r && !is(r) && Date.now() - againAt > 3_000) { againAt = Date.now(); r = (await page(id & ~255, BigInt(1) << BigInt(id & 255)))[0] }
  if (!is(r)) return null
  const p = await paintOf(id)
  return p && !p.skin ? pack(p.density, p.data) : null
}
