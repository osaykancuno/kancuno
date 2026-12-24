'use client'
// A K1N0, read from Ethereum: the piece in 3D exactly as its NFT shows it, the image the contract
// draws, its traits and the story of its looks. Anyone can try a look here and share it as a link;
// the holder saves it on-chain (gas only), and it joins the story.
import { Zt } from './Zt'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { defaultDesign } from '@/lib/lab/design'
import {
  BG_FX, dataHex, decodeData, decodeLook, designFromColours, encodeLook, FINISHES, HEAD_FX, K1N0, MAX_SUPPLY, MOTIONS, NAMES, SLOTS, SPEEDS, type Colours, type Look,
} from '@/lib/lab/onchain'
import {
  AGENT, canSetLook, collectionUrl, contractUrl, dataOf, ensureChain, explain, isMinted, KLAB, lookHistory, looksTotal, KPAINT, PASS, ownerOf, paintOf, revealedBy, sendLook, short,
  tokenMarketUrl, tokenMeta, txUrl, waitTx, wornSkin, type LookEntry, type Worn,
} from '@/lib/lab/chain'
import { paintB64 } from '@/lib/lab/paint/onchain'
import { useSession } from '@/lib/lab/session'
import { KULTURA } from '@/lib/kultura/open'
import { useLab } from '@/lib/lab/store'
import AgentPanel from './AgentPanel'
import Door from './Door'
import { WalletList } from './LabLogin'
import K1N0Piece from './K1N0Piece'
import ShareX from './ShareX'
import { Range, Seg } from './controls'

interface Loaded {
  colours: Colours
  title: string
  look: Look
  owner: string
  image: string
  traits: { trait_type: string; value: string | number }[]
  history: LookEntry[]
}
type Tab = 'look' | 'story' | 'agent' | 'details'
const TABS: Tab[] = AGENT.live ? ['look', 'story', 'agent', 'details'] : ['look', 'story', 'details']
const LOOKING: Tab[] = ['story', 'details'] // for who has the link and no K1N0

const when = (t: number) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const lookSummary = (l: Look) =>
  [`bg ${BG_FX[l.fx[0]]}`, ...[1, 2, 3].map(i => `${SLOTS[i].toLowerCase()} ${HEAD_FX[l.fx[i]]}`), SPEEDS[l.speed], ...(l.motion ? [MOTIONS[l.motion]] : []), ...(l.finish ? [FINISHES[l.finish]] : [])].join(' · ')
/** A look from a shared link, only if every value is one the renderer accepts */
const lookFromParam = (p: string | null): Look | null => {
  if (!p || !/^0x[0-9a-f]{16}$/i.test(p)) return null
  const l = decodeLook(p)
  const ok = l.fx[0] < BG_FX.length && l.fx.slice(1).every(v => v < HEAD_FX.length) && l.speed < SPEEDS.length &&
    l.yaw >= -180 && l.yaw <= 178 && l.pitch >= 20 && l.pitch <= 89 && l.zoom >= 60 && l.zoom <= 190
  return ok ? l : null
}
const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1))
/** A random look, by the same rule as THE K.LAB mark in the NFT (viewer3.js remix) and the K Editor's
 *  (design.ts): every effect, a quarter of the blocks plain, a view near the front */
const surprise = (): Look => ({
  fx: [rnd(0, BG_FX.length - 1), ...[0, 0, 0].map(() => (Math.random() < 0.25 ? 0 : rnd(1, HEAD_FX.length - 1)))] as Look['fx'],
  speed: rnd(0, 3),
  motion: Math.random() < 0.45 ? 0 : rnd(1, 3),
  finish: Math.random() < 0.25 ? 0 : rnd(1, FINISHES.length - 1),
  yaw: rnd(-30, 30) * 2,
  pitch: rnd(52, 84),
  zoom: rnd(88, 120),
})

