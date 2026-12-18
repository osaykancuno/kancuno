// THE K.LAB on Ethereum: contract config, public reads (JSON-RPC) and the visitor's wallet
// (EIP-1193 / EIP-6963). No web3 library: a handful of calls, hand-encoded, keeps the Lab light.
import { coloursHex, encodeLook, toHex, type Colours, type Look } from './onchain'

const ENV_CHAIN = Number(process.env.NEXT_PUBLIC_KLAB_CHAIN_ID || 1)
const ENV_ADDRESS = (process.env.NEXT_PUBLIC_KLAB_ADDRESS || '').toLowerCase()

const CHAINS: Record<number, { name: string; hex: string; explorer: string; opensea: string; rpcs: string[] }> = {
  1: {
    name: 'Ethereum',
    hex: '0x1',
    explorer: 'https://etherscan.io',
    opensea: 'https://opensea.io/assets/ethereum',
    rpcs: ['https://ethereum-rpc.publicnode.com', 'https://cloudflare-eth.com', 'https://1rpc.io/eth'],
  },
  31337: {
    // a local Hardhat node, for testing the whole flow (NEXT_PUBLIC_KLAB_CHAIN_ID=31337)
    name: 'Local test chain',
    hex: '0x7a69',
    explorer: 'http://127.0.0.1:8545',
    opensea: 'http://127.0.0.1:8545',
    rpcs: ['http://127.0.0.1:8545'],
  },
  11155111: {
    name: 'Sepolia (test)',
    hex: '0xaa36a7',
    explorer: 'https://sepolia.etherscan.io',
    opensea: 'https://testnets.opensea.io/assets/sepolia',
    rpcs: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://rpc.sepolia.org'],
  },
}

// The KLab contract. Empty until it is deployed: the Lab then shows "Mint opens soon".
// After the deploy, put its address here (or in NEXT_PUBLIC_KLAB_ADDRESS).
const DEPLOYED: Record<number, string> = {
  1: '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f', // THE K.LAB (K1N0), deployed 2026-11-18; v1 (0x7d4bcc60eea0d7162dd127fcafcf4cc3795c4dc3) is closed and retired
  11155111: '0x0e8ae80b24eb212fc9e7232f53fb726af561dfd9', // test deployment of v2 with extensions (2026-11-18, before the K1N0 rename), owner: a throwaway test wallet
}

// The K1N0 Pass: minted on an OpenSea drop, revealed here into a K1N0 of the holder's design by
// KLabPassRedeem (a KLab extension). Empty until the drop and the redeem contract exist: the Lab
// then says the pass is coming soon. `fromBlock` = the block the pass contract was deployed in
// (where the search for a holder's passes starts); `drop` = the OpenSea drop page.
interface PassConfig { pass: string; redeem: string; is1155: boolean; passId1155?: number; fromBlock: number; drop: string }
const PASS_DEPLOYED: Record<number, PassConfig> = {}
const PASS_ENV: PassConfig | null = (() => {
  // a local or test setup: NEXT_PUBLIC_KLAB_PASS="pass,redeem,fromBlock"
  const [pass, redeem, from] = (process.env.NEXT_PUBLIC_KLAB_PASS || '').toLowerCase().split(',')
  return /^0x[0-9a-f]{40}$/.test(pass ?? '') && /^0x[0-9a-f]{40}$/.test(redeem ?? '')
    ? { pass, redeem, is1155: false, fromBlock: Number(from) || 0, drop: '' } : null
})()

export const KLAB = {
  chainId: ENV_CHAIN in CHAINS ? ENV_CHAIN : 1,
  get chain() { return CHAINS[this.chainId] },
  get address(): string { return /^0x[0-9a-f]{40}$/.test(ENV_ADDRESS) ? ENV_ADDRESS : (DEPLOYED[this.chainId] || '').toLowerCase() },
  get live(): boolean { return /^0x[0-9a-f]{40}$/.test(this.address) },
}

