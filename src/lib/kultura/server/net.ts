// The only way KULTURA's server reads from the outside. It opens nothing but the hosts of the list below,
// over https, at a public address, again at every redirect; it stops at a size and at a time. So a link, or
// what an NFT says about itself, can never send it to an unknown site or into a private network.
import { lookup as dnsLookup } from 'node:dns'
import { request } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib'

/** The public IPFS gateways asked for a file, one a little after the other */
export const IPFS = ['https://ipfs.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/', 'https://dweb.link/ipfs/', 'https://4everland.io/ipfs/']

const EXACT = new Set(['opensea.io', 'api.opensea.io', 'ipfs.io', 'gateway.pinata.cloud', 'dweb.link', '4everland.io', 'arweave.net', 'api.tzkt.io', 'res.cloudinary.com',
  'api.artblocks.io', 'token.artblocks.io', 'media.artblocks.io', 'media-proxy.artblocks.io', 'ipfs.pixura.io', 'superrare-artworks.imgix.net', 'pixura.imgix.net', 'cache.teia.rocks'])
const UNDER = ['.seadn.io', '.ipfs.dweb.link', '.ipfs.4everland.io', '.arweave.net', '.raribleuserdata.com', '.zora.co', '.manifold.xyz', '.transientusercontent.xyz']
export const allowed = (host: string) => EXACT.has(host) || UNDER.some(s => host.endsWith(s))

const PRIVATE = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) PRIVATE.addSubnet(net, bits, 'ipv4')
/** An address anyone can reach: not this machine, not a private network, not a cloud's own service */
export function isPublic(ip: string): boolean {
  const v = isIP(ip)
  if (v === 4) return !PRIVATE.check(ip, 'ipv4')
  // only the global range of IPv6, without the parts of it that wrap an IPv4 address (6to4, Teredo) or are for examples
  return v === 6 && /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002|2001:0{0,4}|2001:0?db8):/i.test(ip)
}

// the address is checked where the connection takes it from: a name cannot answer one thing now and another later
const safeLookup: LookupFunction = (host, options, done) => {
  dnsLookup(host, { ...options, all: true }, (err, list) => {
    if (err) return done(err, '', 4)
    const good = list.filter(a => isPublic(a.address))
    if (!good.length) return done(Object.assign(new Error('Not a public address'), { code: 'EACCES' }), '', 4)
    if ((options as { all?: boolean }).all) (done as unknown as (e: null, a: typeof good) => void)(null, good)
    else done(null, good[0].address, good[0].family)
  })
}

interface Got { body: Buffer; type: string }
function once(url: URL, max: number, signal: AbortSignal): Promise<Got | { to: string }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { lookup: safeLookup, signal, agent: false, headers: { 'user-agent': 'Mozilla/5.0 (compatible; KulturaPreview/1.0)', accept: '*/*', 'accept-encoding': 'identity' } }, res => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) { res.destroy(); return resolve({ to: res.headers.location }) }
      if (status !== 200) { res.destroy(); return reject(new Error(`${url.hostname} answered ${status}`)) }
      const parts: Buffer[] = []
      let size = 0
      res.on('data', (b: Buffer) => { size += b.length; if (size > max) { reject(new Error('Too large')); req.destroy() } else parts.push(b) })
      res.on('error', reject)
      res.on('aborted', () => reject(new Error('Cut short')))
      res.on('end', () => {
        try {
          const raw = Buffer.concat(parts), enc = res.headers['content-encoding'], cap = { maxOutputLength: max }
          const body = enc === 'gzip' ? gunzipSync(raw, cap) : enc === 'br' ? brotliDecompressSync(raw, cap) : enc === 'deflate' ? inflateSync(raw, cap) : raw
          resolve({ body, type: String(res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() })
        } catch (e) { reject(e) }
      })
    })
    req.on('error', reject)
    req.end()
  })
}

/** Reads one address, following its redirects as long as they stay inside the list */
export async function read(from: string, max: number, signal: AbortSignal): Promise<Got> {
  let url = new URL(from)
  for (let hop = 0; hop < 5; hop++) {
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !allowed(url.hostname)) throw new Error('Not on the list')
    const r = await once(url, max, signal)
    if (!('to' in r)) return r
    url = new URL(r.to, url)
  }
  throw new Error('Too many redirects')
}

/** The first of these addresses that answers; each starts a little after the one before, or as soon as that fails */
export async function readFirst(urls: string[], max: number, ms: number): Promise<Got> {
  if (!urls.length) throw new Error('Nothing to read')
  const stop = new AbortController()
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(ms)])
  return new Promise<Got>((resolve, reject) => {
    let next = 0, open = 0, over = false, timer: ReturnType<typeof setTimeout>
    const end = (f: () => void) => { if (over) return; over = true; clearTimeout(timer); f(); stop.abort() }
    const start = () => {
      clearTimeout(timer)
      if (over || next >= urls.length) return
      open++
      read(urls[next++], max, signal).then(g => end(() => resolve(g)), e => { open--; if (signal.aborted || (next >= urls.length && !open)) end(() => reject(e)); else start() })
      timer = setTimeout(start, 1500)
    }
    start()
  })
}
