'use client'
// Login / logout in THE K.LAB bar. Logging in = connecting a wallet: the Lab reads only the address
// (to find your K1N0 and your passes) and never sends anything without your confirmation in the
// wallet. Once logged in, the bar shows the address, with your K1N0, your passes and Logout.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { short } from '@/lib/lab/chain'
import type { Access } from '@/lib/lab/access'
import { useSession } from '@/lib/lab/session'
import { Zt } from './Zt'

/** The list of wallets to log in with (also used inside dialogs that need a login first) */
export function WalletList({ onDone }: { onDone?: (account: string) => void }) {
  const { wallets, login, status, error } = useSession()
  if (!wallets.length) {
    return (
      <p className="lab-note">
        To log in you need an Ethereum wallet: <a href="https://rabby.io/" target="_blank" rel="noopener noreferrer">Rabby</a>, <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">MetaMask</a> or <a href="https://rainbow.me/" target="_blank" rel="noopener noreferrer">Rainbow</a>.
      </p>
    )
  }
  return (
    <>
      <div className="mint__wallets" role="group" aria-label="Log in with a wallet">
        {wallets.map(w => (
          <button key={w.id} type="button" className="lab-btn" disabled={status === 'connecting'}
            onClick={async () => { const a = await login(w); if (a) onDone?.(a) }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {w.icon && <img src={w.icon} alt="" width={18} height={18} />} {w.name}
          </button>
        ))}
      </div>
      {status === 'connecting' && <p className="lab-status" role="status">Confirm in your wallet…</p>}
      {error && <p className="lab-error" role="alert">{error}</p>}
    </>
  )
}

/** What the wallet opens, in a line */
const WHAT: Partial<Record<Access, string>> = {
  checking: 'Reading what it holds…',
  none: 'No K1N0 and no K1N0 Pass here. The tools of the Lab need neither.',
  pass: 'Holds a K1N0 Pass: reveal your K1N0 with it, and the rest opens.',
  holder: 'Holds a K1N0: everything is open.',
  error: 'Ethereum could not be read right now.',
}

export default function LabLogin() {
  const { account, status, logout, access } = useSession()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    const click = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('keydown', key)
    window.addEventListener('mousedown', click)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('mousedown', click) }
  }, [open])
  useEffect(() => { if (account) setOpen(false) }, [account])

  return (
    <div ref={box} className="lab-login">
      <button ref={btn} type="button" className="lab-login__btn" data-in={!!account || undefined} aria-expanded={open} aria-controls="lab-login-menu"
        aria-label={account ? `Logged in as ${short(account)}: account menu` : 'Login'}
        onClick={() => setOpen(o => !o)} disabled={status === 'restoring'}>
        <i aria-hidden="true" />
        {/* phones: a person icon (the dot on it turns yellow once logged in); wider screens: the words */}
        <svg className="lab-login__icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6" /><path d="M4.8 19.5c.9-3.6 3.8-5.6 7.2-5.6s6.3 2 7.2 5.6" /></svg>
        <span className="lab-login__text">{status === 'restoring' ? '…' : account ? short(account) : 'Login'}</span>
      </button>
      {open && (
        <div id="lab-login-menu" className="lab-login__menu">
          {account ? (
            <>
              <span className="lab-label">Logged in as</span>
              <span className="lab-login__addr">{short(account)}</span>
              {WHAT[access] && <p className="lab-note"><Zt>{WHAT[access]}</Zt></p>}
              <nav className="lab-login__links" aria-label="Your account">
                {access === 'holder' && <Link href="/mine" onClick={() => setOpen(false)}><Zt>My K1N0</Zt></Link>}
                <Link href="/reveal" onClick={() => setOpen(false)}><Zt>{access === 'pass' ? 'Reveal your K1N0' : 'K1N0 Pass'}</Zt></Link>
              </nav>
              <button type="button" className="lab-btn lab-btn--sm lab-login__out" onClick={() => { void logout(); setOpen(false); btn.current?.focus() }}>Logout</button>
            </>
          ) : (
            <>
              <span className="lab-label">Login with your wallet</span>
              <p className="lab-note">The Lab only reads your address, to find your K1N0 and your passes. Nothing is ever sent without your confirmation in the wallet.</p>
              <WalletList />
            </>
          )}
        </div>
      )}
    </div>
  )
}
