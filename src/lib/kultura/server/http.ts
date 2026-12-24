// What every address of KULTURA's API does first: is the room open, does the request come from our own page,
// is it small, is it not too often, and who is it. Errors say what to do, never what happened inside.
import { KULTURA } from '../open'
import { createHmac } from 'node:crypto'
import { Busy } from './art'
import { whoIs } from './auth'
import { hasPlace, keeperWallet } from './holders'
import { SECRET, storeReady, under } from './store'
import { Refused } from './works'

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } })
export const fail = (error: string, status: number) => json({ error }, status)
export const host = (req: Request) => req.headers.get('host') ?? ''

/** Who is calling, for the limits only: a keyed hash that changes every day, never the address itself */
export const visitor = (req: Request) => {
  let ip = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? ''
  if (ip.includes(':') && !ip.includes('.')) { const [a, b = ''] = ip.split('::'); const h = a.split(':'); ip = [...h, ...Array(Math.max(0, 8 - h.length - (b ? b.split(':').length : 0))).fill('0')].slice(0, 4).join(':') } // one home, one /64
  return createHmac('sha256', SECRET).update(`${new Date().toISOString().slice(0, 10)}|${ip}`).digest('hex').slice(0, 24)
}

type Body = Record<string, unknown>
interface Ask { req: Request; body: Body; who: string }
interface Rules { who?: 'holder' | 'keeper' | 'signed'; limit: [name: string, times: number, seconds: number]; body?: boolean }

export async function handle(req: Request, rules: Rules, run: (a: Ask) => Promise<Response>): Promise<Response> {
  if (!KULTURA.open) return fail('KULTURA opens soon.', 404)
  if (!storeReady()) return fail('KULTURA cannot take works yet.', 503)
  try {
    if (req.method !== 'GET') {
      // only our own page: another site cannot make a visitor's browser do anything here
      const from = req.headers.get('origin')
      if (!from || !URL.canParse(from) || new URL(from).host !== host(req) || (req.headers.get('sec-fetch-site') ?? 'same-origin') !== 'same-origin') return fail('Not from here.', 403)
      if (!/^application\/json\b/.test(req.headers.get('content-type') ?? '')) return fail('Not readable.', 415)
    }
    const [name, times, seconds] = rules.limit
    // a whole mobile network can share one address: where a wallet signs in it has its own limit (below), and the
    // address one that only a machine reaches
    if (!(await under(`${name}:${visitor(req)}`, rules.who ? times * 20 : times, seconds))) return fail('Too many tries. Wait a few minutes.', 429)
    let body: Body = {}
    if (rules.body) {
      if (Number(req.headers.get('content-length') ?? 0) > 8192) return fail('Too long.', 413)
      const text = await req.text()
      if (text.length > 8192) return fail('Too long.', 413)
      try { const v = JSON.parse(text) as unknown; if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; body = v as Body } catch { return fail('Not readable.', 400) }
    }
    let who = ''
    if (rules.who) {
      who = await whoIs(req) ?? ''
      if (!who) return fail('Sign in again.', 401)
      if (rules.who === 'holder' && !(await hasPlace(who))) return fail('This wallet holds no K1N0.', 403)
      if (rules.who === 'keeper' && who !== await keeperWallet()) return fail('Not for this wallet.', 403)
      // and for each wallet too, wherever it calls from
      if (!(await under(`${name}:${who}`, times, seconds))) return fail('Too many tries. Wait a few minutes.', 429)
    }
    return await run({ req, body, who })
  } catch (e) {
    if (e instanceof Refused) return fail(e.message, 409)
    if (e instanceof Busy) return fail('Many artists are hanging works right now. Try again in half a minute.', 503)
    console.error('kultura', e instanceof Error ? e.message : e)
    return fail('Something did not answer. Try again in a moment.', 503)
  }
}
