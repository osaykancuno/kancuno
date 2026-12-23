// The page's side of KULTURA's API.
import { API } from './types'

export class Refusal extends Error { constructor(message: string, public status: number) { super(message) } }
export async function ask<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(API + path, { method, headers: method === 'GET' ? undefined : { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}), signal: AbortSignal.timeout(65_000) })
  } catch { throw new Refusal('The Lab did not answer. Check your connection and try again.', 0) }
  const j = await r.json().catch(() => null) as (T & { error?: string }) | null
  if (!r.ok || !j) throw new Refusal(j?.error ?? 'The Lab did not answer. Try again in a moment.', r.status)
  return j
}
export const says = (e: unknown) => (e instanceof Refusal ? e.message : 'Something went wrong. Try again.')
/** A text as the hex wallets expect in personal_sign */
export const toHex = (t: string) => '0x' + Array.from(new TextEncoder().encode(t), b => b.toString(16).padStart(2, '0')).join('')