export const PASS = {
  get config(): PassConfig | null { return PASS_ENV ?? PASS_DEPLOYED[KLAB.chainId] ?? null },
  /** the pass exists and can be revealed here */
  get live(): boolean { return KLAB.live && !!this.config },
  /** where the pass is minted (the OpenSea drop), once it exists */
  get dropUrl(): string { return this.config?.drop || '' },
  /** where it is, in words: every page says it through this, so nothing is left to change when it comes out */
  get where(): string { return this.live ? 'on OpenSea' : 'coming soon on OpenSea' },
}
// Agents: KLabPassRedeem also registers every K1N0 it reveals as an ERC-8004 agent (through the ERC-8217
// adapter, bound to the K1N0) and opens its ERC-6551 wallet. On as soon as the pass is.
export const AGENT = {
  get live(): boolean { return PASS.live },
  get contract(): string { return PASS.config?.redeem ?? '' },
  /** The ERC-8004 identity registry on Ethereum, where agents have their number */
  registry: '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432',
}
/** The agent's public file (the route src/app/klab/agent), as KLabPassRedeem writes it on-chain */
export const agentFileUrl = (id: number) => `https://k1n0.art/agent/${id}`
export const agentUrl = (agentId: number) => `${KLAB.chain.explorer}/nft/${AGENT.registry}/${agentId}`
export const agentPageUrl = (id: number) => `https://agentnfts.io/c/mainnet/${KLAB.address}/${id}`

// K PAINT (KLabPaint, a KLab extension of update 6): holders save a K Canvas paint on their K1N0.
// Empty until it is deployed: K Canvas then says saving comes with the update.
const PAINT_DEPLOYED: Record<number, string> = {}
const PAINT_ENV = (process.env.NEXT_PUBLIC_KLAB_PAINT || '').toLowerCase()
export const KPAINT = {
  get address(): string { return /^0x[0-9a-f]{40}$/.test(PAINT_ENV) ? PAINT_ENV : (PAINT_DEPLOYED[KLAB.chainId] || '').toLowerCase() },
  get live(): boolean { return KLAB.live && /^0x[0-9a-f]{40}$/.test(this.address) },
}
export const txUrl = (hash: string) => `${KLAB.chain.explorer}/tx/${hash}`
export const tokenMarketUrl = (id: number | bigint) => `${KLAB.chain.opensea}/${KLAB.address}/${id}`
export const contractUrl = () => `${KLAB.chain.explorer}/address/${KLAB.address}`
/** The collection page on OpenSea (mainnet; on test networks, the contract page instead) */
export const COLLECTION_URL = 'https://opensea.io/collection/k1n0'
export const collectionUrl = () => (KLAB.chainId === 1 ? COLLECTION_URL : contractUrl())

// ── ABI (only what the Lab needs) ─────────────────────────────────────────
const SEL = {
  mint: 'c65f1d85', coloursTaken: '77040ad5', usedMap: '12ac3626', tokenURI: 'c87b56dd', dataOf: '871caa98',
  looksCount: '2832dfd0', lookAt: '3593cd58', setLook: 'c4f6a629', totalSupply: '18160ddd', price: 'a035b1fe',
  mintOpen: '24bbd049', ownerOf: '6352211e', isLookOperator: '39c9b1bf', balanceOf: '70a08231',
}
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const ERRORS: Record<string, string> = {
  '0x589ed34b': 'The mint is not open yet.',
  '0xf7760f25': 'The price changed. Try again.',
  '0x1f5439a9': 'K1N0 numbers go from 1 to 8,362.',
  '0x9ada7a4c': 'That number was just taken. Pick another one, or press Random.',
  '0xe26a2851': 'These colours were just minted by someone else. Change one colour to make your own.',
  '0xf9103a88': 'These colours do not make a K1N0: the background cannot be black, and the head needs colours apart from it.',
  '0x32f207a2': 'This look is not valid.',
  '0xd4f81c0a': 'The title can use letters, digits, spaces and - _ . \' ! # (32 at most); some names are reserved.',
  '0x79d93f49': 'This K1N0 does not exist.',
  '0xea8e4eb5': 'Only the holder of this K1N0 (or an app they chose) can change its look.',
}

