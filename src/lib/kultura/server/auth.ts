// Who is asking. An artist signs one line of text with their wallet (EIP-4361, no transaction, no gas) and
// gets a session of two hours in a cookie that no script can read. The server writes the text, keeps it and
// uses it once, so a signature made for something else, or an old one, opens nothing.
import { createHash, randomBytes } from 'node:crypto'
import { secp256k1 } from '@noble/curves/secp256k1'
import { keccak_256 } from '@noble/hashes/sha3'
import { KLAB, rpc } from '@/lib/lab/chain'
import { db } from './store'

const HOURS = 2
export const COOKIE = '__Host-kultura'
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')
export const hash = (t: string) => createHash('sha256').update(t).digest('hex')
export const isAddress = (a: unknown): a is string => typeof a === 'string' && /^0x[0-9a-f]{40}$/.test(a)

/** The address with its capital letters (EIP-55), as EIP-4361 wants it */
export function checksum(a: string): string {
  const h = hex(keccak_256(Buffer.from(a.slice(2))))
  return '0x' + [...a.slice(2)].map((c, i) => (parseInt(h[i], 16) > 7 ? c.toUpperCase() : c)).join('')
}

export async function newMessage(address: string, host: string, origin: string): Promise<{ nonce: string; message: string }> {
  const nonce = randomBytes(16).toString('hex'), now = new Date()
  const message = `${host} wants you to sign in with your Ethereum account:\n${checksum(address)}\n\nEnter KULTURA to hang and manage your works. This is only a signature: it sends nothing and costs nothing.\n\nURI: ${origin}\nVersion: 1\nChain ID: ${KLAB.chainId}\nNonce: ${nonce}\nIssued At: ${now.toISOString()}\nExpiration Time: ${new Date(+now + 600_000).toISOString()}`
  await db('SET', 'kult:nonce:' + nonce, JSON.stringify({ address, message }), 'EX', 600)
  return { nonce, message }
}

const digest = (message: string) => { const b = Buffer.from(message); return keccak_256(Buffer.concat([Buffer.from(`\x19Ethereum Signed Message:\n${b.length}`), b])) }
function signer(d: Uint8Array, sig: string): string | null {
  if (!/^0x[0-9a-fA-F]{130}$/.test(sig)) return null
  try {
    const v = parseInt(sig.slice(130), 16), bit = v >= 27 ? v - 27 : v
    if (bit !== 0 && bit !== 1) return null
    const key = secp256k1.Signature.fromCompact(sig.slice(2, 130)).addRecoveryBit(bit).recoverPublicKey(d).toRawBytes(false)
    return '0x' + hex(keccak_256(key.slice(1))).slice(-40)
  } catch { return null }
}
/** A wallet that is a contract (Safe, smart wallets) says by itself whether a signature is its own: EIP-1271 */
async function contractAgrees(address: string, d: Uint8Array, sig: string): Promise<boolean> {
  if (await rpc('eth_getCode', [address, 'latest']) === '0x') return false
  const s = sig.slice(2)
  const data = '0x1626ba7e' + hex(d) + (64).toString(16).padStart(64, '0') + (s.length / 2).toString(16).padStart(64, '0') + s.padEnd(Math.ceil(s.length / 64) * 64, '0')
  return (await rpc('eth_call', [{ to: address, data }, 'latest']).catch(() => '')).toLowerCase() === '0x1626ba7e'.padEnd(66, '0')
}

/** Checks the signature and opens the session; null when it does not hold */
export async function openSession(nonce: string, signature: string): Promise<{ address: string; token: string } | null> {
  if (!/^[0-9a-f]{32}$/.test(nonce) || !/^0x([0-9a-fA-F]{2}){1,2048}$/.test(signature)) return null
  const raw = await db<string | null>('GETDEL', 'kult:nonce:' + nonce) // once
  if (!raw) return null
  const { address, message } = JSON.parse(raw) as { address: string; message: string }
  const d = digest(message)
  if (signer(d, signature) !== address && !(await contractAgrees(address, d, signature))) return null
  const token = randomBytes(32).toString('hex')
  await db('SET', 'kult:s:' + hash(token), address, 'EX', HOURS * 3600) // the database never sees the token itself
  return { address, token }
}
const tokenOf = (req: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('cookie') ?? '')?.[1]
export async function whoIs(req: Request): Promise<string | null> {
  const t = tokenOf(req)
  const a = t ? await db<string | null>('GET', 'kult:s:' + hash(t)) : null
  return isAddress(a) ? a : null
}
export async function closeSession(req: Request) { const t = tokenOf(req); if (t) await db('DEL', 'kult:s:' + hash(t)) }
export const cookie = (token: string | null) => `${COOKIE}=${token ?? ''}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${token ? HOURS * 3600 : 0}`
