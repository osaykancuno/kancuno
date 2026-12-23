// Public reads through public RPCs: the visitor needs no wallet to look.
import { KLAB, KPAINT } from './config'

let rpcId = 0
const n = KLAB.chain.rpcs.length, PATIENCE = 2_500, LIMIT = 9_000
// the node that answered last goes first for a minute: a node that stands still is waited for once, not at each read
let good = { i: 0, until: 0 }

async function ask<T>(i: number, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(KLAB.chain.rpcs[i], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }), signal: AbortSignal.timeout(LIMIT) })
  const j = await r.json()
  if (j?.error) throw Object.assign(new Error(j.error.message), { data: j.error.data })
  // "too many requests" may come as a well-formed answer with nothing in it: that is not a result
  if (!r.ok || j?.result === undefined) throw new Error('The network is busy.')
  return j.result as T
}
/** One read. A node that refuses hands over to the next at once, a slow one gets company after a moment: the first answer wins */
export function rpc<T = string>(method: string, params: unknown[]): Promise<T> {
  return new Promise<T>((ok, no) => {
    const first = Date.now() < good.until ? good.i : 0
    let tried = 0, open = 0, over = false, timer: ReturnType<typeof setTimeout> | undefined
    const end = (f: () => void) => { if (!over) { over = true; clearTimeout(timer); f() } }
    const next = () => {
      clearTimeout(timer)
      if (over || tried >= n) return
      const i = (first + tried++) % n
      open++
      if (tried < n) timer = setTimeout(next, PATIENCE)
      ask<T>(i, method, params).then(v => end(() => { good = { i, until: i ? Date.now() + 60_000 : 0 }; ok(v) }), e => {
        open--
        // a revert (an error selector) is an answer, not a network problem; anything else: next RPC
        const d = (e as { data?: unknown }).data
        if (typeof d === 'string' && /^0x[0-9a-f]{8}/i.test(d)) return end(() => no(e))
        if (tried < n) next()
        else if (!open) end(() => no(e instanceof Error && e.name !== 'TimeoutError' ? e : new Error('The network is not reachable.')))
      })
    }
    next()
  })
}
export const call = (data: string) => rpc('eth_call', [{ to: KLAB.address, data }, 'latest'])

export const callAt = (to: string, data: string) => rpc('eth_call', [{ to, data }, 'latest'])

export const kcall = (data: string) => rpc('eth_call', [{ to: KPAINT.address, data }, 'latest'])
