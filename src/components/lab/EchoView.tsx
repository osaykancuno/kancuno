'use client'
// T.07 Ekho: K1N0 echoes the collections you carry. Pick up to three (from a wallet, read only,
// or by hand, no wallet at all): each lights a block of the head, the three together set the
// background, the speed and the view. The echo is a look: it goes on any K1N0 you hold (saved in
// its Look studio, gas only) or on the K1N0 you are making in the Lab. The colours never change.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ORIGINAL_LOOK } from '@/lib/lab/design'
import { coloursFrom, coloursFromDesign, dataHex, designFromColours, encodeLook, K1N0, NAMES, SLOTS, type Colours } from '@/lib/lab/onchain'
import { dataOf, explain, ONCHAIN, ownedBy, short } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { addressIn, canReadWallets, ECHO_MAX, echoLook, echoParts, readCollection, sortSources, walletCollections, type EchoSource, type WalletCursor } from '@/lib/lab/echo'
import { useLab } from '@/lib/lab/store'
import K1N0Piece from './K1N0Piece'
import { Section } from './controls'
import { Zt } from './Zt'

const ORIGINAL: Colours = [4, 2, 15, 15] // the Original K1N0 (THE K.LAB mark)
type Place = 'echo' | 'wallet' | 'hand' | 'use'
type Target = { kind: 'lab' } | { kind: 'token'; id: number; colours: Colours; title: string }

const parseTitle = (h: string) => {
  const s = h.slice(2)
  const n = parseInt(s.slice(28, 30), 16)
  return String.fromCharCode(...(s.slice(30, 30 + n * 2).match(/.{2}/g) ?? []).map(x => parseInt(x, 16)))
}

