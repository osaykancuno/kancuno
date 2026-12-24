'use client'
// "Reveal this K1N0": a K1N0 Pass (minted on OpenSea) becomes the K1N0 designed in the Lab: the black
// X and blocks, and four colours of its own. One dialog, one button that moves forward on its own.
// The holder sees the K1N0 exactly as the NFT will show it (the contract's own 3D piece), adjusts its
// four colours right here, picks a number, and knows before signing whether the colours are free.
// The reveal sends one pass to the redeem contract, which mints the K1N0 in the same transaction
// (gas only: the pass was the price). The direct mint is closed for good.
import { Zt } from './Zt'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  coloursFromDesign, cleanName, isDefaultName, dataHex, FIRST_REVEAL, hasArtistName, INK, K1N0, lookFromDesign, MAX_SUPPLY, mintCheck, mintReady, NAMES, PASS_SUPPLY, SLOTS, validColours, withColours, type Colours,
} from '@/lib/lab/onchain'
import {
  coloursTaken, connect, contractUrl, ensureChain, explain, freeNumbers, KLAB, PASS, passesOf, sendReveal,
  short, supply, tokenMarketUrl, txUrl, waitMinted,
} from '@/lib/lab/chain'
import { useLab } from '@/lib/lab/store'
import { headLine, numberLine, RARITY_LIVE } from '@/lib/lab/rarity'
import { useSession } from '@/lib/lab/session'
import K1N0Piece from './K1N0Piece'
import ShareX from './ShareX'
import RevealStage from './RevealStage'
import '@/app/klab/mint.css'
import { unlockSfx } from '@/lib/sfx'
import { WalletList } from './LabLogin'
import RevealWhen, { useReveal } from './RevealWhen'
import { SoonLine } from './ComingSoon'

type Phase = 'check' | 'connecting' | 'signing' | 'pending' | 'done'

/** The nearest free combination: keep the background and change one block (front right first) */
async function findFreeColours(c: Colours): Promise<Colours | null> {
  const order = Array.from({ length: 16 }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  for (const slot of [3, 2, 1]) {
    let tries = 0
    for (const i of order) {
      const n = [...c] as Colours
      n[slot] = i
      if (i === c[slot] || !validColours(n)) continue
      if (++tries > 8) break
      if ((await coloursTaken(n)) === false) return n
    }
  }
  return null
}

function MintButton({ className = 'lab-btn lab-btn--primary', onClose }: { className?: string; onClose?: () => void }) {
  const [open, setOpen] = useState(false)
  const state = useReveal()
  // the reveal is not open: the button says so and opens nothing. A window already open stays
  if (state !== 'open' && !open) return <button type="button" className={`${className} lab-btn--soon`} disabled><span>{{ none: 'Reveal · Coming soon', checking: 'One moment…', soon: 'The reveal opens soon', paused: 'The reveal is paused' }[state]}</span></button>
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><span><Zt>Reveal this K1N0</Zt></span></button>
      {open && <MintDialog onClose={() => { setOpen(false); onClose?.() }} />}
    </>
  )
}

/** The mint rules, live, next to every "Reveal this K1N0" button: whether the design can be minted as
 *  it is, what the mint would change, what must change first, and whether its colours are still free.
 *  For who has neither a K1N0 nor a pass, and before the launch, one quiet line instead. */
interface MintPanelProps { note?: string; onPassPage?: boolean; onClose?: () => void }
export function MintPanel(props: MintPanelProps) {
  const { access } = useSession()
  return access === 'holder' || access === 'pass' ? <MintCheck {...props} /> : <SoonLine />
}