export default function TokenView() {
  const params = useSearchParams()
  const router = useRouter()
  const { set } = useLab()
  const raw = params.get('id')
  const has = raw !== null && /^\d{1,6}$/.test(raw) // #0 is a real K1N0 too
  const id = has ? Number(raw) : -1
  const shared = params.get('look')
  const fromEcho = params.get('from') === 'echo' // the look was made in T.07 Echo
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [paint, setPaint] = useState<{ b64: string; by: string; worn: Worn | null } | null>(null) // its K PAINT
  const [unrevealed, setUnrevealed] = useState(false) // a number with no K1N0 yet: a pass can reveal it
  const [goto, setGoto] = useState('')
  const [draft, setDraft] = useState<Look | null>(null) // the look being tried
  const [fromLink, setFromLink] = useState(false)
  const [picked, setTab] = useState<Tab>('look')
  const { wallets, wallet: loggedIn, account, login, access } = useSession()
  const inside = access === 'holder' // a K1N0's link is for everyone to look at (user, 2026-12-24); what changes it is for who holds one
  const tabs = inside ? TABS : LOOKING
  const tab = tabs.includes(picked) ? picked : tabs[0]
  const [walletId, setWalletId] = useState('')
  const [addr, setAddr] = useState('')
  const [holder, setHolder] = useState<boolean | null>(null) // may the connected address save looks?
  const [saving, setSaving] = useState('')
  const [saveError, setSaveError] = useState('')
  const [hash, setHash] = useState('')
  const [copied, setCopied] = useState('')
  const [reload, setReload] = useState(0)
  const idNow = useRef(id) // the K1N0 on screen: a save that ends later must not pull the visitor back
  idNow.current = id
  const appliedLink = useRef('') // the ?look= already applied, so a new shared link is applied once

  // logged in from the bar: that address is the one that saves (it can still be changed below)
  useEffect(() => { if (account) setAddr(account) }, [account])

  // a new K1N0 on screen: nothing of the previous one carries over
  useEffect(() => { setSaveError(''); setHash(''); setSaving(''); setCopied('') }, [id])

  useEffect(() => {
    setData(null)
    setError('')
    setUnrevealed(false)
    if (!KLAB.live || !has) return
    if (id > MAX_SUPPLY) { setError(`There is no K1N0 #${id}: numbers go from 0 to ${MAX_SUPPLY.toLocaleString('en')}.`); return }
    let alive = true
    // right after a mint or a new look a public RPC may lag a block: try a few times.
    // NoToken (0x79d93f49) means not minted; anything else is the network.
    const load = async (tries: number): Promise<void> => {
      try {
        const [hex, owner, history] = await Promise.all([dataOf(id), ownerOf(id), lookHistory(id)])
        if (!history.length) throw new Error('lagging node') // every K1N0 has at least its first look
        // the first look of a revealed K1N0 is written under the reveal contract: show who made it
        if (AGENT.live && history.some(h => h.by.toLowerCase() === AGENT.contract)) {
          const who = await revealedBy(id).catch(() => '')
          if (who) history.forEach(h => { if (h.by.toLowerCase() === AGENT.contract) h.by = who })
        }
        const meta = await tokenMeta(id).catch(() => null) // heavy call: the page works without it
        const p = decodeData(hex)
        if (alive) {
          // only an image data URL is shown or offered as a download (never a link of another kind)
          const image = typeof meta?.image === 'string' && /^data:image\/(svg\+xml|png);/.test(meta.image) ? meta.image : ''
          setUnrevealed(false)
          setError('') // a "not revealed yet" shown while re-checking a fresh mint goes away
          setData({ ...p, owner, image, traits: Array.isArray(meta?.attributes) ? meta.attributes : [], history })
          const fresh = !!shared && appliedLink.current !== `${id}:${shared}`
          const linked = fresh ? lookFromParam(shared) : null
          if (shared) appliedLink.current = `${id}:${shared}`
          setDraft(linked && encodeLook(linked) !== encodeLook(p.look) ? linked : null)
          setFromLink(!!linked)
        }
      } catch (e) {
        if (!alive) return
        // NoToken in the revert, or (when the RPC drops revert data) the map of used numbers says so
        const notMinted = /0x79d93f49/.test(JSON.stringify((e as { data?: unknown })?.data ?? '')) || (await isMinted(id).catch(() => true)) === false
        if (!alive) return
        // say it at once (most numbers are simply not minted); keep re-checking in case a fresh mint is lagging
        setUnrevealed(notMinted && id > 0)
        if (notMinted) setError(`K1N0 #${id} is not revealed yet.`)
        if (tries > 0) { await new Promise(r => setTimeout(r, notMinted ? 2500 : 4000)); return load(tries - 1) }
        setError(notMinted ? `K1N0 #${id} is not revealed yet.` : 'Ethereum could not be read right now. Reload the page to try again.')
      }
    }
    load(3)
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has, id, reload, shared])

  // what it wears (K PAINT): drawn on the piece, and said with its artist
  useEffect(() => {
    setPaint(null)
    if (!KPAINT.live || !data) return
    let alive = true
    paintOf(id).then(async p => {
      if (!p || !alive) return
      const worn = p.skin ? await wornSkin(id, p.skin).catch(() => null) : null
      if (alive) setPaint({ b64: paintB64(p.density, p.data), by: p.by, worn })
    }).catch(() => undefined)
    return () => { alive = false }
  }, [id, data])

  // is the connected address the holder (or an app the holder chose)?
  useEffect(() => {
    setHolder(null)
    if (!addr || !data) return
    let alive = true
    canSetLook(id, addr).then(ok => { if (alive) setHolder(ok) }, () => undefined)
    return () => { alive = false }
  }, [addr, id, data])

  const look = draft ?? data?.look ?? null
  const shown = useMemo(() => (data && look ? dataHex(data.colours, look, looksTotal(data.history), data.title) : ''), [data, look])
  const edit = (p: Partial<Look>) => setDraft(d => ({ ...(d ?? data!.look), ...p }))
  const setFx = (slot: number, v: number) => edit({ fx: (look!.fx.map((x, i) => (i === slot ? v : x)) as Look['fx']) })
  const same = !!draft && !!data && encodeLook(draft) === encodeLook(data.look)
  const wallet = () => (walletId ? wallets.find(x => x.id === walletId) : loggedIn) ?? loggedIn ?? wallets[0]

  const connectWallet = async () => {
    const w = wallet()
    if (!w) { setSaveError('A wallet is needed: install Rabby or MetaMask, or use WalletConnect on a phone.'); return '' }
    setSaveError('')
    setSaving('Connecting…')
    try {
      const a = await login(w) // the Lab remembers it, like a login from the bar
      if (!a) throw Object.assign(new Error('The wallet did not connect. Nothing changed.'), { code: 1 })
      setAddr(a)
      return a
    } finally {
      setSaving('')
    }
  }

  const save = async () => {
    if (!data || !draft || same) return
    const w = wallet()
    const chosen = draft // the look on screen when Save was pressed
    try {
      const a = await connectWallet() // every time: the account in the wallet may have changed
      if (!a || !w) return
      setSaving('Checking…')
      await ensureChain(w.provider)
      if (!(await canSetLook(id, a))) throw new Error(`Only the holder of K1N0 #${id} (${short(data.owner)}), or an app they chose, can save its look. Share it with them as a link.`)
      if (idNow.current !== id) return
      setSaving('Confirm in your wallet…')
      const h = await sendLook(w.provider, a, id, chosen)
      if (idNow.current !== id) return // the visitor moved to another K1N0 while the wallet was open
      setHash(h)
      setSaving('Saving on-chain…')
      await waitTx(h)
      // public RPCs may lag a block: wait until the new look is readable, then show it
      const before = looksTotal(data.history)
      for (let i = 0; i < 8; i++) {
        const n = looksTotal(await lookHistory(id).catch(() => []))
        if (n > before) break
        await new Promise(r => setTimeout(r, 3000))
      }
      setSaving('')
      if (idNow.current !== id) return // the visitor moved to another K1N0 meanwhile
      setFromLink(false)
      router.replace(`/token?id=${id}`, { scroll: false })
      setReload(r => r + 1)
    } catch (e) {
      setSaving('')
      setSaveError(e instanceof Error && !(e as { code?: number }).code ? e.message : explain(e))
    }
  }

  const pageUrl = (l?: Look) => `https://k1n0.art/token?id=${id}${l ? `&look=${encodeLook(l)}` : ''}`
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what) } catch { setCopied('Copy failed: select the address bar instead.') }
    setTimeout(() => setCopied(''), 2500)
  }

  const remix = () => {
    if (!data) return
    set(designFromColours(data.colours, defaultDesign(), look ?? data.look, `Remix of K1N0 ${id}`))
    router.push('/editor')
  }

  if (!has && !inside) return <Door need="holder" /> // no number: there is nothing to look at

  const looks = data ? looksTotal(data.history) : 0
  const youHold = holder === true
  const share = `K1N0 #${id} on THE K.LAB: fully on-chain, and its look keeps changing.`

  return (
    <div className="lab-tool tv">
      <header className="lab-tool__head tv-head">
        <span className="lab-label">K1N0</span>
        <h1 className="lab-tool__title"><Zt>{has ? `K1N0 #${id}` : 'K1N0'}</Zt></h1>
        <p className="lab-note">{data ? <Zt>{id === 0 ? 'Genesis · The first K1N0' : id === 1 ? `Genesis · ${data.title}` : data.title || 'Untitled'}</Zt> : `From #0 to #${MAX_SUPPLY.toLocaleString('en')}, each with four colours of its own, fully on-chain.`}</p>
        {inside && <div className="tv-head__go">
          <form className="lab-row" onSubmit={e => { e.preventDefault(); const n = Math.floor(Number(goto)); if (goto !== '' && n >= 0 && n <= MAX_SUPPLY) router.push(`/token?id=${n}`) }}>
            <label className="lab-label" htmlFor="tv-id">Go to #</label>
            <input id="tv-id" className="tv-input" inputMode="numeric" value={goto} onChange={e => setGoto(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={String(has ? id : 0)} />
            <button type="submit" className="lab-btn lab-btn--sm">Go</button>
          </form>
          <Link className="lab-btn lab-btn--sm lab-btn--ghost" href="/mine"><span><Zt>My K1N0</Zt></span></Link>
        </div>}
      </header>

      {!KLAB.live ? (
        <div className="lab-panel lab-section">
          <p>The <Zt>K1N0</Zt> contract is not live yet. Make your K1N0 now: when the K1N0 Pass opens, revealing it is one click away.</p>
          <Link className="lab-btn lab-btn--primary" href="/editor">Open the K Editor</Link>
        </div>
      ) : (
        <div className="tv-grid">
          <div className="tv-main">
            <div className="lab-stage tv-stage">
              {data && shown
                ? <K1N0Piece data={shown} paint={paint?.b64} label={`K1N0 #${id} in 3D: drag to turn it`} />
                : (
                  <div className="tv-empty">
                    <p className="lab-note"><Zt>{error || (has ? 'Reading Ethereum…' : 'Choose a K1N0 above.')}</Zt></p>
                    {unrevealed && <Link className={PASS.live ? 'lab-btn lab-btn--primary' : 'lab-btn'} href="/reveal">{PASS.live ? 'Reveal it' : 'Reveal it · Coming soon'}</Link>}
                  </div>
                )}
              {draft && <span className="tv-badge">{fromLink ? (fromEcho ? 'Echo · preview' : 'Shared look · preview') : 'New look · preview'}</span>}
            </div>
            {data && (
              <>
                <p className="lab-note tv-hint">{draft ? 'Only you see this look until the holder saves it on-chain.' : 'Drag to turn it, scroll to zoom, double-click for its view.'}</p>
                <div className="tv-actions">
                  <a className="lab-btn lab-btn--sm" href={tokenMarketUrl(id)} target="_blank" rel="noopener noreferrer">OpenSea<span className="lab-sr"> (opens in a new tab)</span></a>
                  <ShareX id={id} text={share} small />
                  <button type="button" className="lab-btn lab-btn--sm" onClick={() => copy(pageUrl(), 'Link copied.')}>Copy link</button>
                  <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={remix}>Open in the K Editor</button>
                </div>
                <p className="lab-status" role="status" aria-live="polite">{copied}</p>
              </>
            )}
          </div>

          {data && look && (
            <div className="tv-side">
              <div className="lab-panel tv-card">
                <div className="tv-colours" aria-label="Its four colours, fixed forever">
                  {data.colours.map((c, i) => <span key={i} className="tv-col"><i style={{ background: K1N0[c] }} />{SLOTS[i]}: {NAMES[c]}</span>)}
                </div>
                <p className="lab-note">
                  Held by <a href={`${KLAB.chain.explorer}/address/${data.owner}`} target="_blank" rel="noopener noreferrer">{short(data.owner)}</a>
                  {youHold && <strong className="tv-you"> · that’s you</strong>} · {looks} {looks === 1 ? 'look' : 'looks'} so far
                </p>
                {paint && (
                  <p className="lab-note">
                    {paint.worn
                      ? <>Wears <strong>{KULTURA.open ? <Link href={`/kultura?s=${paint.worn.skin}`}><Zt>{paint.worn.name}</Zt></Link> : <Zt>{paint.worn.name}</Zt>}</strong>, a skin by <Link href={`/artist?a=${paint.worn.artist}`}>{short(paint.worn.artist)}</Link>{paint.worn.editions > 0 && ` · edition ${paint.worn.edition} of ${paint.worn.editions}, which stays with this K1N0`}</>
                      : <>Painted on-chain by {short(paint.by)}, in its own colours</>}
                  </p>
                )}
              </div>

              {!inside && (
                <div className="lab-panel lab-section">
                  <p className="lab-note"><Zt>Its colours never change. Its look does, whenever its holder likes: this side of the Lab opens with a K1N0.</Zt></p>
                  {access === 'out' ? <><p className="lab-note"><Zt>Hold one? Log in with its wallet.</Zt></p><WalletList /></>
                    : access !== 'checking' && <Link className="lab-btn lab-btn--sm" href="/reveal"><span><Zt>What opens it</Zt></span> <span aria-hidden="true">→</span></Link>}
                </div>
              )}
              <div className="tv-tabs" role="tablist" aria-label="K1N0 tools">
                {tabs.map(t => (
                  <button key={t} type="button" role="tab" id={`tv-tab-${t}`} aria-controls={`tv-panel-${t}`} aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} className="tv-tab" onClick={() => setTab(t)}
                    onKeyDown={e => {
                      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
                      if (!step && e.key !== 'Home' && e.key !== 'End') return
                      e.preventDefault()
                      const next = e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length]
                      setTab(next)
                      document.getElementById(`tv-tab-${next}`)?.focus()
                    }}>
                    {t === 'look' ? (AGENT.live ? 'Look' : 'Look studio') : t === 'story' ? <>Story<span className="tv-tab__n"> · {looks}</span></> : t === 'agent' ? 'Agent' : 'Details'}
                  </button>
                ))}
              </div>

              {tab === 'look' && (
                <section className="lab-panel lab-section" role="tabpanel" tabIndex={0} id="tv-panel-look" aria-labelledby="tv-tab-look">
                  <p className="lab-note">An effect for each colour, a motion and a finish for the whole K1N0 (made only of its own colours), the speed and the view; the colours never change. Try any of them: the holder of this one saves it on-chain, for the gas only.</p>
                  {/* while a look is being saved, the preview cannot change: the wallet signs exactly what is shown */}
                  <fieldset className="tv-fieldset" disabled={!!saving}>
                  <div className="tv-fx">
                    {SLOTS.map((name, slot) => (
                      <label key={name} className="tv-fx__row">
                        <span><i style={{ background: K1N0[data.colours[slot]] }} />{name}</span>
                        <select value={look.fx[slot]} onChange={e => setFx(slot, Number(e.target.value))}>
                          {(slot === 0 ? BG_FX : HEAD_FX).map((n, i) => <option key={n} value={i}>{n}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                  <div className="tv-fx">
                    <label className="tv-fx__row">
                      <span>Motion</span>
                      <select value={look.motion ?? 0} onChange={e => edit({ motion: Number(e.target.value) })}>
                        {MOTIONS.map((n, i) => <option key={n} value={i}>{n}</option>)}
                      </select>
                    </label>
                    <label className="tv-fx__row">
                      <span>Finish</span>
                      <select value={look.finish ?? 0} onChange={e => edit({ finish: Number(e.target.value) })}>
                        {FINISHES.map((n, i) => <option key={n} value={i}>{n}</option>)}
                      </select>
                    </label>
                  </div>
                  <Seg label="Speed" value={String(look.speed)} options={SPEEDS.map((n, i) => ({ value: String(i), label: n }))} onChange={v => edit({ speed: Number(v) })} />
                  <Range label="Turn" min={-180} max={178} step={2} value={look.yaw} format={v => `${v}°`} onChange={v => edit({ yaw: v })} />
                  <Range label="Height" min={20} max={89} step={1} value={look.pitch} format={v => `${v}°`} onChange={v => edit({ pitch: v })} />
                  <Range label="Zoom" min={60} max={190} step={1} value={look.zoom} format={v => `${v}%`} onChange={v => edit({ zoom: v })} />
                  <div className="lab-row">
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => { setDraft(surprise()); setFromLink(false) }}>Surprise me</button>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => edit({ yaw: 0, pitch: 74, zoom: 100 })}>Front view</button>
                    <Link className="lab-btn lab-btn--sm" href="/echo">Echo</Link>
                    {draft && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => { setDraft(null); setFromLink(false) }} disabled={!!saving}>Back to the saved look</button>}
                  </div>

                  </fieldset>

                  <div className="tv-save">
                    {holder === false ? (
                      <>
                        <p className="lab-note">{short(addr)} does not hold this <Zt>K1N0</Zt>. Send the holder your look: they open the link and save it.</p>
                        <div className="lab-row">
                          <button type="button" className="lab-btn lab-btn--primary" onClick={() => copy(pageUrl(look), 'Look link copied: send it to the holder.')} disabled={!draft || same}>Copy the link to this look</button>
                          <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => { setAddr(''); setSaveError('') }}>Use another account</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="lab-row">
                          {wallets.length > 1 && !addr && (
                            <select className="tv-wallet" aria-label="Wallet to save with" value={wallet()?.id} onChange={e => setWalletId(e.target.value)} disabled={!!saving}>
                              {wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                          )}
                          <button type="button" className="lab-btn lab-btn--primary" onClick={save} disabled={!draft || same || !!saving}>{saving || 'Save this look on-chain'}</button>
                          {!addr && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => connectWallet().catch(e => setSaveError(explain(e)))} disabled={!!saving}>I hold it: connect</button>}
                        </div>
                        {draft && !same && <button type="button" className="tv-linkbtn" onClick={() => copy(pageUrl(look), 'Look link copied.')}>Or copy a link to this look</button>}
                      </>
                    )}
                    {hash && saving && <p className="lab-note"><a href={txUrl(hash)} target="_blank" rel="noopener noreferrer">Follow it on Etherscan ↗</a></p>}
                    {saveError && <p className="lab-error" role="alert">{saveError}</p>}
                  </div>
                </section>
              )}

              {tab === 'story' && (
                <section className="lab-panel lab-section" role="tabpanel" tabIndex={0} id="tv-panel-story" aria-labelledby="tv-tab-story">
                  <p className="lab-note">Every look stays on-chain with who set it and when. Pick one to see it again{inside && '; the holder can bring it back'}.</p>
                  <ol className="tv-history" reversed start={looks}>
                    {[...data.history].reverse().map(h => {
                      const l = decodeLook(h.look)
                      const current = encodeLook(l) === encodeLook(data.look) && h.n === looks
                      return (
                        <li key={h.n}>
                          <button type="button" className="tv-history__item" disabled={!!saving} onClick={() => { setDraft(current ? null : l); setFromLink(false); setTab('look') }} title="Show this look">
                            <strong>Look {h.n}{current ? ' · now' : ''}</strong> · {short(h.by)} · {when(h.time)}
                            <span>{lookSummary(l)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                </section>
              )}

              {tab === 'agent' && (
                <AgentPanel key={id} id={id} colours={data.colours} look={data.look} title={data.title} youHold={youHold} notHolder={holder === false}
                  connect={async () => { const a = await connectWallet(); const w = wallet(); return a && w ? { from: a, provider: w.provider } : null }} />
              )}

              {tab === 'details' && (
                <section className="lab-panel lab-section" role="tabpanel" tabIndex={0} id="tv-panel-details" aria-labelledby="tv-tab-details">
                  <div className="tv-details">
                    {data.image && (
                      <figure className="tv-onchain">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={data.image} alt={`The image of K1N0 #${id}, drawn by the contract`} width={180} height={180} />
                        <figcaption className="lab-label">Its image, drawn by the contract</figcaption>
                        <a className="lab-btn lab-btn--sm" href={data.image} download={`K1N0-${id}.${data.image.startsWith('data:image/png') ? 'png' : 'svg'}`}>Download image</a>
                      </figure>
                    )}
                    {data.traits.length > 0 && (
                      <ul className="tv-traits" aria-label="Traits">
                        {data.traits.map(t => <li key={t.trait_type}><span>{t.trait_type}</span>{String(t.value)}</li>)}
                      </ul>
                    )}
                  </div>
                  <p className="lab-note">Image, 3D piece and data live in the contract on Ethereum: no server, no IPFS. The colours never change; the latest look is what OpenSea shows.</p>
                  <div className="lab-row">
                    <a className="lab-btn lab-btn--sm" href={collectionUrl()} target="_blank" rel="noopener noreferrer">Collection<span className="lab-sr"> (OpenSea, opens in a new tab)</span></a>
                    <a className="lab-btn lab-btn--sm" href={contractUrl()} target="_blank" rel="noopener noreferrer">Contract<span className="lab-sr"> (opens in a new tab)</span></a>
                    <a className="lab-btn lab-btn--sm" href={`${KLAB.chain.explorer}/address/${data.owner}`} target="_blank" rel="noopener noreferrer">Holder<span className="lab-sr"> (opens in a new tab)</span></a>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
