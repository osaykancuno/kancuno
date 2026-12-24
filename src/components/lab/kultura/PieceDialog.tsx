'use client'
// One thing of KULTURA, close up: a work, a K1N0, a skin, or who made them. Each leads to the others: a K1N0 to the
// skin it wears, the skin to its artist, the artist to their works.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { editionOf, eth, explain, KPAINT, ONCHAIN, txUrl } from '@/lib/lab/chain'
import { defaultDesign } from '@/lib/lab/design'
import { K1N0, INK, dataHex, decodeLook, designFromColours, NAMES, SLOTS, type Colours } from '@/lib/lab/onchain'
import { paintB64 } from '@/lib/lab/paint/onchain'
import { headLine, numberLine, RARITY_LIVE } from '@/lib/lab/rarity'
import { useSession } from '@/lib/lab/session'
import { useLab } from '@/lib/lab/store'
import { wearSkin } from '@/lib/lab/wear'
import { paintKey, soldOut, type Kin, type Skin } from '@/lib/kultura/kin'
import { drawKin, drawSkin, ground, paint, sample, WHOLE } from '@/lib/kultura/pictures'
import { picture, type WallWork } from '@/lib/kultura/types'
import K1N0Piece from '../K1N0Piece'
import { Zt } from '../Zt'
import Modal from './Modal'
import Pic from './Pic'
import Report from './Report'
import { nameOf, type Piece } from './sections'
import type { Gallery, Maker } from './useGallery'
import type { Mine } from './useMine'

