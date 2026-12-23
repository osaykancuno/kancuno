// From the link of a work to its picture and title. The work is read where it lives, on its blockchain, not
// on the platform's page; OpenSea's page of the same NFT is the second way, for what the chain does not give.
// Whatever comes in, only two things come out: a plain line of text and a picture drawn again by sharp, so no
// script, no hidden data and no file of someone else ever reaches a visitor.
import sharp from 'sharp'
import type { Art, EvmChain } from '../platforms'
import { IPFS, allowed, readFirst } from './net'

const RPC: Record<EvmChain, string[]> = {
  ethereum: ['https://ethereum-rpc.publicnode.com', 'https://1rpc.io/eth', 'https://cloudflare-eth.com'],
  base: ['https://base-rpc.publicnode.com', 'https://1rpc.io/base'],
  optimism: ['https://optimism-rpc.publicnode.com', 'https://1rpc.io/op'],
  arbitrum: ['https://arbitrum-one-rpc.publicnode.com', 'https://1rpc.io/arb'],
  polygon: ['https://polygon-bor-rpc.publicnode.com', 'https://1rpc.io/matic'],
  zora: ['https://rpc.zora.energy'],
}
const FILE_MAX = 32 * 1024 * 1024, TEXT_MAX = 6 * 1024 * 1024

/** One line of plain text: no control or invisible characters, none that turn the writing around */
export const plain = (t: unknown, max: number) => (typeof t === 'string' ? t : '')
  .normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[\ud800-\udbff]$/, '').trim()

async function ethCall(chain: EvmChain, to: string, data: string, end: number): Promise<string> {
  let last: unknown = new Error('No answer')
  for (const url of [...RPC[chain], ...RPC[chain]]) { // twice round: public nodes refuse now and then
    const left = end - Date.now()
    if (left < 300) break
    try {
      const r = await fetch(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }), signal: AbortSignal.timeout(Math.min(left, 3500)) })
      const j = await r.json() as { result?: string; error?: { message: string } }
      if (typeof j.result === 'string') return j.result
      last = new Error(j.error?.message ?? 'No result')
      if (/revert/i.test(j.error?.message ?? '')) break // an answer: this function is not there
    } catch (e) { last = e }
  }
  throw last
}
function abiString(hex: string): string {
  const b = Buffer.from(hex.slice(2), 'hex')
  if (b.length < 64) return ''
  const off = Number(b.readBigUInt64BE(24)), len = off + 32 <= b.length ? Number(b.readBigUInt64BE(off + 24)) : 0
  return off + 32 + len <= b.length ? b.toString('utf8', off + 32, off + 32 + len) : ''
}

