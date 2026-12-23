// The platforms a work in KULTURA can come from, and how their links are read. Pure text, no network:
// the page uses it to answer while the artist types, the server to decide. A link is never kept as it was
// written: it is taken apart, checked piece by piece, and built again from the pieces.

export type EvmChain = 'ethereum' | 'base' | 'optimism' | 'arbitrum' | 'polygon' | 'zora'
export type Art =
  | { kind: 'evm'; chain: EvmChain; contract: string; id: string }
  | { kind: 'tezos'; contract: string; id: string }
/** The work itself, whatever platform its link is from: the same NFT has one name on OpenSea and on Rarible */
export const artKey = (a: Art) => `${a.kind === 'evm' ? a.chain : 'tezos'}:${a.contract}:${a.id}`
export interface ParsedLink { platform: string; url: string; art: Art }

/** The names shown to artists, in the order they are listed */
export const PLATFORMS = ['OpenSea', 'SuperRare', 'Rarible', 'Art Blocks', 'Manifold', 'Zora', 'Transient Labs', 'Magic Eden', 'objkt', 'Teia'] as const

const CHAINS: Record<string, EvmChain> = {
  eth: 'ethereum', ethereum: 'ethereum', '1': 'ethereum', base: 'base', '8453': 'base', optimism: 'optimism', oeth: 'optimism', '10': 'optimism',
  arbitrum: 'arbitrum', arb: 'arbitrum', '42161': 'arbitrum', polygon: 'polygon', matic: 'polygon', '137': 'polygon', zora: 'zora', '7777777': 'zora',
}
const HEN = 'KT1RJ6PbjHpwc3M5rw5s2Nbmefwbuwbdxton' // hic et nunc's contract: Teia, and "hicetnunc" on objkt
const ADDR = /^0x[0-9a-f]{40}$/
const KT1 = /^KT1[1-9A-HJ-NP-Za-km-z]{33}$/
const ID = /^(?:0|[1-9]\d{0,77})$/

const evm = (platform: string, chain: string | undefined, contract: string | undefined, id: string | undefined, url: (c: EvmChain, a: string, id: string) => string): ParsedLink | null => {
  const c = CHAINS[(chain ?? '').toLowerCase()], a = (contract ?? '').toLowerCase()
  if (!Object.hasOwn(CHAINS, (chain ?? '').toLowerCase()) || !c || !ADDR.test(a) || !id || !ID.test(id)) return null
  return { platform, url: url(c, a, id), art: { kind: 'evm', chain: c, contract: a, id } }
}

type Reader = (p: string[]) => ParsedLink | null
const opensea: Reader = p => {
  if (/^[a-z]{2}(-[A-Z]{2})?$/.test(p[0] ?? '')) p = p.slice(1) // opensea.io/it/item/…
  if (p[0] !== 'item' && p[0] !== 'assets') return null
  const [chain, contract, id] = p.length === 3 ? ['ethereum', p[1], p[2]] : p.slice(1)
  return evm('OpenSea', chain, contract, id, (c, a, i) => `https://opensea.io/item/${c}/${a}/${i}`)
}
const superrare: Reader = p => {
  if (p[0] !== 'artwork') p = ['artwork', 'eth', ...p]
  return p.length === 4 ? evm('SuperRare', p[1], p[2], p[3].split('-').pop(), (c, a, i) => `https://superrare.com/artwork/${c === 'ethereum' ? 'eth' : c}/${a}/${i}`) : null
}
const rarible: Reader = p => {
  const at = p.findIndex(x => /^0x[0-9a-fA-F]{40}:\d+$/.test(x))
  if (at < 0 || at > 2) return null
  const chain = p.slice(0, at).find(x => Object.hasOwn(CHAINS, x)) ?? (p[0] === 'token' && at === 1 ? 'ethereum' : '')
  const [contract, id] = p[at].split(':')
  return evm('Rarible', chain, contract, id, (c, a, i) => `https://rarible.com/${c}/items/${a}:${i}`)
}
const artblocks: Reader = p => (p[0] === 'token' && p.length === 4
  ? evm('Art Blocks', p[1], p[2], p[3], (c, a, i) => `https://www.artblocks.io/token/${{ ethereum: 1, base: 8453, optimism: 10, arbitrum: 42161, polygon: 137, zora: 7777777 }[c]}/${a}/${i}`) : null)
const manifold: Reader = p => (p.length === 2 ? evm('Manifold', 'ethereum', p[0], p[1], (_, a, i) => `https://gallery.manifold.xyz/${a}/${i}`) : null)
const zora: Reader = p => {
  const m = /^([a-z]+):(0x[0-9a-fA-F]{40})$/.exec(p[1] ?? '')
  const short = { ethereum: 'eth', base: 'base', optimism: 'oeth', arbitrum: 'arb', polygon: 'matic', zora: 'zora' }
  return p[0] === 'collect' && p.length === 3 && m ? evm('Zora', m[1], m[2], p[2], (c, a, i) => `https://zora.co/collect/${short[c]}:${a}/${i}`) : null
}
const transient: Reader = p => (p[0] === 'nfts' && p.length === 4 ? evm('Transient Labs', p[1], p[2], p[3], (c, a, i) => `https://www.transient.xyz/nfts/${c}/${a}/${i}`) : null)
const magiceden: Reader = p => (p[0] === 'item-details' && p.length === 4 ? evm('Magic Eden', p[1], p[2], p[3], (c, a, i) => `https://magiceden.io/item-details/${c}/${a}/${i}`) : null)
const objkt: Reader = p => {
  if ((p[0] !== 'tokens' && p[0] !== 'asset') || p.length !== 3 || !ID.test(p[2])) return null
  const contract = p[1] === 'hicetnunc' ? HEN : p[1]
  return KT1.test(contract) ? { platform: 'objkt', url: `https://objkt.com/tokens/${contract}/${p[2]}`, art: { kind: 'tezos', contract, id: p[2] } } : null
}
const teia: Reader = p => (p[0] === 'objkt' && p.length === 2 && ID.test(p[1]) ? { platform: 'Teia', url: `https://teia.art/objkt/${p[1]}`, art: { kind: 'tezos', contract: HEN, id: p[1] } } : null)

const HOSTS: Record<string, Reader> = {
  'opensea.io': opensea, 'superrare.com': superrare, 'rarible.com': rarible, 'artblocks.io': artblocks, 'gallery.manifold.xyz': manifold,
  'zora.co': zora, 'transient.xyz': transient, 'magiceden.io': magiceden, 'objkt.com': objkt, 'teia.art': teia,
}

/** 'platform' = not a platform of the list; 'work' = the platform is right, but the page is not the one of a single work */
export function parseLink(raw: string): ParsedLink | 'platform' | 'work' {
  let text = raw.trim()
  if (!text || text.length > 400) return 'platform'
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = 'https://' + text
  let u: URL
  try { u = new URL(text) } catch { return 'platform' }
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.port || u.username || u.password || !Object.hasOwn(HOSTS, host)) return 'platform'
  let path: string[]
  try { path = u.pathname.split('/').filter(Boolean).map(decodeURIComponent) } catch { return 'work' }
  return HOSTS[host](path) ?? 'work'
}
