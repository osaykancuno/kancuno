'use client'
// Reveal: where a K1N0 Pass becomes a K1N0. The pass is minted on OpenSea; here the holder logs in,
// sees their passes and goes to the Lab to design the K1N0 each one becomes. The reveal itself is the
// "Reveal this K1N0" button next to every design (MintDialog): one transaction, gas only.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Zt } from './Zt'
import { WalletList } from './LabLogin'
import K1N0Asleep from './K1N0Asleep'
import { PASS, passesOf, short } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { MAX_SUPPLY } from '@/lib/lab/onchain'

const STEPS = [
  { n: '01', name: 'Get a K1N0 Pass', text: `The pass comes from OpenSea${PASS.live ? '' : ' (coming soon)'}. Every pass is the same: it holds a K1N0 that does not exist yet.` },
  { n: '02', name: 'Log in here', text: 'With the wallet that holds the pass. The Lab only reads your address.' },
  { n: '03', name: 'Design it', text: 'Four colours from sixteen, a look, a number from 1 to 8,362 and a title, in any tool of the Lab. Each combination of colours exists once.' },
  { n: '04', name: 'Reveal', text: 'One transaction, gas only: the pass goes to THE K.LAB, the light goes on and your K1N0 wakes, yours and drawn fully on-chain. If anything is wrong, nothing happens and the pass stays yours.' },
]

export default function RevealView() {
  const { account } = useSession()
  const [passes, setPasses] = useState<number[] | null>(null)
  const [error, setError] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => {
    setPasses(null)
    setError(false)
    if (!account || !PASS.live) return
    let alive = true
    passesOf(account).then(p => { if (alive) setPasses(p) }, () => { if (alive) setError(true) })
    return () => { alive = false }
  }, [account, run])

  return (
    <div className="lab-tool rv">
      <header className="lab-tool__head">
        <span className="lab-label">K1N0 Pass</span>
        <h1 className="lab-tool__title"><Zt>Reveal your K1N0</Zt></h1>
        <p className="lab-note"><Zt>A K1N0 Pass becomes the K1N0 you design: its four colours, its look, its number. Fixed forever once revealed.</Zt></p>
        <p className="rv-wake"><Zt>Every K1N0 sleeps until someone switches on a light. The light was never in the form: it is in you. Reveal it, and something wakes.</Zt></p>
      </header>

      <div className="rv-grid">
        <K1N0Asleep />
        <div className="rv-passcol">
          <section className="lab-panel lab-section" aria-labelledby="rv-yours">
            <h2 id="rv-yours" className="lab-section__title">Your passes</h2>
            {!PASS.live ? (
              <>
                <p><Zt>The K1N0 Pass is coming soon. The date will be announced on X.</Zt></p>
                <p className="lab-note">Until then, design your K1N0 in the Lab: no wallet needed. Your design waits for you in this browser.</p>
                <div className="lab-row">
                  <Link className="lab-btn lab-btn--primary" href="/editor">Open the K Editor</Link>
                  <a className="lab-btn" href="https://x.com/OsayKancuno" target="_blank" rel="noopener noreferrer">Follow on X ↗<span className="lab-sr"> (opens in a new tab)</span></a>
                </div>
              </>
            ) : !account ? (
              <>
                <p className="lab-note">Log in with the wallet that holds your pass.</p>
                <WalletList />
              </>
            ) : error ? (
              <p className="lab-error" role="alert">Your passes could not be read right now. <button type="button" className="tv-linkbtn" onClick={() => setRun(r => r + 1)}>Try again</button></p>
            ) : passes === null ? (
              <p className="lab-note" role="status">Looking for K1N0 Passes in {short(account)}…</p>
            ) : passes.length === 0 ? (
              <>
                <p><Zt>{`No K1N0 Pass in ${short(account)}.`}</Zt></p>
                <div className="lab-row">
                  {PASS.dropUrl && <a className="lab-btn lab-btn--primary" href={PASS.dropUrl} target="_blank" rel="noopener noreferrer">Get a pass on OpenSea ↗<span className="lab-sr"> (opens in a new tab)</span></a>}
                  <Link className="lab-btn" href="/mine"><Zt>My K1N0</Zt></Link>
                </div>
              </>
            ) : (
              <>
                <p><Zt>{`${passes.length} K1N0 ${passes.length === 1 ? 'Pass' : 'Passes'} ready to reveal in ${short(account)}.`}</Zt></p>
                <ul className="rv-passes">
                  {passes.slice(0, 24).map((p, i) => <li key={`${p}-${i}`}><span className="lab-label">Pass</span>#{p}</li>)}
                </ul>
                <p className="lab-note">Design your K1N0 in any tool, then press <strong>Reveal this K1N0</strong> next to it. One pass is used for each reveal.</p>
                <div className="lab-row">
                  <Link className="lab-btn lab-btn--primary" href="/editor">Design and reveal <span aria-hidden="true">→</span></Link>
                  <Link className="lab-btn" href="/mine"><Zt>My K1N0</Zt></Link>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="rv-how">
          <section className="lab-panel lab-section" aria-labelledby="rv-how">
            <h2 id="rv-how" className="lab-section__title">How it works</h2>
            <ol className="rv-steps">
              {STEPS.map(s => <li key={s.n}><span className="lab-label">{s.n}</span><strong>{s.name}</strong><span><Zt>{s.text}</Zt></span></li>)}
            </ol>
            <p className="lab-note"><Zt>{`${MAX_SUPPLY.toLocaleString('en')} K1N0 in all, plus #0. The pass is the only way to mint one.`}</Zt></p>
          </section>
        </aside>
      </div>
    </div>
  )
}