function MintCheck({ note, onPassPage, onClose }: MintPanelProps) {
  const { design, set } = useLab()
  const check = useMemo(() => mintCheck(design), [design])
  const valid = validColours(check.colours) && !check.problems.length
  const [taken, setTaken] = useState<number | false | null>(null) // false free, n = K1N0 #n, null unknown
  const [net, setNet] = useState(false)
  const [retry, setRetry] = useState(0)
  const [finding, setFinding] = useState(false)
  const [findError, setFindError] = useState('')
  const key = check.colours.join('.')
  const reveal = useReveal()
  const findFree = async () => {
    setFinding(true)
    setFindError('')
    const from = check.colours.join('.')
    try {
      const c = await findFreeColours(check.colours)
      if (c) set(x => (mintCheck(x).colours.join('.') === from ? withColours(x, c) : x)) // unless the visitor changed them meanwhile
      else setFindError('No open combination found nearby. Change a colour by hand.')
    } catch { setFindError('Ethereum could not be read. Try again.') } finally { setFinding(false) }
  }
  useEffect(() => {
    setTaken(null)
    setNet(false)
    if (!KLAB.live || !valid) return
    let alive = true
    const t = setTimeout(() => coloursTaken(check.colours).then(n => { if (alive) setTaken(n) }, () => { if (alive) setNet(true) }), 400)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, valid, retry])

  const state = !valid ? 'bad' : typeof taken === 'number' ? 'taken' : check.changes.length ? 'warn' : taken === false || !KLAB.live ? 'ok' : 'wait'
  const freeLine = !valid || typeof taken === 'number' || !KLAB.live ? '' : taken === false ? 'These four colours are still available.' : net ? '' : 'Checking whether these colours are still available…'
  const offChain = check.notMinted.length > 0
  const title =
    state === 'bad' ? 'Not ready to reveal yet'
      : state === 'taken' ? `These colours are already K1N0 #${taken}`
        : state === 'warn' ? `Ready to reveal, with ${check.changes.length} ${check.changes.length === 1 ? 'change' : 'changes'}`
          : state === 'ok' ? (offChain ? 'Ready to reveal: the colours and the view' : 'Ready to reveal: what you see is what you reveal')
            : net ? 'The colours could not be checked' : 'Checking the colours…'

  return (
    <div className="mcheck" data-state={state}>
      <p className="mcheck__title" aria-live="polite"><i aria-hidden="true" /><span><Zt>{title}</Zt></span></p>
      <div className="mint__swaps" aria-label="The four colours it is revealed with">
        {check.colours.map((c, i) => <span key={i} className="mint__swap"><i style={{ background: K1N0[c] }} />{SLOTS[i]}: {NAMES[c]}</span>)}
      </div>
      {RARITY_LIVE && valid && headLine(check.colours) && <p className="mcheck__rare"><Zt>{headLine(check.colours)!}</Zt></p>}
      {freeLine && state !== 'ok' && <p className="lab-note">{freeLine}</p>}
      {net && <p className="lab-note">Ethereum could not be read. <button type="button" className="tv-linkbtn" onClick={() => setRetry(r => r + 1)}>Try again</button></p>}
      {check.problems.length > 0 && <ul className="mcheck__list mcheck__list--bad">{check.problems.map(p => <li key={p}>{p}</li>)}</ul>}
      {state === 'taken' && (
        <>
          <p className="lab-note">Each combination can be revealed once. Change one of the four colours to make your own, or <Link href={`/token?id=${taken}`}><Zt>{`see K1N0 #${taken}`}</Zt></Link>.</p>
          <button type="button" className="lab-btn lab-btn--sm" onClick={findFree} disabled={finding}>{finding ? 'Looking…' : 'Find open colours'}</button>
          {findError && <p className="lab-error" role="alert">{findError}</p>}
        </>
      )}
      {check.changes.length > 0 && (
        <>
          <ul className="mcheck__list">{check.changes.map(c => <li key={c}>{c}</li>)}</ul>
          <button type="button" className="lab-btn lab-btn--sm" onClick={() => set(mintReady(design))}>Make it ready to reveal</button>
        </>
      )}
      {check.notMinted.length > 0 && (
        <p className="lab-note"><Zt>{`${check.notMinted.join(', ')}: not part of the reveal. After the reveal, give your K1N0 a look on its page: an effect for each colour (glow, pulse, float, neon, metal…), a motion and a finish for the whole K1N0 (neon, toon, pixel, pop art, sketch, riso, stained glass…), the speed and the view.`}</Zt></p>
      )}
      <div className="lab-row">
        <MintButton onClose={onClose} />
        {reveal === 'soon' || reveal === 'paused' ? !onPassPage && <div className="lab-note"><RevealWhen state={reveal} /></div>
          : reveal !== 'none' ? <span className="lab-note">{note ?? `With a K1N0 Pass · gas only · ${design.look ? 'its look comes with it' : 'the 3D view comes with it'}`}<br />Next: choose your number ({FIRST_REVEAL}–{MAX_SUPPLY.toLocaleString('en')}) and a title.</span>
          : !onPassPage && <span className="lab-note">The <Link href="/reveal"><Zt>K1N0 Pass</Zt></Link> is coming soon: a pass becomes the <Zt>K1N0</Zt> you design here.<br />Until then, create, remix and export: no wallet needed.</span>}
      </div>
    </div>
  )
}

