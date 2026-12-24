'use client'
// Login to THE K.LAB = a wallet connection the whole Lab shares and remembers. There is no server
// and no account: the Lab only keeps which wallet was used and its address (localStorage), and on
// the next visit asks that wallet, silently, whether it is still connected (eth_accounts: no popup).
// Logout forgets it here and, where the wallet allows, ends the connection there too.
// It also knows what the wallet opens in the on-chain side (access.ts).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ask } from '@/lib/kultura/client'
import { KULTURA } from '@/lib/kultura/open'
import { useOpens, type Access } from './access'
import { connect, discoverWallets, explain, ONCHAIN, type WalletInfo } from './chain'

const KEY = 'klab:wallet:v1'
interface Saved { id: string; account: string }
/** Only while the bar has a login (and so a way out of it): until then a wallet read in Echo is forgotten with the page */
const keep = (s: Saved) => { if (ONCHAIN.open) try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } }
const read = (): Saved | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as Saved | null
    return v && typeof v.id === 'string' && /^0x[0-9a-f]{40}$/.test(v.account) ? v : null
  } catch { return null }
}

/** KULTURA's own session ends together with the login */
const leaveKultura = () => { if (KULTURA.open) void ask('DELETE', '/session').catch(() => undefined) }

export interface Session {
  /** the wallets this browser offers (installed ones, then WalletConnect) */
  wallets: WalletInfo[]
  /** the logged-in address (lower case), or null */
  account: string | null
  /** the wallet behind it */
  wallet: WalletInfo | null
  /** 'restoring' while a remembered login is checked, 'connecting' while the wallet asks */
  status: 'idle' | 'restoring' | 'connecting'
  error: string
  /** connect (asks the wallet); returns the address, or null if it did not work (see error) */
  login(w: WalletInfo): Promise<string | null>
  logout(): Promise<void>
  /** what this wallet opens in the on-chain side */
  access: Access
  /** ask again (after an error) */
  recheck(): void
  /** a reveal has just ended here: this wallet holds a K1N0, whatever a node that is behind says */
  revealed(who: string): void
  /** nothing that is open now closes until the function it answers with is called: a reveal in the middle of its
   *  transaction does not vanish because the wallet moved to another account */
  keepOpen(): () => void
}

const Ctx = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [wallets, setWallets] = useState<WalletInfo[]>([])
  const [account, setAccount] = useState<string | null>(null)
  const [wallet, setWallet] = useState<WalletInfo | null>(null)
  const [status, setStatus] = useState<Session['status']>('idle')
  const [error, setError] = useState('')
  const restored = useRef(false)
  const [settled, setSettled] = useState(false) // whether a remembered login came back is known

  useEffect(() => discoverWallets(setWallets), [])

  // follow the wallet: another account chosen there, or the site disconnected from there
  useEffect(() => {
    const p = wallet?.provider
    if (!p?.on) return
    const onAccounts = (...a: unknown[]) => {
      const list = a[0] as string[] | undefined
      const next = list?.[0]?.toLowerCase()
      if (next) {
        setAccount(next)
        keep({ id: wallet!.id, account: next })
      } else {
        setAccount(null)
        setWallet(null)
        localStorage.removeItem(KEY)
        leaveKultura()
      }
    }
    p.on('accountsChanged', onAccounts)
    return () => p.removeListener?.('accountsChanged', onAccounts)
  }, [wallet])

  // a remembered login: once the wallets have announced themselves, ask the same one quietly
  useEffect(() => {
    if (restored.current || !wallets.length || !ONCHAIN.open) return // closed: no login in the bar, so no way out of one either
    const saved = read()
    if (!saved) { restored.current = true; setSettled(true); return }
    const w = wallets.find(x => x.id === saved.id)
    if (!w) return // that wallet may announce itself a little later: try again when it does
    restored.current = true
    setStatus('restoring')
    w.provider.request({ method: 'eth_accounts' }).then(a => {
      const list = ((a as string[]) || []).map(x => x.toLowerCase())
      const now = list.includes(saved.account) ? saved.account : list[0]
      if (now) { setAccount(now); setWallet(w); keep({ id: w.id, account: now }) }
      else localStorage.removeItem(KEY)
    }, () => undefined).finally(() => { setStatus('idle'); setSettled(true) })
  }, [wallets])
  // no wallet in this browser, or the remembered one does not show up, or never answers
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), read() ? 3000 : 0)
    return () => clearTimeout(t)
  }, [])

  const { opens, recheck, revealed } = useOpens(account)
  const real: Access = !ONCHAIN.open ? 'out' : account ? opens ?? 'checking' : settled ? 'out' : 'checking'
  const [kept, setKept] = useState<Access | null>(null)
  const access = kept ?? real, latest = useRef(access)
  latest.current = access
  const keepOpen = useCallback(() => { setKept(latest.current); return () => setKept(null) }, [])

  const login = useCallback(async (w: WalletInfo) => {
    setError('')
    setStatus('connecting')
    try {
      const a = await connect(w.provider)
      setAccount(a)
      setWallet(w)
      keep({ id: w.id, account: a })
      return a
    } catch (e) {
      setError(explain(e))
      return null
    } finally {
      setStatus('idle')
    }
  }, [])

  const logout = useCallback(async () => {
    const p = wallet?.provider
    setAccount(null)
    setWallet(null)
    setError('')
    localStorage.removeItem(KEY)
    leaveKultura()
    try {
      if (p?.disconnect) await p.disconnect() // WalletConnect: end the session on the phone too
      else await p?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }) // where supported
    } catch { /* the wallet keeps its own list: the Lab has forgotten it all the same */ }
  }, [wallet])

  const value = useMemo<Session>(() => ({ wallets, account, wallet, status, error, login, logout, access, recheck, revealed, keepOpen }), [wallets, account, wallet, status, error, login, logout, access, recheck, revealed, keepOpen])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession(): Session {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSession needs SessionProvider')
  return s
}
