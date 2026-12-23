// The works themselves. For each wallet: a card (name, X) and three places, s0 s1 s2, taken one at a time
// with HSETNX, so not even two requests at the same instant can hang a fourth. Around them:
//   kult:wallets       every wallet with something here      kult:w:<wallet>   p (card), s0, s1, s2
//   kult:id:<id>       the wallet a work belongs to         kult:i:<id>:s|l   its picture, small and large
//   kult:nft:<hash>    the NFT behind a work: it hangs once  kult:barred       NFTs that cannot come back
//   kult:gone          wallets without a K1N0, since when   kult:off:<id>:s|l the picture of a work taken down
//   kult:hid:<id>      its wallet has no K1N0 now: no picture
//   kult:v             goes up at every change               kult:all          every shelf, as it was at one kult:v
//   kult:lock:<wallet> one change at a time for each wallet
import { randomBytes } from 'node:crypto'
import { KLAB, KPAINT } from '@/lib/lab/chain'
import { MAX_WORKS, REASONS, type ArtistCard, type DeskWork, type MyWork, type Reason, type WallWork } from '../types'
import { artKey, type ParsedLink } from '../platforms'
import { plain, readArt } from './art'
import { hash } from './auth'
import { holdersAmong } from './holders'
import { db, dbAll, dbTogether, pairs } from './store'

type Card = ArtistCard
const SLOTS = Array.from({ length: MAX_WORKS }, (_, i) => 's' + i)
const LIST_FOR = 30 // seconds the wall is kept ready
const GONE_AFTER = 24 * 3600_000 // a wallet without a K1N0 is off the wall at once, and all of it is deleted after a day
const nftKey = (nft: string) => 'kult:nft:' + hash(nft)
/** Barred for everyone (not suitable), or for one wallet (not its own work: the real artist can still hang it) */
const bars = (nft: string, wallet: string) => [hash(nft), hash(nft + '|' + wallet)]
const isBarred = async (nft: string, wallet: string) => (await dbAll<number>(bars(nft, wallet).map(b => ['SISMEMBER', 'kult:barred', b]))).some(x => Number(x) === 1)
/** A work as it is kept: with the name of its place and of its NFT, which the pages never need */
type Kept = MyWork & { slot: string; nft: string }
const isId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id)
/** The wall changed: the next visitor gets it drawn again */
const CHANGED: [string, string][] = [['INCR', 'kult:v'], ['DEL', 'kult:wall']]
const refresh = () => dbTogether(CHANGED)
/** One change at a time for each wallet: taking down and hanging at the same instant could leave a work that no
 *  one can hang again. A second request waits a little, then is told to try again */
async function alone<T>(wallet: string, run: () => Promise<T>): Promise<T> {
  const k = 'kult:lock:' + wallet, mine = randomBytes(8).toString('hex')
  for (let i = 0; await db('SET', k, mine, 'NX', 'EX', 60) !== 'OK'; i++) {
    if (i >= 6) throw new Refused('Your last change is still being saved. Try again in a moment.')
    await new Promise(r => setTimeout(r, 400))
  }
  try { return await run() } finally { await db<string | null>('GET', k).then(v => (v === mine ? db('DEL', k) : 0)).catch(() => undefined) }
}

async function shelf(wallet: string): Promise<{ card: Card | null; works: Kept[] }> {
  const h = pairs(await db<string[]>('HGETALL', 'kult:w:' + wallet))
  return unpack(h)
}
const unpack = (h: Record<string, string>) => ({
  card: h.p ? JSON.parse(h.p) as Card : null,
  works: SLOTS.filter(s => h[s]).map((slot): Kept => ({ ...JSON.parse(h[slot]) as Omit<Kept, 'slot'>, slot })),
})
const bare = (w: Kept): MyWork => { const c: Partial<Kept> & MyWork = { ...w }; delete c.slot; delete c.nft; return c }
export async function myShelf(wallet: string) {
  const { card, works } = await shelf(wallet)
  return { name: card?.name ?? '', x: card?.x ?? '', works: works.map(bare) }
}