const word = (n: bigint | number) => BigInt(n).toString(16).padStart(64, '0')
const left = (hex: string) => hex.replace(/^0x/, '').padEnd(64, '0') // bytesN, left-aligned
const encUint = (sel: string, n: number | bigint) => '0x' + sel + word(n)
const utf = (t: string) => Array.from(new TextEncoder().encode(t), v => v.toString(16).padStart(2, '0')).join('')
// mint(bytes4 colours, string title, bytes8 look, uint256 id)
function encMint(c: Colours, title: string, look: Look, id: number): string {
  const t = utf(title)
  return '0x' + SEL.mint + left(coloursHex(c)) + word(128) + left(encodeLook(look)) + word(id) +
    word(t.length / 2) + t.padEnd(Math.ceil(t.length / 64) * 64, '0')
}
const decUint = (h: string, i = 0) => BigInt('0x' + (h.slice(2 + i * 64, 66 + i * 64) || '0'))
function decBytes(h: string): Uint8Array {
  const s = h.slice(2)
  const off = Number(BigInt('0x' + s.slice(0, 64))) * 2
  const len = Number(BigInt('0x' + s.slice(off, off + 64)))
  const data = s.slice(off + 64, off + 64 + len * 2)
  return Uint8Array.from(data.match(/.{2}/g) ?? [], x => parseInt(x, 16))
}
const decString = (h: string) => new TextDecoder().decode(decBytes(h))

// ── Public reads, through public RPCs (the visitor needs no wallet to look) ─
let rpcId = 0
export async function rpc<T = string>(method: string, params: unknown[]): Promise<T> {
  let last: unknown
  for (const url of KLAB.chain.rpcs) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) })
      const j = await r.json()
      if (j.error) throw Object.assign(new Error(j.error.message), { data: j.error.data })
      return j.result as T
    } catch (e) {
      last = e
      // a revert (an error selector) is an answer, not a network problem; anything else: next RPC
      const d = (e as { data?: unknown }).data
      if (typeof d === 'string' && /^0x[0-9a-f]{8}/i.test(d)) throw e
    }
  }
  throw last instanceof Error ? last : new Error('The network is not reachable.')
}
const call = (data: string) => rpc('eth_call', [{ to: KLAB.address, data }, 'latest'])

export interface MintState { price: bigint; supply: number; open: boolean }
export async function readMintState(): Promise<MintState> {
  const [p, s, o] = await Promise.all([call('0x' + SEL.price), call('0x' + SEL.totalSupply), call('0x' + SEL.mintOpen)])
  return { price: decUint(p), supply: Number(decUint(s)), open: decUint(o) === BigInt(1) }
}
/** false when these colours are free, else the number of the K1N0 that has them (#0 included) */
export async function coloursTaken(c: Colours): Promise<number | false> {
  const h = await call('0x' + SEL.coloursTaken + left(coloursHex(c)))
  return decUint(h, 0) === BigInt(1) ? Number(decUint(h, 1)) : false
}
// usedMap() is a uint256[] of about 33 words (8,363 bits): never trust a bigger length from an RPC
const usedWords = (h: string) => Math.min(Number(BigInt('0x' + h.slice(64, 128))), 40)

// The numbers still free (1..8362), from the contract's map of used ones (one call)
export async function freeNumbers(): Promise<number[]> {
  const h = (await call('0x' + SEL.usedMap)).slice(2)
  const n = usedWords(h)
  const used = new Set<number>()
  for (let i = 0; i < n; i++) {
    const w = BigInt('0x' + h.slice(128 + i * 64, 192 + i * 64))
    if (w === BigInt(0)) continue
    for (let b = 0; b < 256; b++) if ((w >> BigInt(b)) & BigInt(1)) used.add(i * 256 + b)
  }
  const free: number[] = []
  for (let id = 1; id <= 8362; id++) if (!used.has(id)) free.push(id)
  return free
}

/** Whether K1N0 #id was minted, from the map of used numbers (no revert data needed) */
export async function isMinted(id: number): Promise<boolean> {
  const h = (await call('0x' + SEL.usedMap)).slice(2)
  const w = id >> 8
  if (w >= usedWords(h)) return false
  return ((BigInt('0x' + h.slice(128 + w * 64, 192 + w * 64)) >> BigInt(id & 255)) & BigInt(1)) === BigInt(1)
}

