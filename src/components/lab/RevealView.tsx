'use client'
// K1N0 Pass (/reveal): the one page of the pass, in two steps. The pass is minted on OpenSea (step 1);
// here it becomes the K1N0 the holder designed in the Lab (step 2), with the same check and button that
// stand next to every design (MintDialog): one transaction, gas only.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Zt } from './Zt'
import K1N0Asleep from './K1N0Asleep'
import { MintPanel } from './MintDialog'
import RevealWhen, { useReveal } from './RevealWhen'
import { PASS, passesOf, short } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { FIRST_REVEAL, MAX_SUPPLY, MINT_PRICE_ETH, PASS_SUPPLY } from '@/lib/lab/onchain'

export default function RevealView() {
  const { account, access } = useSession()
  const state = useReveal()
  const me = account ? short(account) : '' // behind the door (Door.tsx) there always is one
  const [passes, setPasses] = useState<number[] | null>(null)
  const [error, setError] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => setPasses(null), [account]) // another wallet: its own list; a new read keeps the old list until it is in
  useEffect(() => {
    setError(false)
    if (!account || !PASS.live) return
    let alive = true
    passesOf(account).then(p => { if (alive) setPasses(p) }, () => { if (alive) setError(true) })
    return () => { alive = false }
  }, [account, run])

  const getPass = (
    <div className="lab-row">
      {PASS.dropUrl && <a className="lab-btn lab-btn--primary" href={PASS.dropUrl} target="_blank" rel="noopener noreferrer">Get a pass on OpenSea ↗<span className="lab-sr"> (opens in a new tab)</span></a>}
      {access === 'holder' && <Link className="lab-btn" href="/mine"><Zt>My K1N0</Zt></Link>}
    </div>
  )

  return (
    <div className="lab-tool rv">
      <header className="lab-tool__head">
        <span className="lab-label">Two steps</span>
        <h1 className="lab-tool__title"><Zt>K1N0 Pass</Zt></h1>
        <p className="lab-note"><Zt>Get a pass, then reveal it: it becomes the K1N0 you design.</Zt></p>
        <p className="rv-wake"><Zt>Every K1N0 sleeps until someone switches on a light. The light was never in the form: it is in you. Reveal it, and something wakes.</Zt></p>
      </header>

      <div className="rv-grid">
        <K1N0Asleep />
        <section className="rv-get lab-panel lab-section" aria-labelledby="rv-get">
          <h2 id="rv-get" className="rv-step"><span>1</span>Get a pass</h2>
          {!PASS.live ? (
            <>
              <p><Zt>{`Coming soon on OpenSea, for ${MINT_PRICE_ETH} ETH. The date will be announced on X.`}</Zt></p>
              <div className="lab-row">
                <a className="lab-btn" href="https://x.com/OsayKancuno" target="_blank" rel="noopener noreferrer">Follow on X ↗<span className="lab-sr"> (opens in a new tab)</span></a>
              </div>
            </>
          ) : error ? (
            <p className="lab-error" role="alert">Your passes could not be read right now. <button type="button" className="tv-linkbtn" onClick={() => setRun(r => r + 1)}>Try again</button></p>
          ) : passes === null ? (
            <p className="lab-note" role="status">Looking for K1N0 Passes in {me}…</p>
          ) : passes.length === 0 ? (
            <>
              <p><Zt>{`No K1N0 Pass in ${me}.`}</Zt></p>
              {getPass}
            </>
          ) : (
            <>
              <p><Zt>{`${passes.length} K1N0 ${passes.length === 1 ? 'Pass' : 'Passes'}${state === 'open' ? ' ready to reveal' : ''} in ${me}. ${state === 'open' ? 'One is used for each reveal.' : 'A pass never expires.'}`}</Zt></p>
              <ul className="rv-passes">
                {passes.slice(0, 24).map((p, i) => <li key={`${p}-${i}`}><span className="lab-label">Pass</span>#{p}</li>)}
              </ul>
              <button type="button" className="tv-linkbtn" onClick={() => setRun(r => r + 1)}>Refresh the list</button>
            </>
          )}
        </section>

        <section className="rv-reveal lab-panel lab-section" aria-labelledby="rv-reveal">
          <h2 id="rv-reveal" className="rv-step"><span>2</span><span><Zt>Reveal your K1N0</Zt></span></h2>
          <p><Zt>The pass becomes the K1N0 you see here, your design from the Lab. Make it in any tool, no wallet needed.</Zt></p>
          <RevealWhen state={state} />
          <p className="lab-note"><Zt>{`${PASS_SUPPLY.toLocaleString('en')} K1N0 to reveal, #${FIRST_REVEAL} to #${MAX_SUPPLY.toLocaleString('en')}, only from a pass. #0 and #1 are the genesis of K1N0, minted by the artist.`}</Zt></p>
          <div className="lab-row">
            <Link className={PASS.live ? 'lab-btn' : 'lab-btn lab-btn--primary'} href="/editor">Design it in the K Editor <span aria-hidden="true">→</span></Link>
          </div>
          <MintPanel onPassPage onClose={() => setRun(r => r + 1)} />
        </section>
      </div>
    </div>
  )
}