/** Everything a wallet has here, gone */
async function erase(wallet: string) {
  const { works } = await shelf(wallet)
  await dbTogether([
    ['DEL', 'kult:w:' + wallet, ...works.flatMap(x => [`kult:i:${x.id}:s`, `kult:i:${x.id}:l`, `kult:off:${x.id}:s`, `kult:off:${x.id}:l`, 'kult:id:' + x.id, 'kult:rep:' + x.id, 'kult:hid:' + x.id, ...(x.off ? [] : [nftKey(x.nft)])])],
    ['SREM', 'kult:wallets', wallet], ['HDEL', 'kult:gone', wallet], ...CHANGED,
  ])
}

/** Every wallet with its shelf. Read one by one only after a change; else one copy of all of them, so that drawing
 *  the wall again costs the same with ten artists and with a thousand */
type Row = [wallet: string, shelf: string[]]
async function everyShelf(v: string, all: string | null): Promise<Row[]> {
  if (all) { const kept = JSON.parse(all) as { v: string; rows: Row[] }; if (kept.v === v) return kept.rows }
  const wallets = await db<string[]>('SMEMBERS', 'kult:wallets')
  if (!wallets.length) return []
  const shelves = await dbAll<string[]>(wallets.map(a => ['HGETALL', 'kult:w:' + a])), rows = wallets.map((a, i): Row => [a, shelves[i]])
  // v was read before the shelves: a change meanwhile makes this copy old by itself
  const copy = JSON.stringify({ v, rows })
  if (copy.length < 900_000) await db('SET', 'kult:all', copy, 'EX', 3600)
  return rows
}
/** The wall as everyone sees it: only works of wallets that hold a K1N0 now */
export async function wall(): Promise<WallWork[]> {
  const [ready, v, all] = await db<(string | null)[]>('MGET', 'kult:wall', 'kult:v', 'kult:all')
  if (ready) return JSON.parse(ready) as WallWork[]
  const rows = await everyShelf(v ?? '0', all), wallets = rows.map(r => r[0]), shelves = rows.map(r => r[1])
  if (!wallets.length) return []
  let holders: Set<string>
  try {
    holders = await holdersAmong(wallets)
    await db('SET', 'kult:held', JSON.stringify([...holders]))
    await sweep(wallets, holders)
  } catch {
    // the network does not answer: the last list it gave, never everyone and never no one
    holders = new Set(JSON.parse(await db<string | null>('GET', 'kult:held') ?? '[]') as string[])
  }
  const works = wallets.flatMap((a, i) => {
    const { card, works } = unpack(pairs(shelves[i]))
    return card && holders.has(a) ? works.filter(x => !x.off).map(x => ({ ...bare(x), artist: card })) : []
  }).sort((a, b) => b.at - a.at)
  await db('SET', 'kult:wall', JSON.stringify(works), 'EX', LIST_FOR)
  return works
}
async function sweep(wallets: string[], holders: Set<string>) {
  const gone = pairs(await db<string[]>('HGETALL', 'kult:gone')), now = Date.now()
  for (const a of wallets) {
    // its pictures go and come back with it
    if (holders.has(a)) { if (gone[a]) { const { works } = await shelf(a); await dbTogether([['HDEL', 'kult:gone', a], ...works.map((x): [string, string] => ['DEL', 'kult:hid:' + x.id])]) } }
    else if (!gone[a]) { const { works } = await shelf(a); await dbTogether([['HSETNX', 'kult:gone', a, now], ...works.map((x): [string, string, number] => ['SET', 'kult:hid:' + x.id, 1])]) }
    else if (now - Number(gone[a]) > GONE_AFTER) await alone(a, () => erase(a)).catch(e => { if (!(e instanceof Refused)) throw e }) // busy: the next time
  }
}

