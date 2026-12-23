// Public reads through public RPCs: the visitor needs no wallet to look.
import { KLAB, KPAINT } from './config'

let rpcId = 0
export async function rpc<T = string>(method: string, params: unknown[]): Promise<T> {
  let last: unknown
  for (const url of KLAB.chain.rpcs) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }), signal: AbortSignal.timeout(7_000) })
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
  throw last instanceof Error && last.name !== 'TimeoutError' ? last : new Error('The network is not reachable.')
}
export const call = (data: string) => rpc('eth_call', [{ to: KLAB.address, data }, 'latest'])

export const callAt = (to: string, data: string) => rpc('eth_call', [{ to, data }, 'latest'])

export const kcall = (data: string) => rpc('eth_call', [{ to: KPAINT.address, data }, 'latest'])
