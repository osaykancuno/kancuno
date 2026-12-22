// Transactions: the right network, a dry run first, then the visitor's wallet signs.
import { KLAB } from './config'
import { rpc } from './rpc'
import { explain } from './words'

export interface Eip1193 {
  request(a: { method: string; params?: unknown[] }): Promise<unknown>
  on?(event: string, cb: (...a: unknown[]) => void): void
  removeListener?(event: string, cb: (...a: unknown[]) => void): void
  disconnect?(): Promise<void>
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

export async function send(w: Eip1193, tx: { from: string; to: string; data: string; value?: string }, errors: Record<string, string> = {}): Promise<string> {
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