/** Every minted number, #0 included, from the contract's map of used ones (one call) */
export async function mintedNumbers(): Promise<number[]> {
  const h = (await call('0x' + SEL.usedMap)).slice(2)
  const n = usedWords(h)
  const ids: number[] = []
  for (let i = 0; i < n; i++) {
    const w = BigInt('0x' + h.slice(128 + i * 64, 192 + i * 64))
    if (w === BigInt(0)) continue
    for (let b = 0; b < 256; b++) if ((w >> BigInt(b)) & BigInt(1)) ids.push(i * 256 + b)
  }
  if (!ids.includes(0)) ids.unshift(0) // #0 is minted with the contract
  return ids
}

/** The K1N0 held by `who`: balanceOf says how many, then ownerOf over the minted numbers,
 *  a few at a time, stopping as soon as all of them are found. */
export async function ownedBy(who: string, onFound?: (ids: number[]) => void): Promise<number[]> {
  const me = who.toLowerCase()
  const total = Number(decUint(await call('0x' + SEL.balanceOf + word(BigInt(me)))))
  if (!total) return []
  const ids = await mintedNumbers()
  const found: number[] = []
  for (let i = 0; i < ids.length && found.length < total; i += 8) {
    const batch = ids.slice(i, i + 8)
    // every number in the map is minted, so ownerOf never reverts here: any error is the network,
    // and it must surface rather than silently drop a piece
    const owners = await Promise.all(batch.map(id => call(encUint(SEL.ownerOf, id))))
    owners.forEach((o, j) => { if (o.length >= 66 && '0x' + o.slice(-40).toLowerCase() === me) found.push(batch[j]) })
    onFound?.([...found])
  }
  return found
}

// ── The K1N0 Pass ─────────────────────────────────────────────────────────
const callAt = (to: string, data: string) => rpc('eth_call', [{ to, data }, 'latest'])

/** The K1N0 Passes `who` holds, ready to reveal (pass numbers; for an ERC-1155 pass, the same id
 *  once per pass held). An ERC-721 drop has no list of a holder's tokens: tokensOfOwner when the
 *  contract has it, else the pass's Transfer logs to `who`, each checked with ownerOf. */
export async function passesOf(who: string): Promise<number[]> {
  const cfg = PASS.config
  if (!cfg) return []
  const me = who.toLowerCase()
  if (cfg.is1155) {
    const id = cfg.passId1155 ?? 0
    const n = Number(decUint(await callAt(cfg.pass, '0x00fdd58e' + word(BigInt(me)) + word(id))))
    return Array.from({ length: Math.min(n, 50) }, () => id)
  }
  const total = Number(decUint(await callAt(cfg.pass, '0x' + SEL.balanceOf + word(BigInt(me)))))
  if (!total) return []
  try {
    const h = (await callAt(cfg.pass, '0x8462151c' + word(BigInt(me)))).slice(2) // ERC721AQueryable
    const n = Number(BigInt('0x' + h.slice(64, 128)))
    if (n === total) return Array.from({ length: n }, (_, i) => Number(BigInt('0x' + h.slice(128 + i * 64, 192 + i * 64))))
  } catch { /* not queryable: read the logs */ }
  const latest = Number(BigInt(await rpc<string>('eth_blockNumber', [])))
  const seen = new Set<number>()
  const STEP = 40_000 // public RPCs limit the block range of one log query
  for (let from = cfg.fromBlock; from <= latest; from += STEP) {
    const logs = await rpc<{ topics: string[] }[]>('eth_getLogs', [{
      address: cfg.pass, topics: [TRANSFER, null, '0x' + word(BigInt(me))],
      fromBlock: '0x' + from.toString(16), toBlock: '0x' + Math.min(latest, from + STEP - 1).toString(16),
    }])
    logs.forEach(l => { if (l.topics[3]) seen.add(Number(BigInt(l.topics[3]))) })
  }
  const mine: number[] = []
  for (const id of seen) {
    const o = await callAt(cfg.pass, encUint(SEL.ownerOf, id)).catch(() => '')
    if (o.length >= 66 && '0x' + o.slice(-40).toLowerCase() === me) mine.push(id)
  }
  return mine.sort((a, b) => a - b)
}