export default function EchoView() {
  const router = useRouter()
  const { design: d, set } = useLab()
  const [picked, setPicked] = useState<EchoSource[]>([])
  const { wallets, account, login, error: loginError, access } = useSession()
  const chain = access === 'holder' // an echo is saved on a K1N0 by who holds one
  const [live, setLive] = useState(false) // the 3D piece comes after the page: it would double its size
  useEffect(() => setLive(true), [])
  const [walletId, setWalletId] = useState('')
  const [who, setWho] = useState('')
  const [round, setRound] = useState(0) // one more reading of the same address
  const readWallet = (a: string) => { setWho(a); setRound(n => n + 1) }
  const [typedWho, setTypedWho] = useState('')
  const [list, setList] = useState<EchoSource[] | null>(null)
  const [next, setNext] = useState<WalletCursor>(null)
  const [filter, setFilter] = useState('')
  const [mine, setMine] = useState<number[]>([])
  const [target, setTarget] = useState<Target>({ kind: 'lab' })
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [place, setPlace] = useState<Place>('echo') // the section that asked: its answer is said there, not at the end of the page
  const linked = useRef(false)

  // logged in from the bar: read that wallet (read only), unless another address was asked for
  useEffect(() => { if (account) setWho(w => w || account) }, [account])

  // the bar shows a login that failed only once it has a login: here it is said on the page
  const oldError = useRef(loginError) // one from before this page was opened is not news
  useEffect(() => { if (loginError && loginError !== oldError.current) { setPlace('wallet'); setStatus(''); setError(loginError) } oldError.current = '' }, [loginError])

  // an echo shared as a link (?c=0x…,0x…): read the names from the contracts themselves
  useEffect(() => {
    if (linked.current) return
    linked.current = true
    const raw = new URLSearchParams(window.location.search).get('c')
    if (!raw) return
    const addrs = [...new Set(raw.split(',').map(addressIn).filter((a): a is string => !!a))].slice(0, ECHO_MAX)
    if (!addrs.length) return
    setPlace('echo')
    setBusy('Reading the shared Ekho…')
    Promise.all(addrs.map(a => readCollection(a).catch(() => ({ address: a, name: short(a) }))))
      .then(rows => setPicked(rows), () => undefined)
      .finally(() => setBusy(''))
  }, [])

  // a wallet to read: its collections (Blockscout)
  useEffect(() => {
    if (!who) return
    const ctl = new AbortController()
    setList(null)
    setNext(null)
    setError('')
    setFilter('')
    setPlace('wallet')
    setStatus('')
    setBusy('Reading the wallet… a wallet with many collections can take half a minute.')
    walletCollections(who, null, ctl.signal).then(r => {
      if (ctl.signal.aborted) return
      setList(sortSources(r.list))
      setNext(r.next)
      setBusy('')
    }, e => {
      if (ctl.signal.aborted) return
      setBusy('')
      setError(e instanceof Error ? e.message : 'The wallet could not be read.')
    })
    return () => ctl.abort()
  }, [who, round])

  // the K1N0 it holds
  useEffect(() => {
    setMine([])
    setTarget({ kind: 'lab' })
    if (!who || !chain) return
    let alive = true
    ownedBy(who).then(ids => { if (alive) setMine([...ids].sort((a, b) => a - b)) }, () => undefined)
    return () => { alive = false }
  }, [who, chain])

  const readMore = async () => {
    if (!who || !next || busy) return
    setPlace('wallet')
    setStatus('')
    setError('')
    setBusy('Reading more collections…')
    try {
      const r = await walletCollections(who, next)
      setList(l => {
        const known = new Set((l ?? []).map(x => x.address))
        return [...(l ?? []), ...sortSources(r.list.filter(x => !known.has(x.address)))]
      })
      setNext(r.next)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The wallet could not be read.')
    } finally {
      setBusy('')
    }
  }

  // the K1N0 the echo is shown on: one you hold (its colours from the contract) or the Lab's
  const pickToken = async (id: number) => {
    setPlace('use')
    setStatus('')
    setError('')
    setBusy(`Reading K1N0 #${id}…`)
    try {
      const h = await dataOf(id)
      setTarget({ kind: 'token', id, colours: coloursFrom('0x' + h.slice(2, 10)), title: parseTitle(h) })
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy('')
    }
  }

  // the design's own colours, or the Original's when they cannot make a K1N0 (a black field, a block lost in it)
  const own = useMemo(() => { const c = coloursFromDesign(d); return d.look || !c.problems.length ? c.colours : null }, [d])
  const labColours = own ?? ORIGINAL
  const colours = target.kind === 'token' ? target.colours : labColours
  const look = useMemo(() => echoLook(picked.map(p => p.address)), [picked])
  const shown = look ?? (target.kind === 'lab' && d.look ? d.look : ORIGINAL_LOOK)
  const data = useMemo(() => dataHex(colours, shown, 1, target.kind === 'token' ? target.title : ''), [colours, shown, target])
  const parts = useMemo(() => echoParts(picked), [picked])

  const toggle = (s: EchoSource) => {
    if (!busy) { setPlace('wallet'); setError('') }
    setStatus('')
    if (picked.some(x => x.address === s.address)) { setPicked(p => p.filter(x => x.address !== s.address)); return }
    if (picked.length >= ECHO_MAX) { setStatus('Three at most: one for each coloured block. Remove one first.'); return }
    setPicked(p => (p.length >= ECHO_MAX || p.some(x => x.address === s.address) ? p : [...p, s]))
  }
  const move = (i: number, by: number) => setPicked(p => {
    const j = i + by
    if (j < 0 || j >= p.length) return p
    const out = [...p]
    ;[out[i], out[j]] = [out[j], out[i]]
    return out
  })

  const connectWallet = async () => {
    setPlace('wallet')
    setStatus('')
    const w = wallets.find(x => x.id === walletId) ?? wallets[0]
    if (!w) { setError('No wallet found. Paste an address instead, or add collections by hand.'); return }
    setError('')
    setBusy('Connecting (read only)…')
    try {
      const a = await login(w) // remembered like a login from the bar
      if (a) readWallet(a)
      else setBusy('')
    } catch (e) {
      setBusy('')
      setError(explain(e))
    }
  }
  const readTyped = (e: FormEvent) => {
    e.preventDefault()
    setPlace('wallet')
    setStatus('')
    const a = addressIn(typedWho)
    if (!a) { setError('Paste a wallet address (0x…).'); return }
    readWallet(a)
  }
  const addByHand = async (e: FormEvent) => {
    e.preventDefault()
    setPlace('hand')
    setStatus('')
    setError('')
    const a = addressIn(typed)
    if (!a) { setError('Paste a contract address, or a link that has one (OpenSea, Etherscan).'); return }
    if (picked.some(p => p.address === a)) { setStatus('Already in your Ekho.'); return }
    if (picked.length >= ECHO_MAX) { setStatus('Three at most: remove one first.'); return }
    setError('')
    setBusy('Reading the collection…')
    try {
      const s = await readCollection(a)
      setPicked(p => (p.length >= ECHO_MAX || p.some(x => x.address === s.address) ? p : [...p, s]))
      setTyped('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This collection could not be read.')
    } finally {
      setBusy('')
    }
  }

  const echoUrl = () => `https://k1n0.art/ekho?c=${picked.map(p => p.address).join(',')}`
  const copy = async (text: string, done: string) => {
    setPlace('use')
    setError('')
    try { await navigator.clipboard.writeText(text); setStatus(done) } catch { setStatus('Copy failed: select the address bar instead.') }
  }
  const useInEditor = () => {
    if (!look) return
    set(x => designFromColours(labColours, x, look, x.name))
    router.push('/editor')
  }

  const shownList = (list ?? []).filter(s => !filter || `${s.name} ${s.symbol ?? ''}`.toLowerCase().includes(filter.toLowerCase()))

  const said = (at: Place) => (
    <>
      <p className="lab-status" role="status" aria-live="polite">{place === at ? busy || status : ''}</p>
      {place === at && error && <p className="lab-error" role="alert">{error}</p>}
    </>
  )

  return (
    <div className="lab-tool lab-near">
      <header className="lab-tool__head">
        <span className="lab-label">T.07</span>
        <h1 className="lab-tool__title">Ekho</h1>
        <p className="lab-note"><Zt>K1N0 echoes the collections you carry.</Zt></p>
      </header>

      <div className="lab-tool__stagewrap">
        <div className="lab-stage ec-stage">
          {live && <K1N0Piece data={data} label={look ? 'K1N0 with your Ekho, in 3D: drag to turn it' : 'K1N0 in 3D: pick collections to hear its Ekho'} />}
          {look && <span className="tv-badge">Ekho · preview</span>}
        </div>
        <p className="lab-note ec-on">
          On {target.kind === 'token' ? <Zt>{`K1N0 #${target.id}`}</Zt> : <Zt>{own ? 'your K1N0 in the Lab' : 'the Original K1N0'}</Zt>}
          {' · '}{colours.map((c, i) => <span key={i} className="tv-col"><i style={{ background: K1N0[c] }} />{NAMES[c]}</span>)}
        </p>
        {parts.length > 0 && (
          <ul className="ec-parts" aria-label="What each collection lights">
            {parts.map(p => <li key={p.slot}><span>{p.slot}</span><strong>{p.fx}</strong><em>{p.by}</em></li>)}
          </ul>
        )}
      </div>

      <div className="lab-controls">
        <Section title={`Your Ekho · ${picked.length}/${ECHO_MAX}`} aside={picked.length > 0 ? <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setPicked([])}>Clear</button> : undefined}>
          {picked.length === 0 ? (
            <p className="lab-note">Pick up to three collections. The first lights the {SLOTS[1].toLowerCase()} block, the second the {SLOTS[2].toLowerCase()}, the third the {SLOTS[3].toLowerCase()}. Together they set the background, the speed and the view.</p>
          ) : (
            <ol className="ec-picked">
              {picked.map((p, i) => (
                <li key={p.address}>
                  <span className="ec-picked__slot">{SLOTS[i + 1]}</span>
                  <span className="ec-picked__name">{p.name}</span>
                  <span className="ec-picked__ctl">
                    <button type="button" className="lab-btn lab-btn--sm lab-btn--icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${p.name} up`}>↑</button>
                    <button type="button" className="lab-btn lab-btn--sm lab-btn--icon" onClick={() => move(i, 1)} disabled={i === picked.length - 1} aria-label={`Move ${p.name} down`}>↓</button>
                    <button type="button" className="lab-btn lab-btn--sm lab-btn--icon" onClick={() => toggle(p)} aria-label={`Remove ${p.name}`}>×</button>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="lab-note">The same collections always give the same Ekho. No collection counts more than another, and the colours of a <Zt>K1N0</Zt> never change: an Ekho is a look.</p>
          {said('echo')}
        </Section>

        <Section title="From a wallet">
          {!canReadWallets() ? (
            <p className="lab-note">Reading a wallet works on Ethereum mainnet. Add collections by hand below.</p>
          ) : (
            <>
              <div className="lab-row">
                {wallets.length > 1 && !who && (
                  <select className="lab-select" aria-label="Wallet to read" value={walletId || wallets[0].id} onChange={e => setWalletId(e.target.value)}>
                    {wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                )}
                <button type="button" className="lab-btn lab-btn--sm" onClick={connectWallet} disabled={!!busy}>{who ? 'Read another wallet' : 'Connect, read only'}</button>
              </div>
              <form className="lab-row" onSubmit={readTyped}>
                <label className="lab-sr" htmlFor="ec-who">Wallet address</label>
                <input id="ec-who" className="lab-input ec-input" value={typedWho} onChange={e => setTypedWho(e.target.value)} placeholder="or paste any address 0x…" spellCheck={false} autoComplete="off" />
                <button type="submit" className="lab-btn lab-btn--sm" disabled={!!busy}>Read</button>
              </form>
              {said('wallet')}
              <p className="lab-note">Nothing to sign, nothing stored. The address is looked up through Blockscout’s public explorer; what you pick stays in this browser.</p>
              {who && list && (
                <>
                  <p className="lab-label">{short(who)} · {list.length}{next ? '+' : ''} collections</p>
                  {list.length > 8 && <input className="lab-input" aria-label="Filter collections" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter by name" />}
                  {shownList.length ? (
                    <div className="ec-list" role="group" aria-label="Collections in this wallet">
                      {shownList.map(s => {
                        const on = picked.findIndex(p => p.address === s.address)
                        return (
                          <button key={s.address} type="button" className="ec-chip" aria-pressed={on >= 0} onClick={() => toggle(s)}>
                            {on >= 0 && <span className="ec-chip__n">{on + 1}</span>}{s.name}
                          </button>
                        )
                      })}
                    </div>
                  ) : <p className="lab-note">{list.length ? 'No collection with that name.' : 'No ERC-721 collections found here. Add them by hand below.'}</p>}
                  {next && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={readMore} disabled={!!busy}>More collections</button>}
                </>
              )}
            </>
          )}
        </Section>

        <Section title="By hand · no wallet">
          <form className="lab-row" onSubmit={addByHand}>
            <label className="lab-sr" htmlFor="ec-add">Collection contract or link</label>
            <input id="ec-add" className="lab-input ec-input" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Contract 0x… or an OpenSea / Etherscan link" spellCheck={false} autoComplete="off" />
            <button type="submit" className="lab-btn lab-btn--sm" disabled={!!busy || picked.length >= ECHO_MAX}>Add</button>
          </form>
          {said('hand')}
          <p className="lab-note">Any ERC-721 collection on Ethereum, held or simply loved. Its name is read from the contract.</p>
        </Section>

        <Section title="Use it">
          {mine.length > 0 && (
            <div className="lab-row">
              <span className="lab-label">Show on</span>
              <div className="lab-seg" role="group" aria-label="Show the Ekho on">
                <button type="button" aria-pressed={target.kind === 'lab'} onClick={() => setTarget({ kind: 'lab' })}>The Lab</button>
                {mine.slice(0, 12).map(id => (
                  <button key={id} type="button" aria-pressed={target.kind === 'token' && target.id === id} onClick={() => pickToken(id)} disabled={!!busy}><Zt>{`#${id}`}</Zt></button>
                ))}
              </div>
            </div>
          )}
          {target.kind === 'token' ? (
            <>
              {look
                ? <Link className="lab-btn lab-btn--primary" href={`/token?id=${target.id}&look=${encodeLook(look)}&from=echo`}><Zt>{`Save it on K1N0 #${target.id}`}</Zt></Link>
                : <button type="button" className="lab-btn lab-btn--primary" disabled><Zt>{`Save it on K1N0 #${target.id}`}</Zt></button>}
              <p className="lab-note">Opens its Look studio with the Ekho ready: you confirm and save it on-chain, for the gas only. It joins its story of looks.</p>
            </>
          ) : (
            <>
              <button type="button" className="lab-btn lab-btn--primary" onClick={useInEditor} disabled={!look}>Use it in the K Editor</button>
              <p className="lab-note">
                The Ekho becomes the look of your <Zt>K1N0</Zt> in the Lab, {d.look ? 'its colours kept.' : own ? 'its field and its three front blocks kept, in the nearest K1N0 colours; the rest is black. Undo brings your design back.' : 'in the colours of the Original K1N0. Undo brings your design back.'}
                {chain ? <> Read your wallet above to save the Ekho on your <Zt>K1N0</Zt>.</> : ONCHAIN.open && <> Hold a <Zt>K1N0</Zt>? Log in from the bar at the top to save the Ekho on it.</>}
              </p>
            </>
          )}
          <div className="lab-row">
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => copy(echoUrl(), 'Ekho link copied.')} disabled={!!busy || !look}>Copy the Ekho link</button>
            <Link className="lab-btn lab-btn--sm lab-btn--ghost" href="/aura">Wear it next to your PFP · Aura</Link>
          </div>
          {said('use')}
        </Section>
      </div>
    </div>
  )
}