export class Refused extends Error {}
/** Reads the work behind a link and keeps it aside for ten minutes: what the artist sees is what will hang */
export async function prepare(wallet: string, link: ParsedLink) {
  if (link.art.kind === 'evm' && link.art.chain === 'ethereum' && [KLAB.address, KPAINT.address].includes(link.art.contract)) throw new Refused('KULTURA is for your own art: K1N0 have a wall of their own.')
  const nft = artKey(link.art)
  const [taken, barred, mine] = await Promise.all([db('GET', nftKey(nft)), isBarred(nft, wallet), shelf(wallet)])
  if (barred) throw new Refused('This work was taken down from KULTURA.')
  if (taken) throw new Refused('This work already hangs in KULTURA.')
  if (mine.works.length >= MAX_WORKS) throw new Refused(`Your ${MAX_WORKS} places are taken. Take one down to hang another.`)
  const art = await readArt(link.art)
  if (!art) throw new Refused(`No picture could be read for this work on ${link.platform}. Check the link, or try again in a minute.`)
  const { s, l, ...size } = art.drawn, id = randomBytes(16).toString('hex')
  const work = { id, url: link.url, platform: link.platform, title: art.title, ...size }
  await dbAll([['SET', `kult:i:${id}:s`, s, 'EX', 900], ['SET', `kult:i:${id}:l`, l, 'EX', 900], ['SET', 'kult:draft:' + wallet, JSON.stringify({ ...work, nft }), 'EX', 600]])
  return work
}

const cardOf = (old: Card | null, name: string, x: string): Card => ({ key: old?.key ?? randomBytes(6).toString('hex'), name, x })
export const setCard = (wallet: string, name: string, x: string) => alone(wallet, async () => {
  const { card, works } = await shelf(wallet)
  if (!works.length) return
  await db('HSET', 'kult:w:' + wallet, 'p', JSON.stringify(cardOf(card, name, x)))
  await refresh()
})

/** Hangs the work prepared before, in the first free place */
export const hang = (wallet: string, id: string, name: string, x: string): Promise<void> => alone(wallet, async () => {
  const raw = await db<string | null>('GETDEL', 'kult:draft:' + wallet)
  const draft = raw ? JSON.parse(raw) as Omit<Kept, 'at' | 'slot'> : null
  if (!draft || draft.id !== id) throw new Refused('This preview has expired. Read the link again.')
  if (await isBarred(draft.nft, wallet)) throw new Refused('This work was taken down from KULTURA.')
  const link = nftKey(draft.nft)
  if (await db('SET', link, id, 'NX', 'EX', 600) !== 'OK') throw new Refused('This work already hangs in KULTURA.')
  const { card } = await shelf(wallet)
  // the pictures and the owner first: if anything stops here, all of it fades by itself
  await dbTogether([['PERSIST', `kult:i:${id}:s`], ['PERSIST', `kult:i:${id}:l`], ['SET', 'kult:id:' + id, wallet], ['SADD', 'kult:wallets', wallet]])
  for (const slot of SLOTS) {
    if (Number(await db('HSETNX', 'kult:w:' + wallet, slot, JSON.stringify({ ...draft, at: Date.now() }))) !== 1) continue
    await dbTogether([['PERSIST', link], ['HSET', 'kult:w:' + wallet, 'p', JSON.stringify(cardOf(card, name, x))], ...CHANGED])
    return
  }
  await db('DEL', link, `kult:i:${id}:s`, `kult:i:${id}:l`, 'kult:id:' + id)
  throw new Refused(`Your ${MAX_WORKS} places are taken. Take one down to hang another.`)
})

export const takeDown = (wallet: string, id: string) => alone(wallet, async () => {
  const { works } = await shelf(wallet), w = works.find(x => x.id === id)
  if (!w) throw new Refused('This work is not here any more.')
  if (works.length === 1) await erase(wallet)
  else await dbTogether([['HDEL', 'kult:w:' + wallet, w.slot], ['DEL', `kult:i:${id}:s`, `kult:i:${id}:l`, `kult:off:${id}:s`, `kult:off:${id}:l`, 'kult:id:' + id, 'kult:rep:' + id, 'kult:hid:' + id, ...(w.off ? [] : [nftKey(w.nft)])]])
  await refresh()
})

