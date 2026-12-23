// Where KULTURA keeps its works: a Redis database reached over https (Upstash, added to the project on
// Vercel, which sets these two variables by itself). Without it the room is open but nothing can be added.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || ''
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || ''
/** Something only this server knows, for hashes no one else can make */
export const SECRET = 'kultura|' + TOKEN
export const storeReady = () => !!URL_ && !!TOKEN

type Arg = string | number
async function post(path: string, body: unknown): Promise<unknown> {
  if (!storeReady()) throw new Error('No store')
  const r = await fetch(URL_.replace(/\/$/, '') + path, { method: 'POST', cache: 'no-store', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`Store: ${r.status}`)
  return r.json()
}
const one = (x: { result?: unknown; error?: string }) => { if (x.error) throw new Error('Store: ' + x.error); return x.result }
export const db = async <T = unknown>(...cmd: [string, ...Arg[]]) => one(await post('/', cmd) as { result?: unknown }) as T
/** Many commands in one trip, in order */
export async function dbAll<T = unknown>(cmds: [string, ...Arg[]][]): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < cmds.length; i += 200) out.push(...(await post('/pipeline', cmds.slice(i, i + 200)) as { result?: unknown }[]).map(x => one(x) as T))
  return out
}
/** Many commands that happen together or not at all */
export const dbTogether = async (cmds: [string, ...Arg[]][]) => { for (const x of await post('/multi-exec', cmds) as { result?: unknown }[]) one(x) }

/** HGETALL answers a flat list: name, value, name, value */
export const pairs = (flat: string[] | null): Record<string, string> => {
  const o: Record<string, string> = Object.create(null)
  for (let i = 0; i + 1 < (flat?.length ?? 0); i += 2) o[flat![i]] = flat![i + 1]
  return o
}
/** True while `key` was used at most `max` times in the last `seconds` */
export async function under(key: string, max: number, seconds: number): Promise<boolean> {
  const k = 'kult:n:' + key
  // the count first, then its end: a count can never be left without one
  const [n] = await dbAll<number>([['INCR', k], ['EXPIRE', k, seconds, 'NX']])
  return Number(n) <= max
}
