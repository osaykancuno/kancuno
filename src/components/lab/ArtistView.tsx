'use client'
// An artist of THE K.LAB, read from Ethereum, for everyone to look at (user, 2026-12-24): the skins they published
// (each tried on a K1N0 in 3D), the K1N0 they hold, and, for the artist alone, what their skins earned and where to
// send it. Wearing a skin is for who holds a K1N0.
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Zt } from './Zt'
import K1N0Piece from './K1N0Piece'
import { KThumb } from './KArt'
import { defaultDesign, type KDesign } from '@/lib/lab/design'
import { coloursFromDesign, dataHex, decodeData, designFromColours, lookFromDesign } from '@/lib/lab/onchain'
import {
  AGENT, dataOf, earningsOf, ensureChain, eth, explain, isArtist, KLAB, ownedBy, readAgent, sendWithdraw, short, skinData, skinsBy, txUrl, waitTx, type SkinForSale,
} from '@/lib/lab/chain'
import { paintB64 } from '@/lib/lab/paint/onchain'
import { useSession } from '@/lib/lab/session'

interface Held { id: number; title: string; data: string; design: KDesign; wallet: string } // wallet: its own, once open
const ADDRESS = /^0x[0-9a-fA-F]{40}$/
const START = defaultDesign()
const START_DATA = dataHex(coloursFromDesign(START).colours, lookFromDesign(START), 1, '')

