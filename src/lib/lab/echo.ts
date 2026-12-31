// T.07 Ekho: K1N0 echoes the collections someone carries. Up to three collections, in the order
// chosen: each one lights a block of the head (centre, front left, front right); the three together
// set the background effect, the speed and the view. It only ever makes a look: the colours of a
// K1N0 never change, and no collection counts more than another (no score, no list of partners).
// The same collections always give the same look, so an echo can be shared, repeated and saved.
import { BG_FX, HEAD_FX, SLOTS, SPEEDS, type Look } from './onchain'
import { KLAB, rpc } from './chain'

export const ECHO_MAX = 3

export interface EchoSource {
  address: string // lower case
  name: string
  symbol?: string
  holders?: number // how many hold it (Blockscout), only to sort the list
}

/** FNV-1a, 32 bits: small, fast and the same in every browser */
function fnv(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

// Head effects an echo may use: light and motion only. Blink (a block fades) and Glitch (a block
// breaks up) are left out, so an echo never takes a block away from K1N0.
const ECHO_HEAD = [1, 2, 4, 5, 6, 7] // Glow, Pulse, Float, Shimmer, Neon, Metal
const ECHO_BG = [1, 2, 3, 4, 5, 6, 7, 8] // every background effect but Plain

const clean = (a: string) => a.trim().toLowerCase()

/** The look an echo of these collections gives (null with none). The order picks the blocks. */
export function echoLook(sources: string[]): Look | null {
  const list = sources.map(clean).filter(a => /^0x[0-9a-f]{40}$/.test(a)).slice(0, ECHO_MAX)
  if (!list.length) return null
  const fx: Look['fx'] = [0, 0, 0, 0]
  list.forEach((a, i) => { fx[i + 1] = ECHO_HEAD[fnv(a) % ECHO_HEAD.length] })
  // the whole set, in any order: background, speed and view
  const all = fnv([...list].sort().join('|'))
  fx[0] = ECHO_BG[all % ECHO_BG.length]
  const r = (shift: number, n: number) => (all >>> shift) % n
  return {
    fx,
    speed: r(3, SPEEDS.length),
    yaw: (r(7, 31) - 15) * 2, // -30..30, near the front
    pitch: 58 + r(13, 25), // 58..82
    zoom: 92 + r(19, 21), // 92..112
  }
}

/** In words: which collection lights which block, and with what */
export function echoParts(sources: EchoSource[]): { slot: string; fx: string; by: string }[] {
  const look = echoLook(sources.map(s => s.address))
  if (!look) return []
  return [
    ...sources.slice(0, ECHO_MAX).map((s, i) => ({ slot: SLOTS[i + 1], fx: HEAD_FX[look.fx[i + 1]], by: s.name })),
    { slot: SLOTS[0], fx: BG_FX[look.fx[0]], by: sources.length > 1 ? 'all of them together' : sources[0].name },
  ]
}

/** The first Ethereum address in a pasted text or link (OpenSea, Etherscan, a plain address) */
export function addressIn(text: string): string | null {
  const m = text.match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/)
  return m ? m[0].toLowerCase() : null
}

const isKLab = (a: string) => KLAB.live && clean(a) === KLAB.address

// ── Reading a wallet's collections: Blockscout's public API (no key, read only) ──────────────

const BLOCKSCOUT: Record<number, string> = { 1: 'https://eth.blockscout.com' }
export const canReadWallets = () => KLAB.chainId in BLOCKSCOUT

interface BsItem { amount?: string; token?: { address_hash?: string; name?: string | null; symbol?: string | null; holders_count?: string | null; reputation?: string | null; type?: string } }
interface BsPage { items?: BsItem[]; next_page_params?: Record<string, string | number> | null }

export type WalletCursor = Record<string, string | number> | null

/** One page (about fifty) of the ERC-721 collections an address holds, spam filtered out and
 *  THE K.LAB left out (it is the canvas, not an echo). `next` reads the following page. Big wallets
 *  make the explorer slow, so a page that takes too long ends with a clear message. */