// abi.encode(bytes4 colours, string title, bytes8 look, uint256 id): the design a pass becomes
function encDesign(c: Colours, title: string, look: Look, id: number): string {
  const t = utf(title)
  return left(coloursHex(c)) + word(128) + left(encodeLook(look)) + word(id) + word(t.length / 2) + t.padEnd(Math.ceil(t.length / 64) * 64, '0')
}

/** Reveal: send pass #passId to the redeem contract with the design; K1N0 #id comes back in the
 *  same transaction (or nothing happens and the pass stays). */
export function sendReveal(w: Eip1193, from: string, passId: number, c: Colours, title: string, look: Look, id: number) {
  const cfg = PASS.config
  if (!cfg) throw Object.assign(new Error('The K1N0 Pass is not out yet.'), { explained: true })
  const design = encDesign(c, title, look, id)
  const bytes = word(design.length / 2) + design
  const data = cfg.is1155
    ? '0xf242432a' + word(BigInt(from)) + word(BigInt(cfg.redeem)) + word(passId) + word(1) + word(160) + bytes
    : '0xb88d4fde' + word(BigInt(from)) + word(BigInt(cfg.redeem)) + word(passId) + word(128) + bytes
  return send(w, { from, to: cfg.pass, data }, REVEAL_ERRORS)
}
const REVEAL_ERRORS: Record<string, string> = {
  '0xea8e4eb5': 'The reveal is not open yet. Keep your pass: it will work as soon as it opens.',
  '0x30f8b362': 'This is not a K1N0 Pass.',
  '0x41b77e37': 'One pass at a time: each pass becomes one K1N0.',
}

// ── The agent of a K1N0 ───────────────────────────────────────────────────
/** The ERC-8004 agent of K1N0 #id, or null when it has none */
export async function agentOf(id: number): Promise<number | null> {
  const h = await callAt(AGENT.contract, '0x6cb75a1e' + word(id))
  return decUint(h, 0) === BigInt(1) ? Number(decUint(h, 1)) : null
}
/** The wallet (ERC-6551 account) of K1N0 #id: its address never changes, open or not yet */
export async function walletOf(id: number): Promise<string> {
  return '0x' + (await callAt(AGENT.contract, '0x8f4e4321' + word(id))).slice(26)
}
/** Who revealed K1N0 #id, so who made its first look ('' when it was not revealed with a pass) */
export async function revealedBy(id: number): Promise<string> {
  const a = '0x' + (await callAt(AGENT.contract, '0x8702530b' + word(id))).slice(26)
  return BigInt(a) === BigInt(0) ? '' : a
}
export interface AgentInfo { agentId: number | null; wallet: string; open: boolean; balance: bigint; file: string }
/** Everything the Agent tab shows: the agent, the file it points to now, the wallet and the ETH in it */
export async function readAgent(id: number): Promise<AgentInfo> {
  const [agentId, wallet] = await Promise.all([agentOf(id), walletOf(id)])
  const [code, balance, file] = await Promise.all([
    rpc('eth_getCode', [wallet, 'latest']), rpc('eth_getBalance', [wallet, 'latest']),
    agentId === null ? '' : callAt(AGENT.registry, encUint(SEL.tokenURI, agentId)).then(decString),
  ])
  return { agentId, wallet, open: code.length > 2, balance: BigInt(balance), file }
}
/** Give its agent to a K1N0 that has none (#0, #1, or a reveal the registry did not answer): its holder sends it to the contract, which registers it, opens its
 *  wallet and sends it back in the same transaction (or nothing happens) */
export const sendWake = (w: Eip1193, from: string, id: number) =>
  send(w, { from, to: KLAB.address, data: '0x42842e0e' + word(BigInt(from)) + word(BigInt(AGENT.contract)) + word(id) }, {
    '0xe7105b21': 'This K1N0 is already an agent.',
    '0xf5f81109': 'The agent registry is not answering right now. Nothing changed: try again later.',
    '0xea8e4eb5': 'Only the holder of this K1N0 can do this.',
    '0xc6de3f25': 'Only the holder of this K1N0 can do this.',
  })

