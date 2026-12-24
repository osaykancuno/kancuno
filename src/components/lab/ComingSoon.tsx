// What stands in for the on-chain side of the Lab while ONCHAIN.open is false (chain/config.ts), and the one
// line about it in the tools: before the launch for everyone, after it for who has no K1N0 and no pass.
import Link from 'next/link'
import { ONCHAIN } from '@/lib/lab/chain/config'
import { LAUNCH, when } from '@/lib/lab/launch'
import DarkRoom from './DarkRoom'
import { Zt } from './Zt'

export default function ComingSoon() {
  return (
    <DarkRoom label="K1N0 · On-chain" title="Coming soon">
      <p className="soon__line"><Zt>Every K1N0 sleeps until someone switches on a light.</Zt></p>
      <p className="lab-note">{LAUNCH.reveal ? `It opens on ${when(LAUNCH.reveal)}.` : 'The date will be announced on X.'} Until then the Lab is open: create, remix and export, no wallet needed.</p>
      <div className="lab-row">
        <Link className="lab-btn lab-btn--primary" href="/editor">Enter the Lab <span aria-hidden="true">→</span></Link>
        <a className="lab-btn" href="https://x.com/OsayKancuno" target="_blank" rel="noopener noreferrer">Follow on X ↗<span className="lab-sr"> (opens in a new tab)</span></a>
      </div>
    </DarkRoom>
  )
}

/** The same, in one line: next to a design in the tools, where the reveal will be */
export function SoonLine() {
  return (
    <Link href="/reveal" className="soon-line">
      <span className="soon-line__blocks" aria-hidden="true"><i /><i /><i /></span>
      <span className="soon-line__name"><Zt>{ONCHAIN.open ? 'Make it a K1N0, on-chain' : 'K1N0 on-chain'}</Zt></span>
      <span className="lab-soon"><Zt>{ONCHAIN.open ? 'K1N0 Pass' : 'Coming soon'}</Zt></span>
    </Link>
  )
}
