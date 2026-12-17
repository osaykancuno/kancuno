'use client'
// K PAINT skins in K Canvas (once KLabPaint is deployed): any holder previews the skins of THE K.LAB's
// approved artists on their K1N0 and wears one (gas only); an approved artist publishes the artwork on
// the canvas as a skin, at the finest detail that fits KLabPaint's limits, in three transactions
// (start, the skin, finish with its image), picking up where it stopped if anything interrupts it.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ensureChain, explain, isArtist, KPAINT, listSkins, sendAddToSkin, sendApplySkin, sendFinishSkin, sendStartSkin,
  short, skinData, skinInfo, skinStarted, txUrl, waitTx, type Eip1193, type SkinInfo,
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
const DETAILS = [300, 250, 200, 160, 130, 100, 80, 60, 45, PAINT_DENSITY]
const NAME = /^[A-Za-z0-9 _.'!#-]{1,48}$/

interface Plan { density: number; runs: Uint8Array; image: Uint8Array; key: string }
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
  const [skins, setSkins] = useState<SkinInfo[] | 'error' | null>(null)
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
    listSkins().then(l => { if (live()) setSkins(l.filter(s => s.finished)) }, () => { if (live()) setSkins('error') })
  }, [])
  useEffect(reload, [reload])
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
  const wear = (s: SkinInfo, id: number) => run('Checking…', async () => {
    const { w, from } = await signer()
    setBusy('Confirm in your wallet…')
    await mined(await sendApplySkin(w, from, id, s.id), `K1N0 #${id} puts on “${s.name}”…`)
    if (!live()) return
    onWorn(id)
    onStatus(`K1N0 #${id} wears “${s.name}” by ${short(s.artist)}. Marketplaces show it at their next refresh.`)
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
    const base = bake(snap, palette)
    if (!base.painted) throw plain('Nothing painted yet: paint the skin first.')
    const image = paintImage(base.runs)
    if (image.length > MAX_IMAGE_BYTES || base.runs.length + image.length > MAX_TOTAL_BYTES) throw plain(TOO_DETAILED)
    const fits = (runs: Uint8Array) => runs.length <= MAX_SKIN_BYTES && runs.length + image.length <= MAX_TOTAL_BYTES
    // the size grows with the detail: halve the range until the finest fit is found (35 px always fits here)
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
      await goOn(skin, p0, w, from)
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
  const goOn = async (skin: number, p0: Plan, w: Eip1193, from: string) => {
    for (let at = (await skinData(skin)).length; at < p0.runs.length; at += PART) {
      setBusy('Confirm 2 of 3 in your wallet: the skin…')
      await mined(await sendAddToSkin(w, from, skin, p0.runs.subarray(at, at + PART)), 'Saving the skin on-chain…')
    }
    // a finished skin never changes: finish it only if it holds exactly these runs
    if (!same(await skinData(skin), p0.runs)) throw plain(`It does not hold the skin measured here yet (the network may lag), so it was not finished.`)
    setBusy('Confirm 3 of 3 in your wallet: finish it with its image…')
    await mined(await sendFinishSkin(w, from, skin, p0.image), 'Finishing the skin…')
  }

  const gas = plan ? 3 * 60_000 + (plan.runs.length + plan.image.length) * 217 : 0
  return (
    <Section title="Skins">
      <p className="lab-note"><Zt>Skins by THE K.LAB&apos;s artists, in each K1N0&apos;s own colours. Wearing one costs the gas only, and the K1N0 can go back to its clay at any time.</Zt></p>
      {skins === null ? <p className="lab-note">Looking for skins…</p> : skins === 'error' ? (
        <p className="lab-note">The skins could not be read. <button type="button" className="lab-btn lab-btn--sm" onClick={reload}>Try again</button></p>
      ) : skins.length === 0 ? <p className="lab-note">No skins yet.</p> : (
        <ul className="kc-skins">
          {skins.map(s => (
            <li key={s.id} className="kc-skin">
              <div className="kc-skin__name"><Zt>{`“${s.name}”`}</Zt><span className="kc-skin__by">{`by ${short(s.artist)} · ${s.density} px`}</span></div>
              <div className="lab-row kc-layerbar">
                <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} aria-label={`Preview “${s.name}” on your K1N0`} onClick={() => preview(s)}>Preview</button>
                {heldId !== null && <button type="button" className="lab-btn lab-btn--sm" aria-disabled={!!busy || undefined} aria-label={`Wear “${s.name}” on K1N0 #${heldId}`} onClick={() => wear(s, heldId)}><Zt>{`Wear it on #${heldId}`}</Zt></button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {heldId === null && Array.isArray(skins) && skins.length > 0 && <p className="lab-note"><Zt>To wear one, pick one of your K1N0 in the K1N0 panel.</Zt></p>}

      {artist && (
        <div className="kc-publish">
          <h3 className="lab-label">Publish a skin</h3>
          <p className="lab-note"><Zt>You are one of THE K.LAB&apos;s artists: the artwork on the canvas can become a skin. It keeps the finest detail that fits on-chain (up to 300 px per block face), never changes once finished, and anyone can wear it.</Zt></p>
          <label className="lab-label" htmlFor="kc-skin-name">Name</label>
          <p className="lab-note" id="kc-skin-name-rules">Letters, digits, spaces and - _ . &apos; ! # (48 at most).</p>
          <input id="kc-skin-name" className="lab-input" type="text" maxLength={48} aria-describedby="kc-skin-name-rules" value={name} onChange={e => setName(e.target.value)} placeholder="Night Garden" autoComplete="off" spellCheck={false} />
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