export default function MintDialog({ onClose }: { onClose: () => void }) {
  const { design, set } = useLab()
  const ref = useRef<HTMLDialogElement>(null)
  const start = useMemo(() => coloursFromDesign(design), [design])
  const [colours, setColours] = useState<Colours>(start.colours)
  // the title starts from the name the visitor gave their K (not the Lab's default names)
  const [rawTitle, setRawTitle] = useState(() => (isDefaultName(design.name) ? '' : cleanName(design.name)))
  const title = cleanName(rawTitle)
  const titleBad = hasArtistName(title) // the artist's name is reserved
  const valid = validColours(colours)
  const nowColours = useRef(colours) // answers about older colours are dropped
  nowColours.current = colours
  const recheck = (onError: () => void = () => undefined) => {
    const c = colours
    if (validColours(c)) coloursTaken(c).then(n => { if (nowColours.current === c) setTaken(n) }, onError)
  }
  const look = useMemo(() => lookFromDesign(design), [design]) // the 3D view the design was framed in
  const data = useMemo(() => dataHex(colours, look, 1, title), [colours, look, title])

  const [revealed, setRevealed] = useState<number | null>(null) // how many so far
  const [taken, setTaken] = useState<number | false | null>(null) // false free, n = K1N0 #n, null = unknown
  const { account, wallet, revealed: opened, keepOpen } = useSession()
  useEffect(() => keepOpen(), [keepOpen]) // as long as this window is open, so is the page under it
  const [passes, setPasses] = useState<number[] | null>(null) // the passes the logged-in wallet holds
  const [passError, setPassError] = useState(false)
  const [phase, setPhase] = useState<Phase>('check')
  const [error, setError] = useState('')
  const [netError, setNetError] = useState(false)
  const [hash, setHash] = useState('')
  const [minted, setMinted] = useState(0)
  const [stage, setStage] = useState(false) // the full-screen reveal, from the moment the transaction is sent
  const abort = useRef<AbortController | null>(null)
  const typed = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, []) // set again: in development React mounts twice

  // the number: a free one at random, or the one the visitor types
  const [free, setFree] = useState<number[] | null>(null)
  const [numText, setNumText] = useState('')
  const num = Number(numText)
  const numValid = Number.isInteger(num) && num >= FIRST_REVEAL && num <= MAX_SUPPLY
  const freeSet = useMemo(() => (free ? new Set(free) : null), [free])
  const numFree = numValid && (!freeSet || freeSet.has(num))
  const random = () => {
    const p = free ?? Array.from({ length: PASS_SUPPLY }, (_, i) => i + FIRST_REVEAL)
    if (p.length) setNumText(String(p[Math.floor(Math.random() * p.length)]))
  }
  const refreshFree = (pickNew: boolean) => freeNumbers().then(f => {
    setFree(f)
    if (pickNew && !typed.current && f.length) setNumText(String(f[Math.floor(Math.random() * f.length)]))
  }, () => setNetError(true))
  const readChain = () => {
    setNetError(false)
    supply().then(n => setRevealed(Math.max(0, n - FIRST_REVEAL)), () => setNetError(true))
    refreshFree(true)
  }

  useEffect(() => {
    const d = ref.current
    d?.showModal()
    random()
    if (KLAB.live) readChain()
    return () => { abort.current?.abort(); d?.close() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // are these four colours still free?
  useEffect(() => {
    setTaken(null)
    if (!KLAB.live || !valid) return
    let alive = true
    const t = setTimeout(() => coloursTaken(colours).then(n => { if (alive) setTaken(n) }, () => { if (alive) setNetError(true) }), 250)
    return () => { alive = false; clearTimeout(t) }
  }, [colours, valid])

  // the passes of the logged-in wallet (again after each reveal)
  const asking = useRef<string | null>(null) // an answer for the account of a moment ago is dropped
  const readPasses = (who: string | null) => {
    asking.current = who
    setPasses(null)
    setPassError(false)
    if (!who || !PASS.live) return
    passesOf(who).then(p => { if (alive.current && asking.current === who) setPasses(p) }, () => { if (alive.current && asking.current === who) setPassError(true) })
  }
  useEffect(() => readPasses(account), [account]) // eslint-disable-line react-hooks/exhaustive-deps
  const pass = passes?.[0] ?? null

  const busy = phase === 'connecting' || phase === 'signing' || phase === 'pending'
  const ready = PASS.live && valid && !titleBad && taken === false && numFree && !!free && !!account && pass !== null

  const follow = async (h: string) => {
    setError('')
    setPhase('pending')
    abort.current = new AbortController()
    try {
      setMinted(await waitMinted(h, abort.current.signal))
      if (account) opened(account) // it holds a K1N0 now
      setPhase('done')
    } catch (e) {
      const failed = /failed on-chain/.test(explain(e))
      setStage(false)
      setError(failed ? 'The transaction failed on-chain: nothing was revealed and your pass is still yours (only the gas was spent). Check the colours and the number, then try again.' : `${explain(e)} Your transaction was sent: check it on Etherscan before revealing again.`)
      if (failed) { setPhase('check'); refreshFree(false); recheck() }
    }
  }

  const reveal = async () => {
    setError('')
    unlockSfx() // this click is the gesture that lets the reveal play its sounds
    if (!ready || !wallet || !account || pass === null) return // something changed since: the checks must pass again first
    try {
      setPhase('connecting')
      const addr = await connect(wallet.provider) // every time: the account in the wallet may have changed
      if (addr !== account) {
        setError(`Your wallet is now on ${short(addr)}. Log in again with that account from the bar, then reveal.`)
        setPhase('check')
        return
      }
      await ensureChain(wallet.provider)
      setPhase('signing')
      const h = await sendReveal(wallet.provider, addr, pass, colours, title, look, num)
      setHash(h)
      setStage(true)
      await follow(h)
      readPasses(account)
    } catch (e) {
      setError(explain(e))
      setPhase('check')
      recheck()
      refreshFree(/just taken/.test(explain(e)))
    }
  }

  const label =
    phase === 'connecting' ? 'Connecting…'
      : phase === 'signing' ? 'Confirm in your wallet…'
        : phase === 'pending' ? 'Revealing…'
          : !PASS.live ? 'Reveal opens soon'
            : !account ? 'Log in to reveal'
              : passes === null ? 'Looking for your pass…'
                : pass === null ? 'No K1N0 Pass in this wallet'
                  : `Reveal with pass #${pass}`

  const setSlot = (slot: number, v: number) => setColours(c => { const n = [...c] as Colours; n[slot] = v; return n })
  const [finding, setFinding] = useState(false)
  const findFree = async () => {
    setFinding(true)
    setError('')
    const from = colours.join('.')
    try {
      const c = await findFreeColours(colours)
      if (!alive.current) return
      if (c) setColours(now => (now.join('.') === from ? c : now))
      else setError('No open combination found nearby. Change a colour by hand.')
    } catch { if (alive.current) setNetError(true) } finally { if (alive.current) setFinding(false) }
  }
  const carry = `#k1n0=${data.slice(2, 10)}`
  const shareText = `My K1N0 #${minted} from THE K.LAB by @OsayKancuno: four colours that are mine, fully on-chain, and a look I can keep changing.`

  return (
    // Closing is always possible: a transaction already sent goes on in the wallet
    <dialog ref={ref} className="mint" aria-labelledby="mint-title" onCancel={e => { if (e.target === e.currentTarget) onClose() /* not when the stage inside it closes */ }}>
      {stage && <RevealStage colours={colours} look={look} id={minted || num} title={title} hash={hash} confirmed={phase === 'done'} onClose={() => setStage(false)} />}
      <div className="mint__head">
        <h2 id="mint-title" className="mint__title"><Zt>{phase === 'done' ? `K1N0 #${minted} is yours` : 'Reveal this K1N0'}</Zt></h2>
        <button type="button" className="mint__x" onClick={onClose} aria-label="Close">×</button>
      </div>

      <div className="mint__body">
        <figure className="mint__art">
          <K1N0Piece data={data} label="Your K1N0 in 3D: drag to turn it" className="k1-piece mint__piece" />
          <figcaption className="lab-label">Your K1N0, as the NFT shows it · drag it</figcaption>
        </figure>

        <div className="mint__side">
          {phase === 'done' ? (
            <div className="mint__done">
              <p className="mint__big">These colours are yours. Now give it a look: an effect for each colour, changeable whenever you like.</p>
              <div className="lab-row">
                <Link className="lab-btn lab-btn--primary" href={`/token?id=${minted}`} onClick={onClose}>Give it a look</Link>
                <button type="button" className="lab-btn" onClick={() => setStage(true)}>Watch the reveal again</button>
                <ShareX id={minted} text={shareText} warm />
                <a className="lab-btn lab-btn--ghost" href={tokenMarketUrl(minted)} target="_blank" rel="noopener noreferrer">OpenSea</a>
              </div>
              <a className="lab-note" href={txUrl(hash)} target="_blank" rel="noopener noreferrer">Transaction on Etherscan ↗</a>
            </div>
          ) : (
            <>
              <ol className="mint__steps">
                <li data-ok={(numFree && !!free) || undefined} data-bad={(numValid && !numFree) || undefined}>
                  <strong>Your number</strong>
                  <span className="mint__num">
                    <label htmlFor="mint-num"><Zt>K1N0 #</Zt></label>
                    <input
                      id="mint-num" inputMode="numeric" autoComplete="off" value={numText} disabled={busy} aria-describedby="mint-num-note"
                      onChange={e => { typed.current = true; setNumText(e.target.value.replace(/\D/g, '').slice(0, 4)) }}
                    />
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => { typed.current = true; random() }} disabled={busy}>Random</button>
                  </span>
                  <span id="mint-num-note">
                    {!numValid ? `Type any number from ${FIRST_REVEAL} to ${MAX_SUPPLY.toLocaleString('en')}.`
                      : !free ? (KLAB.live ? 'Checking which numbers are available…' : 'Type the number you like, or let Random choose.')
                        : numFree ? `#${num} is available. Type another number if you prefer.` : `#${num} is taken. Try another, or press Random.`}
                  </span>
                  {RARITY_LIVE && numValid && numberLine(num) && <span className="mcheck__rare">{numberLine(num)}</span>}
                </li>
                <li data-bad={titleBad || undefined}>
                  <strong>Title <em className="mint__opt">optional</em></strong>
                  <input className="k1-title" value={rawTitle} maxLength={32} disabled={busy} aria-label="Title of your K1N0 (optional)" aria-describedby="mint-title-note"
                    onChange={e => { const v = e.target.value; setRawTitle(v); set(x => ({ ...x, name: v }), 'name') }} placeholder="A name for your K1N0" aria-invalid={titleBad} />
                  <span id="mint-title-note">{titleBad ? 'This title is reserved. Pick another one.' : "Written on-chain with your K1N0 and never changes. Letters, digits, spaces and - _ . ' ! #"}</span>
                </li>
                <li data-ok={(valid && taken === false) || undefined} data-bad={!valid || typeof taken === 'number' || undefined}>
                  <strong>Four colours</strong>
                  <span className="mint__swaps">
                    {colours.map((c, i) => <span key={i} className="mint__swap"><i style={{ background: K1N0[c] }} />{SLOTS[i]}: {NAMES[c]}</span>)}
                  </span>
                  {RARITY_LIVE && valid && headLine(colours) && <span className="mcheck__rare"><Zt>{headLine(colours)!}</Zt></span>}
                  {!valid ? <span>The background cannot be black, and the coloured blocks need colours apart from the background.</span>
                    : !KLAB.live ? <span>When the reveal opens, the Lab checks that nobody owns these four colours yet.</span>
                      : taken === null ? <span>Checking these colours…</span>
                        : taken === false ? <span>Available. Once revealed, these four colours are yours alone.</span>
                          : <span>Already <Link href={`/token?id=${taken}`} onClick={onClose}><Zt>{`K1N0 #${taken}`}</Zt></Link>. Change one colour, or <button type="button" className="tv-linkbtn" disabled={busy || finding} onClick={findFree}>{finding ? 'looking…' : 'find open colours'}</button>.</span>}
                  <details className="mint__change" open={!start.exact || !valid || undefined}>
                    <summary>Change the colours</summary>
                    <span>The X and four blocks of the head start black: later you may paint them with the three block colours (K PAINT).</span>
                    <div className="k1-slots">
                      {SLOTS.map((name, slot) => (
                        <div key={name} className="k1-slot" role="radiogroup" aria-label={`${name} colour`}
                          onKeyDown={e => {
                            // arrows move through the colours this slot can take (one tab stop per slot)
                            const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
                            if (!step) return
                            e.preventDefault()
                            let i = colours[slot]
                            do i = (i + step + 16) % 16; while (slot === 0 ? i === INK : i === colours[0])
                            setSlot(slot, i)
                            const btn = e.currentTarget.querySelectorAll('button')[i] as HTMLButtonElement | undefined
                            btn?.focus()
                          }}>
                          <span className="k1-slot__name">{name}</span>
                          <span className="k1-slot__swatches">
                            {K1N0.map((hex, i) => {
                              const off = slot === 0 ? i === INK : i === colours[0]
                              return (
                                <button
                                  key={hex} type="button" role="radio" aria-checked={colours[slot] === i} aria-label={NAMES[i]} title={NAMES[i]}
                                  tabIndex={colours[slot] === i ? 0 : -1}
                                  className="k1-sw" style={{ background: hex }} disabled={off || busy} onClick={() => setSlot(slot, i)}
                                />
                              )
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                </li>
                <li data-ok={pass !== null || undefined} data-bad={(!!account && passes !== null && pass === null) || undefined}>
                  <strong>Your pass</strong>
                  {!account ? (
                    <>
                      <span>Log in with the wallet that holds your K1N0 Pass.</span>
                      <WalletList />
                      <span className="mint__phone">On a phone, open this page in your wallet app: <a href={`https://metamask.app.link/dapp/k1n0.art/editor${carry}`}>MetaMask</a> · <a href={`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`https://k1n0.art/editor${carry}`)}`}>Coinbase</a>. Your colours come along.</span>
                    </>
                  ) : passError ? (
                    <span>Your passes could not be read. <button type="button" className="tv-linkbtn" onClick={() => readPasses(account)}>Try again</button></span>
                  ) : passes === null ? (
                    <span>Looking for K1N0 Passes in {short(account)}…</span>
                  ) : pass === null ? (
                    <span>No K1N0 Pass in {short(account)}. {PASS.dropUrl ? <a href={PASS.dropUrl} target="_blank" rel="noopener noreferrer">Get one on OpenSea ↗</a> : 'The pass is minted on OpenSea.'}</span>
                  ) : (
                    <span>Pass #{pass} becomes this K1N0{passes.length > 1 ? ` (you hold ${passes.length} passes)` : ''}. Gas only: the pass was the price.{revealed !== null ? ` ${revealed.toLocaleString('en')} of ${PASS_SUPPLY.toLocaleString('en')} revealed so far.` : ''}</span>
                  )}
                </li>
              </ol>

              <button type="button" className="lab-btn lab-btn--primary mint__go" onClick={reveal} disabled={!ready || busy}>
                {busy && <span className="mint__spin" aria-hidden="true" />}{label}
              </button>
              {phase === 'pending' && (
                <p className="lab-note">
                  <a href={txUrl(hash)} target="_blank" rel="noopener noreferrer">Follow it on Etherscan ↗</a> · it usually takes under a minute.
                  {error && <> <button type="button" className="lab-btn lab-btn--sm" onClick={() => follow(hash)}>Check again</button></>}
                </p>
              )}
              {netError && phase === 'check' && (
                <p className="lab-error" role="alert">
                  Ethereum could not be read right now. <button type="button" className="lab-btn lab-btn--sm" onClick={() => { readChain(); recheck(() => setNetError(true)) }}>Retry</button>
                </p>
              )}
              {error && <p className="lab-error" role="alert">{error}</p>}
              <p className="lab-status" role="status">
                {phase === 'connecting' ? 'Connecting to your wallet…'
                  : phase === 'signing' ? 'Your wallet shows the pass going to THE K.LAB and the gas. Nothing moves until you confirm.'
                    : phase === 'pending' && !error ? 'Revealing your K1N0: waiting for the block.' : ''}
              </p>

              <details className="mint__more">
                <summary>What you get</summary>
                <ul>
                  <li>A <Zt>K1N0</Zt> in your four colours, fixed forever and drawn by the contract: a 3D image and an interactive 3D piece you can turn, no IPFS, no server.</li>
                  <li>A living look: after the reveal, give each colour an effect (glow, pulse, float, neon, metal…), the whole K1N0 a motion and a finish made of its own colours (neon, toon, pixel, pop art, sketch, riso, stained glass…), set the speed and the view. The colours never change. Each new look costs only gas, shows on-chain and on OpenSea, and stays in its story with your name on it.</li>
                  <li>An awakening: you switch on the light, and from then on your <Zt>K1N0</Zt> has a life of its own, with your colours in it. That light goes with it, to whoever holds it.</li>
                  <li>When it changes hands, its story goes on: the next holder adds their looks.</li>
                  <li>The pass stays with THE K.LAB&apos;s redeem contract for good, so it can never be used twice. If anything is wrong (a number or colours just taken), nothing happens and the pass stays yours.</li>
                  {KLAB.live && <li><a href={contractUrl()} target="_blank" rel="noopener noreferrer">The contract on Etherscan ↗</a></li>}
                </ul>
              </details>
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}