export async function imageOf(id: string, size: string): Promise<Buffer | null> {
  if (!isId(id) || (size !== 's' && size !== 'l')) return null
  const [b, hid] = await db<(string | null)[]>('MGET', `kult:i:${id}:${size}`, 'kult:hid:' + id)
  return b && !hid ? Buffer.from(b, 'base64') : null
}

/** A visitor says something is wrong with a work: counted once for each visitor, seen only by the keeper */
export async function report(id: unknown, why: Reason, visitor: string) {
  if (!isId(id) || !(await db('GET', 'kult:id:' + id))) return
  // the visitor's mark lives in the same place as the count, so both go with the work
  if (Number(await db('HSETNX', 'kult:rep:' + id, 'v:' + visitor, 1)) === 1) await db('HINCRBY', 'kult:rep:' + id, why, 1)
}

/** What the keeper sees: every work, the reported ones first */
export async function desk(): Promise<DeskWork[]> {
  const wallets = await db<string[]>('SMEMBERS', 'kult:wallets')
  if (!wallets.length) return []
  const all = (await dbAll<string[]>(wallets.map(a => ['HGETALL', 'kult:w:' + a]))).flatMap((h, i) => {
    const { card, works } = unpack(pairs(h))
    return card ? works.map(x => ({ ...bare(x), artist: card, wallet: wallets[i] })) : []
  })
  if (!all.length) return []
  const reports = await dbAll<string[]>(all.map(x => ['HGETALL', 'kult:rep:' + x.id]))
  const withThem = all.map((x, i) => ({ ...x, reports: Object.fromEntries(Object.entries(pairs(reports[i])).filter(([k]) => Object.hasOwn(REASONS, k)).map(([k, v]) => [k, Number(v)])) as DeskWork['reports'] }))
  const sum = (x: DeskWork) => (x.off ? -1 : Object.values(x.reports).reduce((a, b) => a + (b ?? 0), 0))
  return withThem.sort((a, b) => sum(b) - sum(a) || b.at - a.at)
}
/** The keeper takes a work down, as 'stolen' (this wallet cannot hang it again, its real artist can) or 'unsafe'
 *  (no one can), or puts it back; 'clear' forgets its reports */
export async function judge(id: unknown, act: 'stolen' | 'unsafe' | 'on' | 'clear') {
  const wallet = isId(id) ? await db<string | null>('GET', 'kult:id:' + id) : null
  if (!wallet) throw new Refused('This work is not here any more.')
  await alone(wallet, () => judgeOne(wallet, id as string, act))
}
async function judgeOne(wallet: string, id: string, act: 'stolen' | 'unsafe' | 'on' | 'clear') {
  const w = (await shelf(wallet)).works.find(x => x.id === id)
  if (!w) throw new Refused('This work is not here any more.')
  if (act === 'clear') { await db('DEL', 'kult:rep:' + w.id); return }
  if ((act === 'on') === !w.off) return
  const [everyone, one] = bars(w.nft, wallet), [from, to] = act === 'on' ? ['off', 'i'] : ['i', 'off']
  if (act === 'on' && await db('SET', nftKey(w.nft), w.id, 'NX', 'EX', 60) !== 'OK') throw new Refused('Someone else hangs this work now.')
  // the pictures move first: if the artist takes the work away meanwhile, this fails and nothing is left behind
  await dbTogether([['RENAME', `kult:${from}:${w.id}:s`, `kult:${to}:${w.id}:s`], ['RENAME', `kult:${from}:${w.id}:l`, `kult:${to}:${w.id}:l`]])
  await dbTogether([
    ['HSET', 'kult:w:' + wallet, w.slot, JSON.stringify({ ...w, slot: undefined, off: act === 'on' ? undefined : 1 })],
    ...(act === 'on' ? [['SREM', 'kult:barred', everyone, one], ['PERSIST', nftKey(w.nft)]] : [['SADD', 'kult:barred', act === 'unsafe' ? everyone : one], ['DEL', nftKey(w.nft)]]) as [string, ...string[]][],
    ...CHANGED,
  ])
}
export const cleanName = (t: unknown, max: number) => plain(t, max)
