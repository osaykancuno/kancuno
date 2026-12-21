'use client'
// K PAINT skins in K Canvas (once KLabPaint is deployed): any holder previews the skins of THE K.LAB's
// approved artists on their K1N0 and wears one: an open skin for the gas only (a tip to the artist if they
// like), an edition skin by paying its price once, after which that K1N0 wears it again for the gas only,
// also with its next holders. An approved artist publishes the artwork on the canvas as a skin (open or in
// editions), at the finest detail that fits KLabPaint's limits, in three transactions (start, the skin,
// finish with its image), picking up where it stopped if anything interrupts it, and withdraws earnings.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  earningsOf, editionOf, ensureChain, eth, explain, houseFee, isArtist, KPAINT, listSkins, sendAddToSkin, sendApplySkin,
  sendFinishSkin, sendStartSkin, sendWithdraw, short, skinData, skinInfo, skinSale, skinStarted, txUrl, waitTx,
  type Eip1193, type SkinInfo,
} from '@/lib/lab/chain'
import { bake, MAX_IMAGE_BYTES, PAINT_DENSITY, paintB64 } from '@/lib/lab/paint/onchain'
import { paintImage } from '@/lib/lab/paint/image'
import { useSession } from '@/lib/lab/session'
import { Section } from './controls'
import { Zt } from './Zt'

/** KLabPaint's limits for a skin (bytes): its runs, one part, the skin and its image together */
const MAX_SKIN_BYTES = 24_000
const PART = 24_000
const MAX_TOTAL_BYTES = 32_000
/** the details tried, finest first (px per block face) */
const DETAILS = [300, 250, 200, 160, 130, 100, 85, PAINT_DENSITY]
const NAME = /^[A-Za-z0-9 _.'!#-]{1,48}$/

interface Plan { density: number; runs: Uint8Array; image: Uint8Array; key: string }
/** a finished skin with its sale: editions 0 for an open skin */
type Skin = SkinInfo & { price: bigint; editions: number; sold: number }
interface Sale { price: bigint; editions: number }
/** ETH typed by a person, in wei (null if it is not an amount) */
const toWei = (t: string): bigint | null => {
  const m = t.trim().replace(',', '.').match(/^(\d{0,9})(?:\.(\d{0,18}))?$/)
  if (!m || (!m[1] && !m[2])) return null
  return BigInt(m[1] || '0') * BigInt(10) ** BigInt(18) + BigInt((m[2] || '').padEnd(18, '0'))
}
/** an artist's publication under way: the skin (0 until its start is mined) and its start transaction */
interface Progress { skin: number; key: string; started: string }

/** a short fingerprint of a skin, to pick up an interrupted publication of the same one */
const fingerprint = (density: number, runs: Uint8Array) => {
  let h = 2166136261
  for (let i = 0; i < runs.length; i++) h = Math.imul(h ^ runs[i], 16777619)
  return `${density}:${runs.length}:${(h >>> 0).toString(16)}`
}
const plain = (m: string) => Object.assign(new Error(m), { explained: true })
const paintNow = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))) // the status shows before a long bake
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i])
const TOO_DETAILED = 'Too detailed for a skin, even at its lightest. Simplify it a little: fewer tiny marks, more flat areas.'

