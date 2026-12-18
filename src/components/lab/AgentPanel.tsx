'use client'
// The Agent tab of a K1N0: its character (read from its colours and its look), its number in the agent
// registry and its wallet. The reveal gives every K1N0 its agent, so here a holder only ever reveals one
// that was left out (the registry did not answer); #0 and #1, older than the pass, are woken instead.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Zt } from './Zt'
import { agentFileUrl, agentOf, agentPageUrl, agentUrl, ensureChain, eth, explain, KLAB, ownerOf, readAgent, sendWake, txUrl, waitTx, type AgentInfo, type Eip1193 } from '@/lib/lab/chain'
import type { Colours, Look } from '@/lib/lab/onchain'
import { personaOf } from '@/lib/lab/persona'

interface Props {
  id: number; colours: Colours; look: Look; title: string
  youHold: boolean
  notHolder: boolean
  connect: () => Promise<{ from: string; provider: Eip1193 } | null>
}

export default function AgentPanel({ id, colours, look, title, youHold, notHolder, connect }: Props) {
  const [info, setInfo] = useState<AgentInfo | null>(null)
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [hash, setHash] = useState('')
  const [copied, setCopied] = useState('')
  const alive = useRef(true)
  const before = id <= 1 // #0 and #1 were never revealed with a pass
  const verb = before ? 'Wake it' : 'Reveal it'
  const persona = useMemo(() => personaOf(id, colours, look, title), [id, colours, look, title])

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    let on = true
    setFailed(false)
    readAgent(id).then(a => { if (on) setInfo(a) }, () => { if (on) setFailed(true) })
    return () => { on = false }
  }, [id, run])

  const copy = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied('Address copied.') } catch { setCopied('Copy failed: select the address instead.') }
    setTimeout(() => { if (alive.current) setCopied('') }, 2500)
  }, [])

  const wake = async () => {
    setError('')
    setBusy('Connecting…')
    try {
      const w = await connect()
      if (!w) { setBusy(''); return }
      setBusy('Checking…')
      await ensureChain(w.provider)
      // only the holder: an approved app could send it too, but the agent is the holder's to wake
      if ((await ownerOf(id)).toLowerCase() !== w.from.toLowerCase()) throw Object.assign(new Error(`Only the holder of K1N0 #${id} can do this.`), { explained: true })
      setBusy('Confirm in your wallet…')
      const h = await sendWake(w.provider, w.from, id)
      if (alive.current) { setHash(h); setBusy(before ? 'Waking it…' : 'Revealing it…') }
      await waitTx(h)
      for (let i = 0; i < 8 && (await agentOf(id).catch(() => null)) === null; i++) await new Promise(r => setTimeout(r, 3000)) // a public RPC may lag a block
      if (alive.current) { setBusy(''); setHash(''); setRun(r => r + 1) }
    } catch (e) {
      if (alive.current) { setBusy(''); setError(explain(e)) }
    }
  }

  const own = !!info && info.file !== '' && info.file !== agentFileUrl(id) // its holder pointed it elsewhere
  const x = KLAB.chain.explorer

  return (
    <section className="lab-panel lab-section" role="tabpanel" tabIndex={0} id="tv-panel-agent" aria-labelledby="tv-tab-agent">
      {failed ? (
        <p className="lab-error" role="alert">Its agent could not be read right now. <button type="button" className="tv-linkbtn" onClick={() => setRun(r => r + 1)}>Try again</button></p>
      ) : !info ? (
        <p className="lab-note" role="status">Reading its agent…</p>
      ) : (
        <>
          {info.agentId === null ? (
            <div className="ag-block">
              <h2 className="lab-section__title">{before ? 'Not an agent yet' : 'Its agent is not revealed yet'}</h2>
              <p className="lab-note"><Zt>{`${before ? 'An agent gives this K1N0' : 'The agent registry did not answer when this K1N0 was revealed. Its agent gives it'} a number on Ethereum, a character and an open wallet. One transaction by its holder, gas only: the K1N0 goes to the reveal contract and comes back in the same transaction, or nothing happens.`}</Zt></p>
              {notHolder
                ? <p className="lab-note">Only its holder can do this.</p>
                : <div className="lab-row"><button type="button" className="lab-btn lab-btn--primary" onClick={wake} disabled={!!busy}>{busy || (youHold ? verb : `I hold it: ${verb.toLowerCase()}`)}</button></div>}
              {hash && <p className="lab-note"><a href={txUrl(hash)} target="_blank" rel="noopener noreferrer">Follow it on Etherscan ↗</a></p>}
              {error && <p className="lab-error" role="alert">{error}</p>}
            </div>
          ) : own ? (
            <div className="ag-block">
              <h2 className="lab-section__title"><Zt>{persona.name}</Zt></h2>
              <p className="lab-note">Its holder gave this agent a character of their own. Its file, not checked by THE K.LAB:</p>
              <p className="ag-address">{info.file.slice(0, 200)}</p>
            </div>
          ) : (
            <div className="ag-block">
              <h2 className="lab-section__title"><Zt>{persona.name}</Zt></h2>
              <p><Zt>{persona.greeting}</Zt></p>
              <ul className="ag-traits" aria-label="Its character">{persona.personalityTraits.map(t => <li key={t}>{t}</li>)}</ul>
              <p className="lab-note">{persona.communicationStyle} Read from its colours and its look: a new look changes how it talks.</p>
            </div>
          )}

          <div className="ag-block">
            <h2 className="lab-section__title">Its wallet</h2>
            <p className="ag-address">{info.wallet}</p>
            <ul className="tv-traits" aria-label="Wallet">
              <li><span>Balance</span>{eth(info.balance)}</li>
              <li><span>Status</span>{info.open ? 'Open' : 'Not open yet'}</li>
              {info.agentId !== null && <li><span>Agent</span>#{info.agentId}</li>}
            </ul>
            <div className="lab-row">
              <button type="button" className="lab-btn lab-btn--sm" onClick={() => copy(info.wallet)}>Copy address</button>
              <a className="lab-btn lab-btn--sm" href={`${x}/address/${info.wallet}`} target="_blank" rel="noopener noreferrer">Wallet<span className="lab-sr"> (Etherscan, opens in a new tab)</span></a>
              {info.agentId !== null && <a className="lab-btn lab-btn--sm" href={agentUrl(info.agentId)} target="_blank" rel="noopener noreferrer">Registry<span className="lab-sr"> (Etherscan, opens in a new tab)</span></a>}
              {info.agentId !== null && KLAB.chainId === 1 && <a className="lab-btn lab-btn--sm" href={agentPageUrl(id)} target="_blank" rel="noopener noreferrer">AgentNFTs<span className="lab-sr"> (opens in a new tab)</span></a>}
            </div>
            <p className="lab-status" role="status" aria-live="polite">{copied}</p>
            <p className="lab-note"><Zt>Whoever holds the K1N0 controls its wallet, and it goes with it when it is sold. Selling: take out what you want to keep first. Buying: it can be emptied until the sale, so do not count on what is in it.</Zt></p>
            <p className="lab-note"><Zt>Never send the K1N0 to its own wallet: both would be locked forever.</Zt></p>
          </div>
        </>
      )}
    </section>
  )
}