/** KLab.dataOf: colours (4) · look (8) · looks (2) · title — what the image and the 3D piece draw */
export async function dataOf(id: number): Promise<string> {
  return toHex(decBytes(await call(encUint(SEL.dataOf, id))))
}
export async function ownerOf(id: number): Promise<string> {
  return '0x' + (await call(encUint(SEL.ownerOf, id))).slice(26)
}
export async function tokenMeta(id: number): Promise<{ name: string; description: string; image: string; attributes: { trait_type: string; value: string | number }[] }> {
  const uri = decString(await call(encUint(SEL.tokenURI, id)))
  const b64 = uri.slice(uri.indexOf(',') + 1)
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0))))
}
export interface LookEntry { n: number; look: string; by: string; time: number }
export const HISTORY_SHOWN = 40
/** The latest looks of a K1N0 (up to HISTORY_SHOWN), oldest first: the look, who set it, when.
 * Read a few at a time so public RPCs are not flooded; `n` is the look's number in its whole story. */
export async function lookHistory(id: number): Promise<LookEntry[]> {
  const count = Number(decUint(await call(encUint(SEL.looksCount, id))))
  const first = Math.max(1, count - HISTORY_SHOWN + 1)
  const rows: LookEntry[] = []
  for (let n = first; n <= count; n += 8) {
    const batch = Array.from({ length: Math.min(8, count - n + 1) }, (_, i) => n + i)
    rows.push(...(await Promise.all(batch.map(v =>
      call('0x' + SEL.lookAt + word(id) + word(v)).then(h => ({
        n: v,
        look: '0x' + h.slice(2, 18),
        by: '0x' + h.slice(2 + 64 + 24, 2 + 128),
        time: Number(decUint(h, 2)),
      }))))))
  }
  return rows
}
/** How many looks in all (the last row's number) */
export const looksTotal = (h: LookEntry[]) => (h.length ? h[h.length - 1].n : 0)
/** May this address change the look of K1N0 #id? (the holder, or an app the holder made a look operator) */
export async function canSetLook(id: number, who: string): Promise<boolean> {
  const o = (await ownerOf(id)).toLowerCase()
  if (o === who.toLowerCase()) return true
  const op = await call('0x' + SEL.isLookOperator + word(BigInt(o)) + word(BigInt(who)))
  return decUint(op) === BigInt(1)
}

// ── Wallets (EIP-6963: every installed wallet announces itself) ───────────
export interface Eip1193 {
  request(a: { method: string; params?: unknown[] }): Promise<unknown>
  on?(event: string, cb: (...a: unknown[]) => void): void
  removeListener?(event: string, cb: (...a: unknown[]) => void): void
  disconnect?(): Promise<void>
}
export interface WalletInfo { id: string; name: string; icon: string; provider: Eip1193 }

// Wallets the Lab does not list (user choice): Magic Eden
const HIDDEN = /magic\s*eden|magiceden/i
// Rabby first, then MetaMask, then the rest; WalletConnect (any phone wallet, by QR or link) last
const rank = (w: WalletInfo) => (w.id === 'walletconnect' ? 9 : /rabby/i.test(w.id + w.name) ? 0 : /metamask/i.test(w.id + w.name) ? 1 : 5)

/** WalletConnect's project id (Reown Cloud). It is public by design (it ships in every page that uses
 *  it); Reown only accepts it from the domains allowed in the project. An env var can override it. */
const WC_PROJECT_ID = process.env.NEXT_PUBLIC_WC_PROJECT_ID || 'c085bed085b98c624c9a5ef64c33832f'
export const hasWalletConnect = /^[0-9a-f]{32}$/i.test(WC_PROJECT_ID)