export default function KSkins({ comp, palette, version, heldId, onPreview, onWorn, onStatus }: {
  /** the composited drawing (null until the canvas is ready) */
  comp: () => HTMLCanvasElement | null
  palette: string[]
  /** changes with every change to the drawing */
  version: number
  /** the K1N0 chosen in the K1N0 panel, if the visitor holds it */
  heldId: number | null
  /** shows the NFT's 3D piece with this paint (density · runs, base64) */
  onPreview: (paintB64: string) => void
  /** K1N0 #id now wears a skin */
  onWorn: (id: number) => void
  onStatus: (m: string) => void
}) {
  const { account, wallet } = useSession()
  const [skins, setSkins] = useState<Skin[] | 'error' | null>(null)
  const [held, setHeld] = useState<Record<number, number>>({}) // skin → the edition the chosen K1N0 holds
  const [heldFor, setHeldFor] = useState<number | null>(null) // the K1N0 those editions were read for
  const [tip, setTip] = useState('')
  const [earned, setEarned] = useState(BigInt(0))
  const [fee, setFee] = useState(1000)
  const [kind, setKind] = useState<'open' | 'edition'>('open')
  const [priceText, setPriceText] = useState('')
  const [editionsText, setEditionsText] = useState('')
  const [artist, setArtist] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [hash, setHash] = useState('')
  const [name, setName] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  // answers that come back later must not reach a closed panel, or a drawing that changed meanwhile
  const stop = useRef<AbortController | null>(null)
  const versionNow = useRef(version)
  versionNow.current = version
  useEffect(() => {
    const c = new AbortController()
    stop.current = c
    return () => c.abort()
  }, [])
  const live = () => !stop.current?.signal.aborted

  const reload = useCallback(() => {
    if (!KPAINT.live) return
    setSkins(null)
    listSkins()
      .then(l => Promise.all(l.filter(s => s.finished).map(async s => ({ ...s, ...(await skinSale(s.id)) }))))
      .then(l => { if (live()) setSkins(l) }, () => { if (live()) setSkins('error') })
  }, [])
  useEffect(reload, [reload])
  // the editions the chosen K1N0 holds: it wears them again for the gas only
  useEffect(() => {
    setHeld({})
    setHeldFor(null)
    if (heldId === null || !Array.isArray(skins)) return
    let alive = true
    Promise.all(skins.filter(s => s.editions).map(async s => [s.id, await editionOf(heldId, s.id)] as const))
      .then(e => { if (alive) { setHeld(Object.fromEntries(e)); setHeldFor(heldId) } }, () => undefined)
    return () => { alive = false }
  }, [heldId, skins])
  const loadEarned = useCallback((who: string | null) => {
    if (!who || !KPAINT.live) return setEarned(BigInt(0))
    earningsOf(who).then(v => { if (live()) setEarned(v) }, () => undefined)
  }, [])
  useEffect(() => loadEarned(account), [account, loadEarned])
  useEffect(() => { if (KPAINT.live) houseFee().then(setFee, () => undefined) }, [])
  useEffect(() => {
    setArtist(false)
    if (!account || !KPAINT.live) return
    let alive = true
    isArtist(account).then(a => { if (alive) setArtist(a) }, () => undefined)
    return () => { alive = false }
  }, [account])
  useEffect(() => setPlan(null), [palette, version]) // another drawing or other colours: measure again

  if (!KPAINT.live) return null

  const run = async (label: string, job: () => Promise<void>) => {
    if (busy) return
    setError('')
    setHash('')
    setBusy(label)
    try { await job() } catch (e) { if (live()) setError(explain(e)) } finally { if (live()) setBusy('') }
  }
  const signer = async () => {
    if (!account || !wallet) throw plain('Log in (top bar) first.')
    await ensureChain(wallet.provider)
    return { w: wallet.provider, from: account }
  }
  const mined = async (h: string, label: string) => {
    setHash(h)
    setBusy(label)
    return waitTx(h, stop.current?.signal)
  }

  const preview = (s: SkinInfo) => run('Loading the skin…', async () => {
    const data = await skinData(s.id)
    if (live()) onPreview(paintB64(s.density, data))
  })
  const wear = (s: Skin, id: number) => run('Checking…', async () => {
    const extra = tip.trim() ? toWei(tip) : BigInt(0)
    if (extra === null) throw plain('The tip is an amount of ETH, like 0.002.')
    const buying = s.editions > 0 && !held[s.id]
    if (buying && s.sold >= s.editions) throw plain('Every edition of this skin is taken.')
    const { w, from } = await signer()
    // the price as it is now (the artist may have lowered it)
    const price = buying ? (await skinSale(s.id)).price : BigInt(0)
    setBusy('Confirm in your wallet…')
    await mined(await sendApplySkin(w, from, id, s.id, price, extra), `K1N0 #${id} puts on “${s.name}”…`)
    if (!live()) return
    setTip('')
    onWorn(id)
    const thanks = extra > BigInt(0) ? ` Your tip of ${eth(extra)} went to the artist.` : ''
    onStatus(`K1N0 #${id} wears “${s.name}” by ${short(s.artist)}${buying ? ', an edition it keeps for good' : ''}. Marketplaces show it at their next refresh.${thanks}`)
    reload()
    loadEarned(from)
  })
  const withdraw = () => run('Checking…', async () => {
    const { w, from } = await signer()
    setBusy('Confirm in your wallet…')
    await mined(await sendWithdraw(w, from), 'Sending your earnings…')
    if (!live()) return
    onStatus(`Your earnings of ${eth(earned)} are in your wallet.`)
    loadEarned(from)
  })

  // the finest detail whose skin and image fit KLabPaint's limits, measured on a copy of the drawing
  const measure = () => run('Measuring the skin…', async () => {
    await paintNow()
    const c = comp()
    if (!c) throw plain('The canvas is not ready yet.')
    const from = versionNow.current
    const snap = document.createElement('canvas')
    snap.width = c.width
    snap.height = c.height
    snap.getContext('2d')!.drawImage(c, 0, 0)
    const base = bake(snap, palette, PAINT_DENSITY, null, true, false, false)
    if (!base.painted) throw plain('Nothing painted yet: paint the skin first.')
    const image = await paintImage(base.runs)
    if (image.length > MAX_IMAGE_BYTES || base.runs.length + image.length > MAX_TOTAL_BYTES) throw plain(TOO_DETAILED)
    const fits = (runs: Uint8Array) => runs.length <= MAX_SKIN_BYTES && runs.length + image.length <= MAX_TOTAL_BYTES
    // the size grows with the detail: halve the range until the finest fit is found (PAINT_DENSITY always fits here)
    let lo = DETAILS.length - 1, best: { density: number; runs: Uint8Array } = { density: PAINT_DENSITY, runs: base.runs }
    let hi = 0
    while (hi < lo) {
      const mid = (hi + lo) >> 1
      setBusy(`Measuring the skin at ${DETAILS[mid]} px…`)
      await paintNow()
      const runs = bake(snap, palette, DETAILS[mid]).runs
      if (fits(runs)) { best = { density: DETAILS[mid], runs }; lo = mid } else hi = mid + 1
    }
    if (!live()) return
    if (versionNow.current !== from) throw plain('The drawing changed while it was measured. Measure it again.')
    setPlan({ ...best, image, key: fingerprint(best.density, best.runs) })
  })

  const publish = () => run('Checking…', async () => {
    if (!plan) return
    const p0 = plan
    const label = name.trim()
    if (!NAME.test(label)) throw plain('Name the skin: letters, digits, spaces and - _ . \' ! # (48 at most).')
    let sale: Sale = { price: BigInt(0), editions: 0 }
    if (kind === 'edition') {
      const price = toWei(priceText), editions = Number(editionsText)
      if (price === null) throw plain('The price is an amount of ETH, like 0.01.')
      if (!Number.isInteger(editions) || editions < 1 || editions > 8362) throw plain('Editions: how many K1N0 may wear it, from 1 to 8,362.')
      sale = { price, editions }
    }
    const { w, from } = await signer()
    const store = `klab:skin-progress:${from}`
    const save = (p: Progress) => { try { localStorage.setItem(store, JSON.stringify(p)) } catch { /* private mode */ } }
    let skin = 0
    let started = ''
    try {
      const p = JSON.parse(localStorage.getItem(store) || 'null') as Progress | null
      if (p && p.key === p0.key) { skin = p.skin; started = p.started }
    } catch { /* nothing to pick up */ }
    if (!skin && started) {
      // started before, its number not read yet: the start transaction tells it
      setBusy('Picking up the skin you started…')
      skin = skinStarted(await mined(started, 'Picking up the skin you started…'))
      save({ key: p0.key, skin, started })
    }
    if (skin) {
      // go on only with this artist's unfinished skin at this detail, holding the start of these very runs
      const s = await skinInfo(skin).catch(() => null)
      const kept = s && s.artist === from && !s.finished && s.density === p0.density && s.bytes <= p0.runs.length ? await skinData(skin) : null
      if (!kept || !same(kept, p0.runs.subarray(0, kept.length))) skin = 0
    }
    if (!skin) {
      setBusy('Confirm 1 of 3 in your wallet: start the skin…')
      started = await sendStartSkin(w, from, label, p0.density)
      save({ key: p0.key, skin: 0, started }) // kept before waiting: an interrupted start is picked up
      skin = skinStarted(await mined(started, 'Starting the skin…'))
      save({ key: p0.key, skin, started })
    }
    // from here on, an interruption leaves a started skin: say how to go on
    try {
      await goOn(skin, p0, w, from, sale)
    } catch (e) {
      throw plain(`${explain(e).replace(/\s*Nothing changed\.?/, '')} Skin #${skin} is started: press Publish again to go on where it stopped.`)
    }
    try { localStorage.removeItem(store) } catch { /* private mode */ }
    const done = await skinInfo(skin).catch(() => null)
    if (!live()) return
    setPlan(p => (p?.key === p0.key ? null : p))
    setName(n => (n.trim() === label ? '' : n))
    onStatus(`Skin #${skin} “${done?.name ?? label}” is published: every holder can wear it now, and it never changes.`)
    reload()
  })
  /** the rest of a publication: the runs not kept yet, then the finish with the image */
  const goOn = async (skin: number, p0: Plan, w: Eip1193, from: string, sale: Sale) => {
    for (let at = (await skinData(skin)).length; at < p0.runs.length; at += PART) {
      setBusy('Confirm 2 of 3 in your wallet: the skin…')
      await mined(await sendAddToSkin(w, from, skin, p0.runs.subarray(at, at + PART)), 'Saving the skin on-chain…')
    }
    // a finished skin never changes: finish it only if it holds exactly these runs
    if (!same(await skinData(skin), p0.runs)) throw plain(`It does not hold the skin measured here yet (the network may lag), so it was not finished.`)
    setBusy('Confirm 3 of 3 in your wallet: finish it with its image…')
    await mined(await sendFinishSkin(w, from, skin, p0.image, sale.price, sale.editions), 'Finishing the skin…')
  }

  const gas = plan ? 3 * 60_000 + (plan.runs.length + plan.image.length) * 217 : 0
  return (
    <Section title="Skins">
      <p className="lab-note"><Zt>Skins by THE K.LAB&apos;s artists, in each K1N0&apos;s own colours. An open skin costs the gas only. An edition skin is worn by a limited number of K1N0, each paying its price once: that K1N0 keeps it for good, with every holder after you. Any K1N0 can go back to its clay at any time. A skin cannot be sold or moved on its own: only the K1N0 changes hands, with everything it wears.</Zt></p>
      {skins === null ? <p className="lab-note">Looking for skins…</p> : skins === 'error' ? (
        <p className="lab-note">The skins could not be read. <button type="button" className="lab-btn lab-btn--sm" onClick={reload}>Try again</button></p>
      ) : skins.length === 0 ? <p className="lab-note">No skins yet.</p> : (
        <ul className="kc-skins">
          {skins.map(s => (
            <li key={s.id} className="kc-skin">
              <div className="kc-skin__name"><Zt>{`“${s.name}”`}</Zt><span className="kc-skin__by">by <Link href={`/artist?a=${s.artist}`}>{short(s.artist)}</Link>{` · ${s.density} px`}</span></div>
              <p className="kc-skin__sale">
                {s.editions === 0 ? 'Open: the gas only'
                  : held[s.id] ? `Edition ${held[s.id]} of ${s.editions} is #${heldId}'s: worn again for the gas only`
                  : `${eth(s.price)} · ${s.sold} of ${s.editions} editions taken`}
              </p>
              <div className="lab-row kc-layerbar">
                <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} aria-label={`Preview “${s.name}” on your K1N0`} onClick={() => preview(s)}>Preview</button>
                {/* an edition's button waits until we know whether this K1N0 already holds one (never a price it would not pay) */}
                {heldId !== null && (s.editions === 0 || (heldFor === heldId && (held[s.id] || s.sold < s.editions))) && (
                  <button type="button" className={s.editions && !held[s.id] ? 'lab-btn lab-btn--sm lab-btn--primary' : 'lab-btn lab-btn--sm'} aria-disabled={!!busy || undefined}
                    aria-label={s.editions && !held[s.id] ? `Get an edition of “${s.name}” for K1N0 #${heldId}, ${eth(s.price)}` : `Wear “${s.name}” on K1N0 #${heldId}`} onClick={() => wear(s, heldId)}>
                    <Zt>{s.editions && !held[s.id] ? `Get it for #${heldId} · ${eth(s.price)}` : `Wear it on #${heldId}`}</Zt>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {heldId === null && Array.isArray(skins) && skins.length > 0 && <p className="lab-note"><Zt>To wear one, pick one of your K1N0 in the K1N0 panel.</Zt></p>}
      {heldId !== null && Array.isArray(skins) && skins.length > 0 && (
        <>
          <label className="lab-label" htmlFor="kc-skin-tip">Tip for the artist (optional)</label>
          <p className="lab-note" id="kc-skin-tip-note"><Zt>Added to the next skin you wear, all of it to its artist.</Zt></p>
          <input id="kc-skin-tip" className="lab-input" type="text" inputMode="decimal" aria-describedby="kc-skin-tip-note" value={tip} onChange={e => setTip(e.target.value)} placeholder="0.002 ETH" autoComplete="off" />
        </>
      )}
      {earned > BigInt(0) && (
        <div className="kc-earned">
          <span><Zt>{`Your earnings: ${eth(earned)}`}</Zt></span>
          <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} onClick={withdraw}>Withdraw</button>
        </div>
      )}

      {artist && (
        <div className="kc-publish">
          <h3 className="lab-label">Publish a skin</h3>
          <p className="lab-note"><Zt>You are one of THE K.LAB&apos;s artists: the artwork on the canvas can become a skin. It keeps the finest detail that fits on-chain (up to 300 px per block face), never changes once finished, and anyone can wear it.</Zt></p>
          <label className="lab-label" htmlFor="kc-skin-name">Name</label>
          <p className="lab-note" id="kc-skin-name-rules">Letters, digits, spaces and - _ . &apos; ! # (48 at most).</p>
          <input id="kc-skin-name" className="lab-input" type="text" maxLength={48} aria-describedby="kc-skin-name-rules" value={name} onChange={e => setName(e.target.value)} placeholder="Night Garden" autoComplete="off" spellCheck={false} />
          <div className="kc-sources" role="radiogroup" aria-label="How the skin is worn">
            <button type="button" role="radio" aria-checked={kind === 'open'} className="kc-source" onClick={() => setKind('open')}><Zt>Open: any K1N0 wears it for the gas only; tips are yours, whole</Zt></button>
            <button type="button" role="radio" aria-checked={kind === 'edition'} className="kc-source" onClick={() => setKind('edition')}><Zt>Editions: a number of K1N0, each paying your price once and keeping it for good</Zt></button>
          </div>
          {kind === 'edition' && (
            <div className="kc-sale">
              <label className="lab-label" htmlFor="kc-skin-price">Price (ETH)</label>
              <input id="kc-skin-price" className="lab-input" type="text" inputMode="decimal" value={priceText} onChange={e => setPriceText(e.target.value)} placeholder="0.01" autoComplete="off" />
              <label className="lab-label" htmlFor="kc-skin-editions">Editions</label>
              <input id="kc-skin-editions" className="lab-input" type="text" inputMode="numeric" value={editionsText} onChange={e => setEditionsText(e.target.value)} placeholder="50" autoComplete="off" />
              <p className="lab-note"><Zt>{`You receive ${100 - fee / 100}% of each price${toWei(priceText) ? ` (${eth((toWei(priceText)! * BigInt(10_000 - fee)) / BigInt(10_000))})` : ''}, THE K.LAB ${fee / 100}% (never more than 10%). Tips are never cut. The price, the editions and this share are fixed when the skin is finished; you can lower the price later, never raise it.`}</Zt></p>
            </div>
          )}
          {plan && (
            <dl className="kc-chain">
              <div><dt>Detail</dt><dd>{plan.density} px per block face</dd></div>
              <div><dt>Size</dt><dd>{`${(plan.runs.length + plan.image.length).toLocaleString('en')} bytes (skin ${plan.runs.length.toLocaleString('en')}, image ${plan.image.length.toLocaleString('en')})`}</dd></div>
              <div><dt>Gas</dt><dd>{`≈ ${gas.toLocaleString('en')} (estimate), in 3 transactions`}</dd></div>
            </dl>
          )}
          <div className="lab-row kc-layerbar">
            <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} onClick={measure}>{plan ? 'Measure again' : 'Measure the skin'}</button>
            {plan && <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} onClick={() => onPreview(paintB64(plan.density, plan.runs))}>Preview</button>}
            {plan && <button type="button" className="lab-btn lab-btn--primary" aria-disabled={!!busy || undefined} onClick={publish}>Publish</button>}
          </div>
        </div>
      )}
      <p className="lab-status" role="status">{busy}</p>
      {hash && <p className="lab-note"><a href={txUrl(hash)} target="_blank" rel="noreferrer">See the transaction</a></p>}
      {error && <p className="lab-error" role="alert">{error}</p>}
    </Section>
  )
}
