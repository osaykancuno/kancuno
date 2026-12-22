// Where THE K.LAB lives: the network, the K1N0 contract, the K1N0 Pass, agents, K PAINT, and their links.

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

// The curtain (user, 2026-12-22): until the launch the Lab shows nothing of its on-chain side. While this
// is closed, /reveal, /mine and /token show one "Coming soon" room (ComingSoon.tsx), the login, K1N0 mode
// in K Editor and "Paint your K1N0" in K Canvas are away, and every text keeps quiet about the details.
// It opens by itself with the pass (PASS_DEPLOYED); true here opens it earlier. To rehearse on this
// computer or a preview: NEXT_PUBLIC_KLAB_ONCHAIN=1.
const CURTAIN_UP = false
export const ONCHAIN = {
  get open(): boolean { return CURTAIN_UP || process.env.NEXT_PUBLIC_KLAB_ONCHAIN === '1' || PASS.live },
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
