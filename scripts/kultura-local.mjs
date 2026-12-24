// KULTURA on this computer, without its real database and without the real contract: a small stand-in for the
// Redis database (port 8079) and one for the K1N0 contract (port 8545). Nothing here reaches the network.
//   node scripts/kultura-local.mjs [works] [folder]     works = how many made-up works to hang at the start
//   (default 0); folder = pictures to use for them, 0.webp 1.webp …, with an optional titles.json
//   --store wallets.json: only the database, its works hung by these addresses, next to a real test chain on 8545
// Then build and start the site with the variables printed below. For scripts/kultura-check.mjs too, which
// changes who holds a K1N0 through POST http://127.0.0.1:8545/hold {"0x…": 1}.
import http from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

export const OWNER = '0x00000000000000000000000000000000000000aa', KLAB = '0x00000000000000000000000000000000000000b1'
export const ENV = { NEXT_PUBLIC_KULTURA: '1', NEXT_PUBLIC_KLAB_ONCHAIN: '1', NEXT_PUBLIC_KLAB_CHAIN_ID: '31337', NEXT_PUBLIC_KLAB_ADDRESS: KLAB, KV_REST_API_URL: 'http://127.0.0.1:8079', KV_REST_API_TOKEN: 'local' }

const data = new Map(), ends = new Map(), balances = new Map()
let owner = OWNER, down = false
const alive = k => { if (ends.has(k) && ends.get(k) <= Date.now()) { data.delete(k); ends.delete(k) } return data.get(k) }
const kind = (k, make) => { let v = alive(k); if (!v) data.set(k, (v = make())); return v }
const flat = m => [...(m ?? new Map())].flat()
const drop = k => { const had = alive(k) !== undefined; data.delete(k); ends.delete(k); return +had }
const CMD = {
  GET: k => alive(k) ?? null,
  MGET: (...ks) => ks.map(k => alive(k) ?? null),
  EXPIRE: (k, s) => (alive(k) === undefined || ends.has(k) ? 0 : (ends.set(k, Date.now() + s * 1000), 1)), // as with NX
  GETDEL: k => { const v = alive(k) ?? null; drop(k); return v },
  SET: (k, v, ...o) => {
    if (o.includes('NX') && alive(k) !== undefined) return null
    data.set(k, String(v)); ends.delete(k)
    const ex = o.indexOf('EX'); if (ex >= 0) ends.set(k, Date.now() + o[ex + 1] * 1000)
    return 'OK'
  },
  DEL: (...ks) => ks.reduce((n, k) => n + drop(k), 0),
  INCR: k => { const n = Number(alive(k) ?? 0) + 1; data.set(k, String(n)); return n },
  PERSIST: k => +ends.delete(k),
  RENAME: (a, b) => { if (alive(a) === undefined) throw new Error('ERR no such key'); data.set(b, data.get(a)); drop(a); return 'OK' },
  HSET: (k, f, v) => { const h = kind(k, () => new Map()), is = !h.has(f); h.set(f, String(v)); return +is },
  HSETNX: (k, f, v) => { const h = kind(k, () => new Map()); if (h.has(f)) return 0; h.set(f, String(v)); return 1 },
  HGETALL: k => flat(alive(k)),
  HDEL: (k, ...f) => f.reduce((n, x) => n + +(alive(k)?.delete(x) ?? false), 0),
  HINCRBY: (k, f, n) => { const h = kind(k, () => new Map()), v = Number(h.get(f) ?? 0) + n; h.set(f, String(v)); return v },
  SADD: (k, ...m) => { const s = kind(k, () => new Set()), a = s.size; m.forEach(x => s.add(x)); return s.size - a },
  SREM: (k, ...m) => m.reduce((n, x) => n + +(alive(k)?.delete(x) ?? false), 0),
  SMEMBERS: k => [...(alive(k) ?? [])],
  SISMEMBER: (k, m) => +(alive(k)?.has(m) ?? false),
}
const exec = ([c, ...a]) => { try { return { result: CMD[c.toUpperCase()](...a) } } catch (e) { return { error: e.message } } }