export async function walletCollections(who: string, next: WalletCursor = null, signal?: AbortSignal): Promise<{ list: EchoSource[]; next: WalletCursor }> {
  const base = BLOCKSCOUT[KLAB.chainId]
  if (!base) throw new Error('Reading a wallet works on Ethereum mainnet only.')
  const addr = clean(who)
  if (!/^0x[0-9a-f]{40}$/.test(addr)) throw new Error('That is not an Ethereum address.')
  const q = new URLSearchParams({ type: 'ERC-721' })
  if (next) for (const [k, v] of Object.entries(next)) q.set(k, String(v))
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), 60_000)
  const stop = () => timeout.abort()
  signal?.addEventListener('abort', stop)
  let page: BsPage
  try {
    // /tokens lists one row per collection with its name, holders and spam flag. (/nft/collections
    // gave the same rows but started failing with 500 for every address on 2026-12-12.)
    const r = await fetch(`${base}/api/v2/addresses/${addr}/tokens?${q}`, { signal: timeout.signal, headers: { accept: 'application/json' } })
    if (r.status === 429) throw new Error('The public explorer is busy. Wait a minute and try again, or add collections by hand.')
    if (!r.ok) throw new Error('The wallet could not be read right now. Try again, or add collections by hand.')
    page = (await r.json()) as BsPage
  } catch (e) {
    if (signal?.aborted) throw e
    if (timeout.signal.aborted) throw new Error('This wallet holds a lot and the explorer is taking too long. Add your collections by hand below.')
    throw e instanceof Error && !(e instanceof TypeError) ? e : new Error('The wallet could not be read right now. Try again, or add collections by hand.')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
  const list: EchoSource[] = []
  for (const it of page.items ?? []) {
    const t = it.token
    const a = clean(t?.address_hash ?? '')
    if (!/^0x[0-9a-f]{40}$/.test(a) || isKLab(a)) continue
    if (t?.reputation && t.reputation !== 'ok') continue // flagged as spam by the explorer
    const name = (t?.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48)
    if (!name) continue // unnamed contracts are almost always airdropped spam
    if (HIDDEN_CHARS.test(t?.name ?? '')) continue
    list.push({ address: a, name, symbol: (t?.symbol ?? '').trim().slice(0, 16) || undefined, holders: Number(t?.holders_count) || 0 })
  }
  return { list, next: page.next_page_params ?? null }
}

/** The best-known first: only to find yours faster, every collection echoes the same way */
export const sortSources = (l: EchoSource[]) => [...l].sort((a, b) => (b.holders ?? 0) - (a.holders ?? 0) || a.name.localeCompare(b.name))

/** hidden characters in a name: a lookalike of a known one */
const HIDDEN_CHARS = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/

// ── A collection added by hand: its name read from the contract itself ──────────────────────

const ERC721 = '80ac58cd'
const bytes4 = (h: string) => h.replace(/^0x/, '').padEnd(64, '0') // bytesN sit on the left of the word

function decodeName(h: string): string {
  const s = h.replace(/^0x/, '')
  if (s.length === 64) {
    // old contracts return bytes32
    const bytes = (s.match(/.{2}/g) ?? []).map(x => parseInt(x, 16)).filter(Boolean)
    return new TextDecoder().decode(Uint8Array.from(bytes))
  }
  const off = Number(BigInt('0x' + (s.slice(0, 64) || '0'))) * 2
  const len = Math.min(Number(BigInt('0x' + (s.slice(off, off + 64) || '0'))), 96)
  const data = s.slice(off + 64, off + 64 + len * 2)
  return new TextDecoder().decode(Uint8Array.from(data.match(/.{2}/g) ?? [], x => parseInt(x, 16)))
}

/** Reads an NFT contract on Ethereum: its name, and whether it is ERC-721 */
export async function readCollection(address: string): Promise<EchoSource> {
  const a = clean(address)
  if (!/^0x[0-9a-f]{40}$/.test(a)) throw new Error('Paste a contract address, or a link that has one (OpenSea, Etherscan).')
  if (isKLab(a)) throw new Error('That is THE K.LAB itself: K1N0 is the canvas here. Pick another collection.')
  const code = await rpc<string>('eth_getCode', [a, 'latest']).catch(() => { throw new Error('Ethereum could not be read right now. Try again in a minute.') })
  if (!code || code === '0x') throw new Error('No contract at this address on Ethereum. Paste the collection’s contract, not a wallet.')
  // a contract that refuses the question is not an ERC-721; a network that does not answer says nothing about it
  const is721 = await rpc<string>('eth_call', [{ to: a, data: '0x01ffc9a7' + bytes4(ERC721) }, 'latest']).then(h => h !== '0x' && BigInt(h || '0x0') === BigInt(1), e => {
    if (/revert|invalid opcode|out of gas|vm exception|execution/i.test(String((e as Error)?.message)) || (e as { data?: unknown })?.data) return false
    throw new Error('Ethereum could not be read right now. Try again in a minute.')
  })
  if (!is721) throw new Error('This contract is not an ERC-721 collection.')
  const name = await rpc<string>('eth_call', [{ to: a, data: '0x06fdde03' }, 'latest']).then(decodeName, () => '')
  const safe = HIDDEN_CHARS.test(name) ? '' : name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48)
  return { address: a, name: safe || `${a.slice(0, 6)}…${a.slice(-4)}` }
}