// WalletConnect, loaded only when chosen (it is a large library): an EIP-1193 provider like the others
let wcProvider: Promise<Eip1193 & { connect(): Promise<void>; session?: unknown }> | null = null
function walletConnect(): WalletInfo {
  const load = () => (wcProvider ??= import('@walletconnect/ethereum-provider').then(m => m.EthereumProvider.init({
    projectId: WC_PROJECT_ID,
    chains: [KLAB.chainId],
    showQrModal: true,
    rpcMap: { [KLAB.chainId]: KLAB.chain.rpcs[0] },
    metadata: { name: 'THE K.LAB', description: 'K1N0 on Ethereum', url: typeof location === 'undefined' ? 'https://k1n0.art' : location.origin, icons: ['https://k1n0.art/klab/k1n0-mark.png'] },
  }) as unknown as Promise<Eip1193 & { connect(): Promise<void>; session?: unknown }>).catch(e => { wcProvider = null; throw e }))
  return {
    id: 'walletconnect',
    name: 'WalletConnect',
    icon: '',
    provider: {
      async request(a) {
        const p = await load()
        if (a.method === 'eth_requestAccounts' && !p.session) await p.connect() // opens the QR code / wallet list
        return p.request(a)
      },
      on(event, cb) { void load().then(p => p.on?.(event, cb)) },
      removeListener(event, cb) { void wcProvider?.then(p => p.removeListener?.(event, cb)) },
      async disconnect() { const p = await wcProvider?.catch(() => null); if (p?.session) await p.disconnect?.() },
    },
  }
}

export function discoverWallets(onChange: (w: WalletInfo[]) => void): () => void {
  const found = new Map<string, WalletInfo>()
  if (hasWalletConnect) found.set('walletconnect', walletConnect())
  let ready = false
  const emit = () => { ready = true; onChange([...found.values()].sort((a, b) => rank(a) - rank(b))) }
  const onAnnounce = (e: Event) => {
    const d = (e as CustomEvent).detail as { info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 }
    if (!d?.info || !d.provider) return
    if (HIDDEN.test(`${d.info.rdns} ${d.info.name}`)) return
    found.delete('injected') // a late announcement replaces the window.ethereum fallback
    found.set(d.info.rdns || d.info.uuid, { id: d.info.rdns || d.info.uuid, name: d.info.name, icon: d.info.icon, provider: d.provider })
    if (ready) emit()
  }
  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  // older wallets only inject window.ethereum. The list is first shown after the installed wallets
  // have had time to announce, so a quick click never picks WalletConnect over an installed wallet.
  const t = setTimeout(() => {
    const eth = (window as unknown as { ethereum?: Eip1193 & { isMetaMask?: boolean; isRabby?: boolean; isMagicEden?: boolean } }).ethereum
    const injectedOnly = [...found.keys()].every(k => k === 'walletconnect')
    if (injectedOnly && eth && !eth.isMagicEden) {
      found.set('injected', { id: 'injected', name: eth.isRabby ? 'Rabby' : eth.isMetaMask ? 'MetaMask' : 'Browser wallet', icon: '', provider: eth })
    }
    emit()
  }, 350)
  return () => { clearTimeout(t); window.removeEventListener('eip6963:announceProvider', onAnnounce) }
}

export async function connect(w: Eip1193): Promise<string> {
  const accounts = (await w.request({ method: 'eth_requestAccounts' })) as string[]
  if (!accounts?.length) throw new Error('No account was shared.')
  return accounts[0].toLowerCase()
}

export async function ensureChain(w: Eip1193) {
  const id = (await w.request({ method: 'eth_chainId' })) as string
  if (parseInt(id, 16) === KLAB.chainId) return
  try {
    await w.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: KLAB.chain.hex }] })
  } catch {
    throw new Error(`Switch your wallet to ${KLAB.chain.name} and try again.`)
  }
  // some wallets accept the switch but stay where they were: never send on another chain
  const now = (await w.request({ method: 'eth_chainId' })) as string
  if (parseInt(now, 16) !== KLAB.chainId) throw new Error(`Switch your wallet to ${KLAB.chain.name} and try again.`)
}

async function send(w: Eip1193, tx: { from: string; to: string; data: string; value?: string }, errors: Record<string, string> = {}): Promise<string> {
  // a dry run first: a clear reason instead of a failed transaction
  try {
    await rpc('eth_call', [tx, 'latest'])
  } catch (e) {
    const d = String((e as { data?: unknown }).data ?? '')
    throw Object.assign(new Error(errors[d.slice(0, 10)] ?? explain(e)), { explained: true })
  }
  // the wallet may have changed network since ensureChain: check again, and name the chain in the
  // transaction so a wallet on another network refuses it instead of sending the ETH there
  const now = (await w.request({ method: 'eth_chainId' })) as string
  if (parseInt(now, 16) !== KLAB.chainId) throw Object.assign(new Error(`Your wallet moved to another network. Switch it back to ${KLAB.chain.name} and try again.`), { explained: true })
  return (await w.request({ method: 'eth_sendTransaction', params: [{ ...tx, chainId: KLAB.chain.hex }] })) as string
}
export const sendMint = (w: Eip1193, from: string, c: Colours, title: string, look: Look, id: number, price: bigint) =>
  send(w, { from, to: KLAB.address, data: encMint(c, title, look, id), value: '0x' + price.toString(16) })