const w = n => BigInt(n).toString(16).padStart(64, '0'), hx = (v, bytes) => BigInt(v).toString(16).padStart(bytes * 2, '0')
// the K1N0 there are: number → { holder, title }. Its colours and its day come from its number
const kin = new Map([[0, { holder: OWNER, title: 'K4NCUN0' }]])
const page = (base, mask) => '00' + [...kin].filter(([id]) => id >= base && id < base + 256 && (mask >> BigInt(id - base)) & 1n).map(([id, k]) => hx(id, 2) + k.holder.slice(2) + ['00', hx(2 + id % 9, 1), hx(12 + id % 4, 1), hx(12 + id % 4, 1)].join('') + '0000000001004a64' + '0001' + hx(1.79e9 + id, 4) + hx(0, 10) + hx(k.title.length, 1) + Buffer.from(k.title, 'latin1').toString('hex')).join('')
const answer = (to, d) => {
  if (!to) { const [base, mask] = [d.slice(-128, -64), d.slice(-64)].map(x => BigInt('0x' + x)); return page(Number(base), mask) } // KinReader, sent as code
  if (d.startsWith('0x12ac3626')) return w(32) + w(33) + Array.from({ length: 33 }, (_, i) => w([...kin.keys()].filter(id => id > 0 && id >> 8 === i).reduce((m, id) => m | (1n << BigInt(id & 255)), 0n))).join('')
  if (d.startsWith('0x70a08231')) return w(balances.get('0x' + d.slice(34, 74)) ?? 0)
  if (d.startsWith('0x8da5cb5b')) return w(owner)
  if (d.startsWith('0x6b2f65b0') || d.startsWith('0x78041043')) return w(0) // no approved artist, no skins
  if (d.startsWith('0x82ad56cb')) {
    const h = d.slice(10), at = i => h.slice(i * 64, i * 64 + 64), n = Number(BigInt('0x' + at(1)))
    const calls = Array.from({ length: n }, (_, i) => { const e = 2 + Number(BigInt('0x' + at(2 + i))) / 32; return answer('many', '0x' + h.slice((e + 4) * 64, (e + 4) * 64 + 72)) })
    return w(32) + w(n) + calls.map((_, i) => w(n * 32 + i * 128)).join('') + calls.map(c => w(1) + w(64) + w(32) + c).join('')
  }
  return ''
}
const rpc = ({ id, method, params }) => ({ jsonrpc: '2.0', id, result: method === 'eth_call' ? '0x' + answer(params[0].to, params[0].data.toLowerCase()) : method === 'eth_chainId' ? '0x7a69' : '0x' })

const serve = (port, reply) => new Promise((ok, no) => http.createServer((req, res) => {
  let t = ''
  res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', '*')
  req.on('data', d => { t += d }).on('end', () => {
    if (req.method === 'OPTIONS') return res.end()
    const out = reply(req.url, t ? JSON.parse(t) : null)
    if (out === undefined) { res.statusCode = 500; return res.end('{}') }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out))
  })
}).on('error', no).listen(port, '127.0.0.1', ok))