interface Props {
  piece?: Piece; maker?: Maker
  gallery: Gallery; mine: Mine; works: WallWork[]
  /** what is on the wall, for the next and the previous */
  all: Piece[]
  onGo(key: string): void; onYours(): void; onSkins(): void; onClose(): void
}
export default function PieceDialog(p: Props) {
  const { piece, maker, all, onGo, onClose } = p
  const key = piece?.key ?? 'a:' + maker!.key
  // the way here, for the arrow back: only what was opened from one another
  const [trail, setTrail] = useState<string[]>([])
  const go = (to: string) => { setTrail(t => [...t, key]); onGo(to) }
  const back = () => { const to = trail[trail.length - 1]; setTrail(t => t.slice(0, -1)); onGo(to) }
  const at = all.findIndex(x => x.key === key)
  const step = (by: 1 | -1) => { if (at < 0 || all.length < 2) return; setTrail([]); onGo(all[(at + by + all.length) % all.length].key) }
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => { top.current?.closest('dialog')?.scrollTo(0, 0) }, [key])
  const name = piece ? nameOf(piece) : maker!.name
  return (
    <Modal label={name} className="ku-work" onClose={onClose} onKey={k => { if (k === 'ArrowRight') step(1); if (k === 'ArrowLeft') step(-1) }}>
      <div ref={top} hidden />
      {trail.length > 0 && <button type="button" className="ku-x ku-back" aria-label="Back" onClick={back}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6l-6 6 6 6" /></svg></button>}
      {maker ? <MakerSide key={key} {...p} maker={maker} go={go} />
        : piece?.kind === 'work' ? <WorkSide key={key} {...p} work={piece.work} go={go} />
          : piece?.kind === 'k1n0' ? <KinSide key={key} {...p} kin={piece.kin} go={go} />
            : piece?.kind === 'skin' ? <SkinSide key={key} {...p} skin={piece.skin} go={go} /> : null}
      {at >= 0 && all.length > 1 && (
        <div className="ku-step">
          <button type="button" aria-label="Previous" onClick={() => step(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" /></svg></button>
          <button type="button" aria-label="Next" onClick={() => step(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5" /></svg></button>
        </div>
      )}
    </Modal>
  )
}

type Side<T> = Props & T & { go(key: string): void }

// ── small things they share ──
function Row({ title, children, more = 0 }: { title: ReactNode; children: ReactNode; more?: number }) {
  return <div className="ku-row"><p className="lab-label">{title}</p><div>{children}{more > 0 && <span className="lab-note">+{more.toLocaleString('en')}</span>}</div></div>
}
/** Five fit in a row, or four and how many more there are */
const few = (list: unknown[]) => (list.length > 5 ? 4 : 5)
const Works = ({ title, list, go }: { title: string; list: WallWork[]; go(key: string): void }) => (list.length ? (
  <Row title={title} more={list.length - few(list)}>{list.slice(0, few(list)).map(w => (
    <button key={w.id} type="button" onClick={() => go(w.id)} aria-label={w.title} style={{ background: w.colour }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture(w.id, 's')} alt="" width={w.w} height={w.h} loading="lazy" />
    </button>
  ))}</Row>) : null)
const Skins = ({ title, list, go }: { title: string; list: Skin[]; go(key: string): void }) => (list.length ? (
  <Row title={title} more={list.length - few(list)}>{list.slice(0, few(list)).map(s => <button key={s.id} type="button" onClick={() => go('s' + s.id)} aria-label={s.name} style={{ background: ground(sample(s)) }}><Pic id={'s' + s.id} draw={drawSkin(s)} size={128} /></button>)}</Row>) : null)
const Kins = ({ title, list, go }: { title: ReactNode; list: Kin[]; go(key: string): void }) => (list.length ? (
  <Row title={title} more={list.length - few(list)}>{list.slice(0, few(list)).map(k => <button key={k.id} type="button" onClick={() => go('k' + k.id)} aria-label={`K1N0 #${k.id}`} style={{ background: ground(k.c) }}><Pic id={`k${k.id} ${k.skin} ${k.hand}`} draw={drawKin(k)} size={128} /></button>)}</Row>) : null)
const By = ({ maker, go }: { maker?: Maker; go(key: string): void }) => (maker ? <button type="button" className="ku-link" onClick={() => go('a:' + maker.key)}>{maker.name}</button> : null)
const OnX = ({ x }: { x: string }) => (x ? <a href={`https://x.com/${x}`} target="_blank" rel="noopener noreferrer nofollow ugc">@{x}<span className="lab-sr"> on X (opens in a new tab)</span></a> : null)

function Share({ text, link, report }: { text: string; link: string; report?: ReactNode }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { /* the address bar has it too */ } }
  return (
    <div className="ku-work__foot">
      <a className="lab-btn lab-btn--sm share-x" target="_blank" rel="noopener noreferrer" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>Share on X<span className="lab-sr"> (opens in a new tab)</span></a>
      <button type="button" className="ku-quiet" onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy link'}</button>
      {report}
    </div>
  )
}

/** The NFT's own 3D piece, with its paint */
function Turn({ c, look, title = '', paintAt, label }: { c: Colours; look: string; title?: string; paintAt: string; label: string }) {
  const [worn, setWorn] = useState<{ at: string; b64: string } | null>(null)
  useEffect(() => {
    if (!paintAt) return
    let on = true
    paint(paintAt).then(p => { if (on) setWorn({ at: paintAt, b64: paintB64((p[0] << 8) | p[1], p.subarray(2)) }) }, () => { if (on) setWorn({ at: paintAt, b64: '' }) })
    return () => { on = false }
  }, [paintAt])
  const data = useMemo(() => dataHex(c, decodeLook('0x' + look), 1, title), [c, look, title])
  return (
    <div className="ku-work__art ku-work__art--3d" style={{ background: ground(c) }}>
      {(!paintAt || worn?.at === paintAt) && <K1N0Piece data={data} paint={worn?.at === paintAt ? worn.b64 : ''} label={label} />}
    </div>
  )
}

// ── a work: the picture, who made it, and the way to where it lives ──
/** What of someone still hangs: my own changes on the wall count at once */
const still = (m: Maker, works: WallWork[]) => m.works.filter(w => works.some(x => x.id === w.id))
function WorkSide({ work, works, gallery, go }: Side<{ work: WallWork }>) {
  const [full, setFull] = useState(false)
  const maker = gallery.makers.get(work.artist.key), more = works.filter(w => w.artist.key === work.artist.key && w.id !== work.id)
  return (
    <>
      <div className="ku-work__art" style={{ '--c': work.colour } as React.CSSProperties}>
        {/* the small picture stands in until the large one is here */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!full && <img src={picture(work.id, 's')} alt="" width={work.w} height={work.h} data-small="" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture(work.id, 'l')} alt={`${work.title}, by ${work.artist.name}`} width={work.w} height={work.h} onLoad={() => setFull(true)} data-in={full || undefined} />
      </div>
      <div className="ku-work__side">
        <p className="lab-label">Work</p>
        <h2 className="ku-work__title">{work.title}</h2>
        <p className="ku-work__by">by <button type="button" className="ku-link" onClick={() => go('a:' + work.artist.key)}>{work.artist.name}</button>{work.artist.x && <> · <OnX x={work.artist.x} /></>}</p>
        <a className="lab-btn lab-btn--primary ku-work__go" href={work.url} target="_blank" rel="noopener noreferrer nofollow ugc">See it on {work.platform} <span aria-hidden="true">↗</span><span className="lab-sr"> (opens in a new tab)</span></a>
        <p className="lab-note">Opens {new URL(work.url).hostname.replace(/^www\./, '')}. The work and its rights belong to the artist.</p>
        <Works title={`More by ${work.artist.name}`} list={more} go={go} />
        {maker && <><Skins title="Their skins" list={maker.skins} go={go} /><Kins title={<Zt>Their K1N0</Zt>} list={maker.kin} go={go} /></>}
        <Share text={`${work.title}, by ${work.artist.x ? '@' + work.artist.x : work.artist.name}, in KULTURA.`} link={`https://k1n0.art/kultura?w=${work.id}`} report={<Report id={work.id} what="work" />} />
      </div>
    </>
  )
}

// ── a K1N0 ──
function KinSide({ kin, gallery, mine, works, go, onSkins }: Side<{ kin: Kin }>) {
  const router = useRouter(), { set } = useLab()
  const skin = gallery.skins?.find(s => s.id === kin.skin), holder = gallery.holderOf(kin.id), own = mine.kin.some(k => k.id === kin.id)
  const remix = () => { set(designFromColours(kin.c, defaultDesign(), decodeLook('0x' + kin.look), `Remix of K1N0 ${kin.id}`)); router.push('/editor') }
  return (
    <>
      <Turn c={kin.c} look={kin.look} title={kin.title} paintAt={paintKey(kin)} label={`K1N0 #${kin.id} in 3D: drag to turn it`} />
      <div className="ku-work__side">
        <p className="lab-label"><Zt>{own ? 'K1N0 · yours' : 'K1N0'}</Zt></p>
        <h2 className="ku-work__title"><Zt>{`K1N0 #${kin.id}`}</Zt></h2>
        {kin.title && <p className="ku-work__by"><Zt>{kin.title}</Zt></p>}
        <ul className="ku-cols" aria-label="Its four colours, fixed forever">{kin.c.map((c, i) => <li key={i} title={`${SLOTS[i]}: ${NAMES[c]}`} style={{ background: K1N0[c] }}><span className="lab-sr">{SLOTS[i]}: {NAMES[c]}</span></li>)}</ul>
        {RARITY_LIVE && [numberLine(kin.id), headLine(kin.c)].map(t => t && <p key={t} className="lab-note"><Zt>{t}</Zt></p>)}
        {skin && (
          <div className="ku-wears">
            <button type="button" onClick={() => go('s' + skin.id)} aria-label={skin.name} style={{ background: ground(sample(skin)) }}><Pic id={'s' + skin.id} draw={drawSkin(skin)} size={160} /></button>
            <p><span className="lab-label">Wears</span><button type="button" className="ku-link" onClick={() => go('s' + skin.id)}><Zt>{skin.name}</Zt></button><span>a skin by <By maker={gallery.makerOf(skin.artist)} go={go} /></span></p>
          </div>
        )}
        {kin.hand > 0 && <p className="lab-note">Painted by hand by its holder, in its own colours.</p>}
        {holder && <Works title={`Held by an artist: ${holder.name}`} list={still(holder, works)} go={go} />}
        {own ? (
          <>
            {KPAINT.live && !!gallery.skins?.length && <button type="button" className="lab-btn lab-btn--primary ku-work__go" onClick={() => { mine.choose(kin.id); onSkins() }}>Give it a skin</button>}
            <div className="lab-row"><Link className="lab-btn" href={`/token?id=${kin.id}`}>Change its look</Link>{KPAINT.live && <Link className="lab-btn" href="/canvas">Paint it</Link>}</div>
          </>
        ) : (
          <>
            <button type="button" className="lab-btn lab-btn--primary ku-work__go" onClick={remix}>Remix it</button>
            <p className="lab-note"><Zt>K1N0 is CC0: its colours open in the K Editor, and you go on from there.</Zt></p>
          </>
        )}
        {!own && <Link className="lab-btn lab-btn--sm" href={`/token?id=${kin.id}`}>Its page</Link>}
        <Share text={`K1N0 #${kin.id} on THE K.LAB: fully on-chain, and its look keeps changing.`} link={`https://k1n0.art/token?id=${kin.id}`} report={kin.title || kin.hand ? <Report id={'k' + kin.id} what="K1N0" /> : undefined} />
      </div>
    </>
  )
}

// ── a skin: tried on any K1N0 by everyone, worn by who holds one ──
function SkinSide({ skin, gallery, mine, works, go, onYours }: Side<{ skin: Skin }>) {
  const { account, wallet, access } = useSession()
  const { one } = mine
  const [on, setOn] = useState<{ c: Colours; id: number | null }>(() => (one ? { c: one.c, id: one.id } : { c: sample(skin), id: null }))
  const [held, setHeld] = useState<{ id: number; edition: number } | null>(null)
  const [mineNow, setMineNow] = useState(0) // editions bought here, before the server knows
  const [busy, setBusy] = useState(''), [hash, setHash] = useState(''), [error, setError] = useState(''), [done, setDone] = useState('')
  const maker = gallery.makerOf(skin.artist), worn = useMemo(() => (gallery.kin ?? []).filter(k => k.skin === skin.id), [gallery.kin, skin.id])
  const wears = one?.skin === skin.id
  useEffect(() => { if (one) setOn({ c: one.c, id: one.id }) }, [one])
  // an edition this K1N0 already has is worn again for the gas only: say no price it would not pay. -1: it could not be
  // read; it is asked again before anything is sent
  useEffect(() => {
    if (!one || !skin.editions) return
    let live = true
    editionOf(one.id, skin.id).then(edition => { if (live) setHeld({ id: one.id, edition }) }, () => { if (live) setHeld({ id: one.id, edition: -1 }) })
    return () => { live = false }
  }, [one, skin])
  const known = !!one && (!skin.editions || held?.id === one.id)
  const another = () => {
    const others = (gallery.kin ?? []).filter(k => k.id !== on.id && k.c[0] !== INK), k = others[Math.floor(Math.random() * others.length)]
    if (k) setOn({ c: k.c, id: k.id })
  }
  const wear = async () => {
    if (!one || !account || !wallet || busy) return
    setError(''); setHash(''); setDone(''); setBusy('Checking…')
    try {
      const bought = await wearSkin({ provider: wallet.provider, from: account, id: one.id, skin, say: (t, h) => { setBusy(t); if (h) setHash(h) } })
      gallery.change(one.id, { skin: skin.id, hand: 0 })
      if (skin.editions) setHeld({ id: one.id, edition: 1 })
      if (bought) setMineNow(n => n + 1)
      setDone(`K1N0 #${one.id} wears “${skin.name}”${bought ? ', an edition it keeps for good' : ''}. Marketplaces show it at their next refresh.`)
    } catch (e) { setError(explain(e)) } finally { setBusy('') }
  }
  return (
    <>
      <Turn c={on.c} look={WHOLE} paintAt={'s' + skin.id} label={`K1N0 wearing ${skin.name}, in 3D: drag to turn it`} />
      <div className="ku-work__side">
        <p className="lab-label">Skin</p>
        <h2 className="ku-work__title"><Zt>{skin.name}</Zt></h2>
        <p className="ku-work__by">by <By maker={maker} go={go} />{maker?.x && <> · <OnX x={maker.x} /></>}</p>
        <p>{skin.editions ? `${eth(skin.price)} · ${Math.min(skin.editions, skin.sold + mineNow).toLocaleString('en')} of ${skin.editions.toLocaleString('en')} editions taken` : 'Open: the gas only'}</p>
        <div className="ku-on" role="group" aria-label="See it on">
          {one && <button type="button" className="lab-btn lab-btn--sm" aria-pressed={on.id === one.id} onClick={() => setOn({ c: one.c, id: one.id })}>On yours, #{one.id}</button>}
          <button type="button" className="lab-btn lab-btn--sm" onClick={another} disabled={(gallery.kin?.length ?? 0) < 2}><span><Zt>On another K1N0</Zt></span></button>
        </div>
        <p className="lab-note"><Zt>{on.id !== null && on.id !== one?.id ? `In the colours of #${on.id}. A skin takes the colours of the K1N0 that wears it.` : 'A skin takes the colours of the K1N0 that wears it.'}</Zt></p>
        {mine.inside && one ? (
          <div className="ku-wear">
            {mine.kin.length > 1 && <label><span className="lab-label"><Zt>Your K1N0</Zt></span><select className="lab-input" value={one.id} disabled={!!busy} onChange={e => { mine.choose(Number(e.target.value)); setDone(''); setError('') }}>{mine.kin.map(k => <option key={k.id} value={k.id}>#{k.id}{k.title ? ` · ${k.title}` : ''}</option>)}</select></label>}
            {wears ? <p><strong>#{one.id} wears it.</strong></p>
              : soldOut(skin) && held?.edition === 0 ? <p><strong>Every edition is taken.</strong></p>
                : <button type="button" className="lab-btn lab-btn--primary ku-work__go" disabled={!!busy || !known} onClick={() => void wear()}>{busy ? 'One moment…' : skin.editions && held?.edition === 0 ? `Get it for #${one.id} · ${eth(skin.price)}` : `Wear it on #${one.id}`}</button>}
            {!wears && !done && <p className="lab-note"><Zt>{skin.editions && held?.edition === 0 ? 'Paid once: that K1N0 keeps the edition for good, also with its next holder.' : 'It stays on that K1N0 until you change it, also with its next holder.'}</Zt></p>}
          </div>
        ) : !mine.inside && (
          <div className="ku-wear">
            {soldOut(skin) ? <p><strong>Every edition is taken.</strong></p> : <button type="button" className="lab-btn lab-btn--primary ku-work__go" onClick={onYours}>{access === 'out' ? 'Wear it' : 'What opens it'}</button>}
            <p className="lab-note"><Zt>Everyone can look. A K1N0 can wear it.</Zt></p>
          </div>
        )}
        <p className="lab-status" role="status"><Zt>{busy || done}</Zt></p>
        {hash && <p className="lab-note"><a href={txUrl(hash)} target="_blank" rel="noopener noreferrer">See the transaction ↗</a></p>}
        {error && <p className="lab-error" role="alert">{error}</p>}
        <Kins title={worn.length ? `Worn by ${worn.length.toLocaleString('en')}` : ''} list={worn} go={go} />
        {maker && <><Skins title="More skins by this artist" list={maker.skins.filter(s => s.id !== skin.id)} go={go} /><Works title="Their works" list={still(maker, works)} go={go} /></>}
        <Share text={`“${skin.name}”${maker?.x ? `, by @${maker.x}` : ''}: a skin for K1N0, in KULTURA.`} link={`https://k1n0.art/kultura?s=${skin.id}`} report={<Report id={'s' + skin.id} what="skin" />} />
      </div>
    </>
  )
}

// ── who made them ──
function MakerSide({ maker, works, go }: Side<{ maker: Maker }>) {
  const list = still(maker, works), s = maker.skins[0], w = list[0]
  return (
    <>
      {s ? <Turn c={sample(s)} look={WHOLE} paintAt={'s' + s.id} label={`K1N0 wearing ${s.name}, in 3D: drag to turn it`} /> : (
        <div className="ku-work__art">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {w && <img src={picture(w.id, 'l')} alt={w.title} width={w.w} height={w.h} data-in="" />}
        </div>
      )}
      <div className="ku-work__side">
        <p className="lab-label">Artist</p>
        <h2 className="ku-work__title">{maker.name}</h2>
        {maker.x && <p className="ku-work__by"><OnX x={maker.x} /></p>}
        <Skins title="Skins" list={maker.skins} go={go} />
        <Works title="Works" list={list} go={go} />
        <Kins title={<Zt>K1N0 they hold</Zt>} list={maker.kin} go={go} />
        {maker.skins.length > 0 && maker.wallet && ONCHAIN.open && <Link className="lab-btn lab-btn--sm" href={`/artist?a=${maker.wallet}`}>Their page</Link>}
      </div>
    </>
  )
}
