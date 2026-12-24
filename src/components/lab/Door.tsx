'use client'
// The door of the on-chain side. A K1N0 opens all of it; a K1N0 Pass only the reveal, which is what a pass is for.
// Whoever has neither reads here what each of the two is, where a pass is found, and logs in.
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { PASS, short } from '@/lib/lab/chain'
import { MINT_PRICE_ETH } from '@/lib/lab/onchain'
import { useSession } from '@/lib/lab/session'
import DarkRoom from './DarkRoom'
import { WalletList } from './LabLogin'
import RevealWhen, { useReveal } from './RevealWhen'
import { Zt } from './Zt'

type Need = 'pass' | 'holder'
/** What is behind the door, for who may see it; the door, for everyone else */
export function Gate({ need, children }: { need: Need; children: ReactNode }) {
  const { access } = useSession()
  return access === 'holder' || (need === 'pass' && access === 'pass') ? children : <Door need={need} />
}

/** The two things people take for one another, one next to the other */
export function PassOrK1N0() {
  return (
    <dl className="door-two">
      <div><dt><Zt>K1N0 Pass</Zt></dt><dd><Zt>For one moment only. It reveals one K1N0, then it is used up. The number of a pass means nothing: you choose the number, the four colours and the title of your K1N0.</Zt></dd></div>
      <div><dt><Zt>K1N0</Zt></dt><dd><Zt>Yours to keep, on Ethereum. It opens the rest of this side of the Lab, and a place for your own art in KULTURA.</Zt></dd></div>
    </dl>
  )
}

export default function Door({ need }: { need: Need }) {
  const { access, account, logout, recheck } = useSession()
  const path = (usePathname() || '').replace(/^\/klab(?=\/|$)/, '')
  const me = account ? short(account) : ''
  const state = useReveal()
  const wake = need === 'holder' && access === 'pass' // the right key for another door
  return (
    <DarkRoom className="door" label={need === 'pass' ? 'Reveal your K1N0' : 'K1N0 · On-chain'} title={need === 'pass' ? 'K1N0 Pass' : 'Enter the creative lab of K1N0'}>
      <p className="soon__line"><Zt>{need === 'pass' ? 'Every K1N0 sleeps until someone switches on a light. A pass is that light.' : 'It opens with a K1N0: this side of the Lab belongs to the people who hold one.'}</Zt></p>
      <PassOrK1N0 />
      <div className="door-key" role="status">
        {access === 'checking' ? <p className="lab-note">{account ? `Reading ${me}…` : 'One moment…'}</p>
          : access === 'error' ? <p className="lab-error">Ethereum could not be read right now. <button type="button" className="tv-linkbtn" onClick={recheck}>Try again</button></p>
            : wake ? <p><Zt>{`${me} holds a K1N0 Pass. Reveal your K1N0 with it, and this door opens.`}</Zt></p>
              : access === 'none' ? <p><Zt>{`No K1N0 and no K1N0 Pass in ${me}.`}</Zt> <button type="button" className="tv-linkbtn" onClick={() => void logout()}>Use another wallet</button></p>
                : <p><Zt>{need === 'pass' ? 'Hold a pass, or a K1N0? Log in with its wallet.' : 'Hold one? Log in with its wallet.'}</Zt></p>}
        {(need === 'pass' || wake) && <RevealWhen state={state} />}
      </div>
      {access === 'out' && <WalletList />}
      <div className="lab-row">
        {wake ? <Link className="lab-btn lab-btn--primary" href="/reveal"><span><Zt>Reveal your K1N0</Zt></span> <span aria-hidden="true">→</span></Link>
          : PASS.dropUrl ? <a className="lab-btn lab-btn--primary" href={PASS.dropUrl} target="_blank" rel="noopener noreferrer">Get a pass on OpenSea ↗<span className="lab-sr"> (opens in a new tab)</span></a> : null}
        <Link className="lab-btn" href="/editor">Use the open tools</Link>
      </div>
      <p className="lab-note">
        {access === 'out' && <>Logging in only reads what the wallet holds: nothing is signed or sent. On a phone, open this page in your wallet app: <a href={`https://metamask.app.link/dapp/k1n0.art${path}`}>MetaMask</a> · <a href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`https://k1n0.art${path}`)}`}>Coinbase</a>. </>}
        {!wake && (PASS.live ? `A pass is ${MINT_PRICE_ETH} ETH, on OpenSea. ` : 'The pass is coming soon on OpenSea: the date will be announced on X. ')}
        {!wake && 'The open tools need neither.'}
      </p>
    </DarkRoom>
  )
}