export const sendLook = (w: Eip1193, from: string, id: number, look: Look) =>
  send(w, { from, to: KLAB.address, data: '0x' + SEL.setLook + word(id) + left(encodeLook(look)) })

// ── K PAINT ───────────────────────────────────────────────────────────────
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
const hexOf = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
const encBytes = (b: Uint8Array) => word(b.length) + hexOf(b).padEnd(Math.ceil(b.length / 32) * 64, '0')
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

const kcall = (data: string) => rpc('eth_call', [{ to: KPAINT.address, data }, 'latest'])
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
export interface Worn { name: string; artist: string; edition: number; editions: number }
export async function wornSkin(id: number, skin: number): Promise<Worn> {
  const [s, sale, edition] = await Promise.all([skinInfo(skin), skinSale(skin), editionOf(id, skin)])
  return { name: s.name, artist: s.artist, edition, editions: sale.editions }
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

/** Waits for any transaction to be mined (true when it succeeded) */
export async function waitTx(hash: string, signal?: AbortSignal): Promise<{ logs: { address: string; topics: string[] }[] }> {
  for (let i = 0; i < 600; i++) {
    if (signal?.aborted) throw new Error('Stopped waiting.')
    const r = await rpc<{ status: string; logs: { address: string; topics: string[] }[] } | null>('eth_getTransactionReceipt', [hash]).catch(() => null)
    if (r) {
      if (r.status !== '0x1') throw new Error('The transaction failed on-chain.')
      return r
    }
    await new Promise(res => setTimeout(res, 3000))
  }
  throw new Error('Still pending. Check it on Etherscan.')
}

// Waits for the transaction; returns the new token id
export async function waitMinted(hash: string, signal?: AbortSignal): Promise<number> {
  const r = await waitTx(hash, signal)
  // the mint's own Transfer: from the K1N0 contract, from the zero address
  const log = r.logs.find(l => l.address.toLowerCase() === KLAB.address && l.topics[0] === TRANSFER && BigInt(l.topics[1] ?? '0x1') === BigInt(0))
  if (!log) throw new Error('Minted, but the token id was not found.')
  return Number(BigInt(log.topics[3]))
}

// Human words for wallet and contract errors
export function explain(e: unknown): string {
  const err = e as { code?: number; message?: string; explained?: boolean; data?: string | { data?: string; originalError?: { data?: string } } }
  if (err?.explained && err.message) return err.message // already in plain words
  if (err?.code === 4001) return 'You cancelled in your wallet. Nothing changed.'
  const data = typeof err?.data === 'string' ? err.data : err?.data?.data ?? err?.data?.originalError?.data
  if (data && ERRORS[data.slice(0, 10)]) {
    if (data.startsWith('0xe26a2851')) return `These colours are already K1N0 #${Number(BigInt('0x' + data.slice(10, 74)))}. Change one colour to make your own.`
    return ERRORS[data.slice(0, 10)]
  }
  const m = err?.message ?? ''
  if (/insufficient funds/i.test(m)) return 'Not enough ETH in this wallet for the price and the gas.'
  if (/user rejected|denied/i.test(m)) return 'You cancelled in your wallet. Nothing changed.'
  if (/request reset|modal closed|proposal expired/i.test(m)) return 'The connection was closed before a wallet joined. Nothing changed: try again when you are ready.'
  return m ? m.replace(/^.*?:\s*/, '').slice(0, 160) : 'Something went wrong. Nothing changed.'
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
export const eth = (wei: bigint) => {
  const s = (Number(wei) / 1e18).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')
  return `${s} ETH`
}