export default function ArtistView() {
  const raw = useSearchParams().get('a') ?? ''
  const artist = ADDRESS.test(raw) ? raw.toLowerCase() : ''
  const { account, wallet, access } = useSession()
  const [approved, setApproved] = useState(false)
  const [skins, setSkins] = useState<SkinForSale[] | null>(null)
  const [held, setHeld] = useState<Held[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState(0)
  const [on, setOn] = useState<{ id: number; paint: string } | null>(null) // the skin on the piece
  const [loading, setLoading] = useState(0)
  const [earned, setEarned] = useState(BigInt(0))
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [hash, setHash] = useState('')
  const asked = useRef(0) // the skin asked for last: an older answer never replaces it
  const you = !!artist && account === artist

  const tryOn = useCallback(async (s: SkinForSale) => {
    asked.current = s.id
    setLoading(s.id)
    setError('')
    try {
      const data = await skinData(s.id)
      if (asked.current === s.id) setOn({ id: s.id, paint: paintB64(s.density, data) })
    } catch { if (asked.current === s.id) setError('This skin could not be read right now. Try again in a moment.') } finally { if (asked.current === s.id) setLoading(0) }
  }, [])

  useEffect(() => {
    setSkins(null); setHeld(null); setFailed(false); setOn(null); setApproved(false); setTo('')
    asked.current = 0
    if (!artist) return
    let alive = true
    Promise.all([isArtist(artist), skinsBy(artist)]).then(([a, s]) => {
      if (!alive) return
      setApproved(a); setSkins(s)
      if (s[0]) void tryOn(s[0])
    }, () => { if (alive) setFailed(true) })
    ;(async () => {
      const rows: Held[] = []
      for (const id of (await ownedBy(artist)).slice(0, 12)) {
        const [data, agent] = await Promise.all([dataOf(id), AGENT.live ? readAgent(id).catch(() => null) : null])
        const d = decodeData(data)
        rows.push({ id, title: d.title, data, design: designFromColours(d.colours, defaultDesign(), d.look, `K1N0 ${id}`), wallet: agent?.open ? agent.wallet : '' })
      }
      if (alive) setHeld(rows)
    })().catch(() => { if (alive) setHeld([]) })
    return () => { alive = false }
  }, [artist, run, tryOn])
  useEffect(() => {
    setEarned(BigInt(0))
    if (!you) return
    let alive = true
    earningsOf(artist).then(v => { if (alive) setEarned(v) }, () => undefined)
    return () => { alive = false }
  }, [you, artist, run])

  const withdraw = async () => {
    if (busy || !wallet || !account) return
    const dest = held?.find(h => h.wallet === to)?.wallet ?? account // only an address read from the chain here
    setError(''); setHash(''); setBusy('Confirm in your wallet…')
    try {
      await ensureChain(wallet.provider)
      const h = await sendWithdraw(wallet.provider, account, dest)
      setHash(h); setBusy('Sending your earnings…')
      await waitTx(h)
      setEarned(BigInt(0))
    } catch (e) { setError(explain(e)) } finally { setBusy('') }
  }

  const first = held?.[0]
  const piece = useMemo(() => first?.data ?? START_DATA, [first])
  const worn = skins?.find(s => s.id === on?.id)
  const purses = held?.filter(h => h.wallet) ?? []

  return (
    <div className="lab-tool hv">
      <header className="lab-tool__head">
        <span className="lab-label">Artist</span>
        <h1 className="lab-tool__title">{artist ? short(artist) : 'Artist'}</h1>
        <p className="lab-note">{!artist ? 'This link has no artist in it.' : approved ? 'One of THE K.LAB’s artists: their skins dress any K1N0, in its own colours.' : skins === null ? '' : skins.length ? 'Their skins dress any K1N0, in its own colours.' : 'No artist of THE K.LAB at this address.'}</p>
      </header>
      {artist && (failed ? (
        <p className="lab-error" role="alert">Ethereum could not be read right now. <button type="button" className="tv-linkbtn" onClick={() => setRun(r => r + 1)}>Try again</button></p>
      ) : skins === null ? <p className="lab-note" role="status">Reading Ethereum…</p> : (
        <div className="hv-grid">
          <div className="hv-main">
            <div className="lab-stage tv-stage ar-stage">
              <K1N0Piece data={piece} paint={on?.paint} label={worn ? `K1N0 wearing “${worn.name}”, in 3D: drag to turn it` : 'K1N0 in 3D: drag to turn it'} />
              {worn && <span className="tv-badge">{worn.name}</span>}
            </div>
            {held && held.length > 0 && (
              <section aria-labelledby="ar-held">
                <h2 id="ar-held" className="lab-label hv-list__title"><Zt>Their K1N0</Zt></h2>
                <ul className="hv-list">
                  {held.map(h => (
                    <li key={h.id}>
                      <Link href={`/token?id=${h.id}`} className="hv-card">
                        <KThumb design={h.design} alt="" size={240} />
                        <span className="hv-card__name"><Zt>{`K1N0 #${h.id}`}</Zt></span>
                        <span className="hv-card__title">{h.title || 'Untitled'}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <aside className="hv-side">
            <section className="lab-panel lab-section" aria-labelledby="ar-skins">
              <h2 id="ar-skins" className="lab-section__title">Skins</h2>
              {skins.length === 0 ? <p className="lab-note">No skins published yet.</p> : (
                <ul className="ar-skins">
                  {skins.map(s => (
                    <li key={s.id} data-on={on?.id === s.id || undefined}>
                      <strong><Zt>{s.name}</Zt></strong>
                      <span>{s.editions === 0 ? 'Open: the gas only' : `${eth(s.price)} · ${s.sold} of ${s.editions} editions taken`}</span>
                      <button type="button" className="lab-btn lab-btn--sm" aria-pressed={on?.id === s.id} aria-label={`See “${s.name}” on K1N0`} onClick={() => tryOn(s)}>{loading === s.id ? 'Loading…' : on?.id === s.id ? 'On' : 'See it'}</button>
                    </li>
                  ))}
                </ul>
              )}
              {skins.length > 0 && <>
                <p className="lab-note"><Zt>A skin belongs to the K1N0 that wears it, never to a wallet, and it is never resold: only the K1N0 changes hands, with everything it wears.</Zt></p>
                {access === 'holder' ? <Link className="lab-btn lab-btn--primary" href="/canvas">Wear one in K Canvas</Link>
                  : access !== 'checking' && <><p className="lab-note"><Zt>Everyone can look. A K1N0 can wear them.</Zt></p><Link className="lab-btn" href="/reveal"><span>What opens it</span> <span aria-hidden="true">→</span></Link></>}
              </>}
            </section>
            {you && (
              <section className="lab-panel lab-section" aria-labelledby="ar-earned">
                <h2 id="ar-earned" className="lab-section__title">Your earnings</h2>
                <p className="mint__big">{eth(earned)}</p>
                {earned > BigInt(0) && <>
                  {purses.length > 0 && <>
                    <label className="lab-label" htmlFor="ar-to">Send them to</label>
                    <select id="ar-to" className="tv-wallet" value={to} onChange={e => setTo(e.target.value)} disabled={!!busy}>
                      <option value="">My wallet · {short(artist)}</option>
                      {purses.map(h => <option key={h.id} value={h.wallet}>{`The wallet of K1N0 #${h.id} · ${short(h.wallet)}`}</option>)}
                    </select>
                    {to && <p className="lab-note"><Zt>What is in a K1N0’s wallet goes with it when it is sold.</Zt></p>}
                  </>}
                  <button type="button" className="lab-btn lab-btn--primary" onClick={withdraw} disabled={!!busy || !wallet}>{busy || 'Withdraw'}</button>
                </>}
                {hash && <p className="lab-note"><a href={txUrl(hash)} target="_blank" rel="noopener noreferrer">See the transaction ↗</a></p>}
              </section>
            )}
            {error && <p className="lab-error" role="alert">{error}</p>}
            <a className="lab-btn lab-btn--sm" href={`${KLAB.chain.explorer}/address/${artist}`} target="_blank" rel="noopener noreferrer">Address<span className="lab-sr"> (Etherscan, opens in a new tab)</span></a>
          </aside>
        </div>
      ))}
    </div>
  )
}