const CID = /(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,60})((?:\/[^?#]*)?)/
/** The addresses a file can be read from. An IPFS or Arweave file is the same everywhere: only gateways of our list are asked */
export function places(uri: string): string[] {
  const enc = (p: string) => p.split('/').map(s => { try { return encodeURIComponent(decodeURIComponent(s)) } catch { return encodeURIComponent(s) } }).join('/')
  const u = uri.trim()
  const ar = /^ar:\/\/([\w-]{43})((?:\/[^?#]*)?)/.exec(u)
  if (ar) return [`https://arweave.net/${ar[1]}${enc(ar[2])}`]
  const sub = /^https?:\/\/(baf[a-z2-7]{50,60})\.ipfs\.[^/]+((?:\/[^?#]*)?)/.exec(u)
  const cid = sub ?? (/^ipfs:\/\/|\/ipfs\//.test(u) || /^(Qm|baf)/.test(u) ? CID.exec(u) : null)
  const list = cid ? IPFS.map(g => g + cid[1] + enc(cid[2])) : []
  try {
    const url = new URL(u)
    if (url.protocol === 'https:' && allowed(url.hostname) && !list.includes(url.href)) list.unshift(url.href)
  } catch { /* not an address by itself */ }
  return list
}
function inline(uri: string): Buffer | null {
  const m = /^data:([^,]*),([\s\S]*)$/.exec(uri)
  if (!m || m[2].length > FILE_MAX) return null
  if (/;base64/i.test(m[1])) return Buffer.from(m[2], 'base64')
  try { return Buffer.from(decodeURIComponent(m[2])) } catch { return Buffer.from(m[2]) }
}
const fetchUri = async (uri: string, max: number, ms: number) => inline(uri) ?? (await readFirst(places(uri), max, ms)).body

interface Found { title: string; pictures: string[] }
async function fromChain(art: Art): Promise<Found> {
  if (art.kind === 'tezos') {
    const [t] = JSON.parse((await readFirst([`https://api.tzkt.io/v1/tokens?contract=${art.contract}&tokenId=${art.id}`], TEXT_MAX, 8000)).body.toString()) as { metadata?: Record<string, unknown> }[]
    const m = t?.metadata ?? {}
    return { title: plain(m.name, 90), pictures: [m.displayUri, m.artifactUri, m.thumbnailUri].filter((x): x is string => typeof x === 'string') }
  }
  const id = BigInt(art.id).toString(16).padStart(64, '0')
  if (id.length > 64) throw new Error('No such number')
  const end = Date.now() + 9000 // for both ways of asking, so that there is time left for OpenSea's page
  const uri = abiString(await ethCall(art.chain, art.contract, '0xc87b56dd' + id, end).catch(() => ethCall(art.chain, art.contract, '0x0e89341c' + id, end))).replaceAll('{id}', id)
  const m = JSON.parse((await fetchUri(uri, TEXT_MAX, 9000)).toString()) as Record<string, unknown>
  if (!m || typeof m !== 'object') throw new Error('No details')
  const raw = typeof m.image_data === 'string' ? m.image_data.trim() : ''
  const pictures = [m.image, m.image_url, raw.startsWith('<svg') ? 'data:image/svg+xml;base64,' + Buffer.from(raw).toString('base64') : raw, m.thumbnail]
  return { title: plain(m.name, 90), pictures: pictures.filter((x): x is string => typeof x === 'string' && !!x) }
}
async function fromOpenSea(art: Art): Promise<Found> {
  if (art.kind !== 'evm') throw new Error('Not there')
  const html = (await readFirst([`https://opensea.io/item/${art.chain}/${art.contract}/${art.id}`], TEXT_MAX, 9000)).body.toString()
  // the picture of the work itself, never the card OpenSea draws around it
  const pic = new RegExp(String.raw`https://i2c\.seadn\.io/${art.chain}/${art.contract}/[\w/.-]+`).exec(html)?.[0]
  const title = /<meta[^>]+property="og:title"[^>]+content="([^"]{1,300})"/.exec(html)?.[1] ?? ''
  const text = title.replace(/ \| OpenSea$/, '').replace(/ - [^-]+$/, '').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  return { title: plain(text, 90), pictures: pic ? [pic + '?w=1000'] : [] }
}

export interface Drawn { s: string; l: string; w: number; h: number; colour: string }
const KINDS = new Set(['jpeg', 'png', 'webp', 'gif', 'svg', 'heif'])
const LONG = 1280, SMALL = 256
/** The picture drawn again: turned the right way, on paper where it is transparent, in two sizes, without any of its hidden data */
export function draw(file: Buffer): Promise<Drawn> {
  const mine = turn.then(() => redraw(file))
  turn = mine.catch(() => undefined)
  return mine
}
let turn: Promise<unknown> = Promise.resolve() // one picture at a time: a large one takes hundreds of MB while it is open
async function redraw(file: Buffer): Promise<Drawn> {
  const opt = { limitInputPixels: 100_000_000, failOn: 'error' as const, animated: false }
  const meta = await sharp(file, opt).metadata()
  if (!meta.format || !KINDS.has(meta.format) || !meta.width || !meta.height) throw new Error('Not a picture')
  const side = Math.max(meta.width, meta.height)
  if (side < 8 || side / Math.min(meta.width, meta.height) > 12) throw new Error('Not a picture to hang')
  const density = meta.format === 'svg' ? Math.min(7200, Math.max(72, (72 * LONG) / side)) : undefined
  const small = meta.format !== 'svg' && side <= 320 // pixel art: larger squares, not a blur
  const size = small ? Math.floor(LONG / side) * side : LONG
  const { data, info } = await sharp(file, { ...opt, density }).rotate()
    .resize(size, size, { fit: 'inside', withoutEnlargement: !small && meta.format !== 'svg', kernel: small ? 'nearest' : 'lanczos3' })
    .flatten({ background: '#fff6dc' }).toColourspace('srgb').png({ compressionLevel: 1 }).timeout({ seconds: 12 }).toBuffer({ resolveWithObject: true })
  const webp = (q: number) => sharp(data).webp({ quality: q }).toBuffer()
  let l = await webp(84)
  for (const q of [70, 50, 30]) if (l.length > 420_000) l = await webp(q)
  const s = await sharp(data).resize(SMALL, SMALL, { fit: 'inside', kernel: small ? 'nearest' : 'lanczos3' }).webp({ quality: 82 }).toBuffer()
  const { dominant: d } = await sharp(s).stats()
  return { s: s.toString('base64'), l: l.toString('base64'), w: info.width, h: info.height, colour: '#' + [d.r, d.g, d.b].map(v => v.toString(16).padStart(2, '0')).join('') }
}

/** The work behind a link, or null when no picture of it can be read */
let reading = 0
export class Busy extends Error {}
export async function readArt(art: Art): Promise<{ title: string; drawn: Drawn } | null> {
  if (reading >= 3) throw new Busy() // the files of three works are what one server can hold at a time
  reading++
  try { return await find(art) } finally { reading-- }
}
async function find(art: Art): Promise<{ title: string; drawn: Drawn } | null> {
  const end = Date.now() + 24_000
  const why: string[] = []
  let title = ''
  for (const way of [fromChain, fromOpenSea]) {
    const found = await way(art).catch(e => { why.push(e instanceof Error ? e.message : String(e)); return null })
    if (!found) continue
    title ||= found.title
    for (const p of found.pictures) {
      const left = end - Date.now()
      if (left < 1500) break
      const drawn = await fetchUri(p, FILE_MAX, Math.min(left, 11_000)).then(draw).catch(e => { why.push(e instanceof Error ? e.message : String(e)); return null })
      if (drawn) return { title: title || 'Untitled', drawn }
    }
  }
  console.warn('kultura read', art, why.join(' · ').slice(0, 400))
  return null
}