// made-up works, so that the room can be judged full: shapes and colours of our own, no one's art
const seeded = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
function art(n) {
  const r = seeded(n * 7919), pick = a => a[Math.floor(r() * a.length)]
  const [W, H] = pick([[1200, 1200], [1200, 900], [900, 1200], [1280, 720], [800, 1200]])
  const hue = r() * 360, c = (l, k = 0) => `hsl(${(hue + k + r() * 46) % 360} ${45 + r() * 50}% ${l}%)`
  let s = `<rect width="${W}" height="${H}" fill="${c(12 + r() * 76)}"/>`
  const style = n % 5
  for (let i = 0; i < [16, 60, 26, 90, 9][style]; i++) {
    const x = r() * W, y = r() * H, z = r()
    if (style === 0) s += `<circle cx="${x}" cy="${y}" r="${30 + z * 300}" fill="${c(20 + r() * 65, i * 9)}" opacity="${0.4 + r() * 0.6}"/>`
    if (style === 1) s += `<path d="M0 ${y} Q ${x} ${y - 300 + z * 600} ${W} ${r() * H}" fill="none" stroke="${c(35 + r() * 55, i * 3)}" stroke-width="${2 + z * 20}"/>`
    if (style === 2) s += `<rect x="${x - 150}" y="${y - 150}" width="${60 + z * 380}" height="${60 + r() * 380}" fill="${c(15 + r() * 75, i * 14)}"/>`
    if (style === 3) s += `<rect x="${(i % 10) * W / 10}" y="${Math.floor(i / 10) * H / 9}" width="${W / 10 + 1}" height="${H / 9 + 1}" fill="${c(10 + r() * 80, i)}"/>`
    if (style === 4) s += `<polygon points="${x},${y} ${r() * W},${r() * H} ${r() * W},${r() * H}" fill="${c(20 + r() * 65, i * 24)}" opacity="0.86"/>`
  }
  return { W, H, svg: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${s}</svg>`) }
}
const NAMES = ['Iris Calder', 'Mira Vale', 'Ozo', 'Kestrel', 'Lina Forte', 'Tau Bianchi', 'Noor', 'Pixel Moth', 'R. Adeyemi', 'Sable', 'Juno Park', 'Wren']
async function seed(count, folder, wallets) {
  const titles = folder && existsSync(join(folder, 'titles.json')) ? JSON.parse(readFileSync(join(folder, 'titles.json'), 'utf8')) : []
  const one = async i => {
    const wallet = wallets?.[Math.floor(i / 3) % wallets.length].toLowerCase() ?? '0x' + createHash('sha1').update('artist' + Math.floor(i / 3)).digest('hex'), slot = 's' + (i % 3), id = randomBytes(16).toString('hex')
    const drawn = folder ? null : art(i + 1), img = sharp(folder ? join(folder, i + '.webp') : drawn.svg)
    const { W, H } = drawn ?? await img.metadata().then(m => ({ W: m.width, H: m.height }))
    const [l, s, st] = await Promise.all([img.clone().webp({ quality: 80 }).toBuffer(), img.clone().resize(256, 256, { fit: 'inside' }).webp({ quality: 80 }).toBuffer(), img.clone().resize(64).stats()])
    const colour = '#' + ['r', 'g', 'b'].map(k => st.dominant[k].toString(16).padStart(2, '0')).join('')
    const url = `https://opensea.io/item/ethereum/0x${'0'.repeat(39)}1/${i}`
    balances.set(wallet, 1); if (i % 3 === 0) kin.set(2 + i, { holder: wallet, title: `Number ${i}` })
    CMD.SET(`kult:i:${id}:s`, s.toString('base64')); CMD.SET(`kult:i:${id}:l`, l.toString('base64')); CMD.SET('kult:id:' + id, wallet)
    CMD.SADD('kult:wallets', wallet); CMD.HSET('kult:w:' + wallet, slot, JSON.stringify({ id, url, platform: 'OpenSea', title: titles[i] ?? `Made-up work ${i + 1}`, w: W, h: H, colour, nft: 'local:' + i, at: Date.now() - i * 1000 }))
    const k = Math.floor(i / 3)
    CMD.HSET('kult:w:' + wallet, 'p', JSON.stringify({ key: 'k' + k, name: NAMES[k % NAMES.length] + (k >= NAMES.length ? ' ' + (Math.floor(k / NAMES.length) + 1) : ''), x: '', ...(k % 2 ? {} : { tie: 1 }) }))
  }
  for (let i = 0; i < count; i += 8) await Promise.all(Array.from({ length: Math.min(8, count - i) }, (_, k) => one(i + k)))
}

export async function startLocal(count = 0, folder = '', wallets = null) {
  await seed(count, folder, wallets)
  await serve(8079, (url, b) => (down ? undefined : url === '/' ? exec(b) : b.map(exec)))
  if (wallets) return
  await serve(8545, (url, b) => {
    if (b === null) return {} // a browser looking in
    if (url === '/hold') { for (const [a, n] of Object.entries(b)) balances.set(a.toLowerCase(), n); return {} }
    if (url === '/kin') { for (const [id, k] of Object.entries(b)) kin.set(Number(id), k); return {} }
    if (url === '/owner') { owner = b.toLowerCase(); return {} }
    if (url === '/down') { down = b; return {} }
    if (url === '/age') { for (const [a, t] of alive('kult:gone') ?? []) data.get('kult:gone').set(a, String(t - b)); return {} }
    if (url === '/keys') return [...data.keys()].filter(k => alive(k) !== undefined)
    if (url === '/forget') { for (const k of [...data.keys()]) if (k.startsWith('kult:n:') || k === 'kult:wall') drop(k); return {} }
    return Array.isArray(b) ? b.map(rpc) : rpc(b)
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--store')
  await startLocal(Number(process.argv[2]) || 0, process.argv[3], at > 0 ? JSON.parse(readFileSync(process.argv[at + 1], 'utf8')) : null)
  console.log('KULTURA local stand-ins are up.\n' + Object.entries(ENV).map(([k, v]) => `${k}=${v}`).join('\n'))
}
