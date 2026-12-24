// THE K.LAB on Ethereum: contract config, public reads (JSON-RPC) and the visitor's wallet
// (EIP-1193 / EIP-6963). No web3 library: a handful of calls, hand-encoded, keeps the Lab light.
// Pages import from here; the modules' own helpers (codec, call, send) stay inside this folder.
export * from './config'
export { rpc } from './rpc'
export { explain, short, eth } from './words'
export { ensureChain, waitTx, type Eip1193 } from './tx'
export * from './wallets'
export * from './k1n0'
export * from './pass'
export * from './agents'
export * from './paint'
export * from './access'
