'use client'
// KULTURA, open: one room for the K1N0, the skins their artists draw and the art of the people who hold one. Everyone
// looks; who holds a K1N0 finds their own place behind the yellow button.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { KPAINT } from '@/lib/lab/chain'
import { MAX_SUPPLY } from '@/lib/lab/onchain'
import type { Hung, Shape, Space } from '@/lib/kultura/room'
import { drawKin, drawSkin, ground, sample as sampleOf } from '@/lib/kultura/pictures'
import { ROOM_FOR, sample } from '@/lib/kultura/soon'
import type { Kin } from '@/lib/kultura/kin'
import { picture, type Desk, type Shelf, type WallWork } from '@/lib/kultura/types'
import { Zt } from '../Zt'
import Find, { NOTHING, wants, type Wanted } from './Find'
import Pic from './Pic'
import RoomCanvas, { type RoomHandle } from './RoomCanvas'
import { isSection, mixed, nameOf, stirred, type Piece, type Section } from './sections'
import { useGallery, type Maker } from './useGallery'
import { useMine } from './useMine'

const PieceDialog = dynamic(() => import('./PieceDialog'), { ssr: false })
const YoursDialog = dynamic(() => import('./YoursDialog'), { ssr: false })
const MOTION_KEY = 'klab:motion'
type View = Shape | 'list'
const VIEWS: { id: View; name: string; icon: React.ReactNode }[] = [
  { id: 'globe', name: 'Globe', icon: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 2.6 3 14.4 0 17M12 3.5c-3 2.6-3 14.4 0 17" /></> },
  { id: 'wall', name: 'Wall', icon: <><rect x="3.5" y="4.5" width="7.5" height="6" rx="1.5" /><rect x="14" y="5.5" width="6.5" height="9" rx="1.5" /><rect x="4.5" y="13.5" width="6.5" height="6" rx="1.5" /></> },
  { id: 'k1n0', name: 'K1N0', icon: <g className="ku-solid"><rect x="7" y="2.5" width="4.5" height="3" rx=".8" /><rect x="12.5" y="2.5" width="4.5" height="3" rx=".8" /><rect x="4.3" y="6.2" width="4.5" height="3" rx=".8" /><rect x="9.750" y="6.2" width="4.5" height="3" rx=".8" /><rect x="15.2" y="6.2" width="4.5" height="3" rx=".8" /><rect x="7" y="9.9" width="4.5" height="3" rx=".8" /><rect x="12.5" y="9.9" width="4.5" height="3" rx=".8" /><path d="M5.5 14.5l13 7M18.5 14.5l-13 7" /></g> },
  { id: 'list', name: 'List', icon: <path d="M4 6h16M4 12h16M4 18h16" /> },
]
const TABS: { id: Section; name: string }[] = [{ id: 'all', name: 'All' }, { id: 'k1n0', name: 'K1N0' }, { id: 'skins', name: 'Skins' }, { id: 'works', name: 'Works' }]
const LIST_STEP = 60
const count = (n: number, one: string, more = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : more}`
type Own = Shelf & { account: string }

export default function KulturaView() {
  const [section, setSection] = useState<Section>('all')
  const [view, setView] = useState<View>('globe')
  const [flat, setFlat] = useState(false)
  const [motion, setMotion] = useState(true)
  const [most, setMost] = useState<number>(ROOM_FOR.wide)
  const [round, setRound] = useState(0)
  const [finding, setFinding] = useState(false)
  const [wanted, setWanted] = useState<Wanted>(NOTHING)
  const [open, setOpen] = useState<string | null>(null) // a piece, or 'a:' and the key of who made it
  const [yours, setYours] = useState(false)
  const [tip, setTip] = useState<{ p: Piece; x: number; y: number } | null>(null)
  const [listed, setListed] = useState(LIST_STEP)
  const [shelf, setShelf] = useState<Own | null>(null)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set()) // taken down while this page is open: the wall may still have them
  const [said, setSaid] = useState<Kin | null>(null)
  const [again, setAgain] = useState(0) // the room is full of new ones: hung again
  const room = useRef<RoomHandle>(null)
  const list = view === 'list' || flat

  // ── the K1N0 that come to light while someone looks: one after the other, each on a dark block ──
  const queue = useRef<Kin[]>([])
  const onLight = useCallback((k: Kin) => { queue.current.push(k) }, [])
  const watching = (section === 'all' || section === 'k1n0') && !wants(wanted)
  const g = useGallery(watching, onLight), mine = useMine(g.byId)
  const hasSkins = !!g.skins?.length

  useEffect(() => {
    void import('@/lib/kultura/pen').then(m => m.thePen()).catch(() => undefined) // it gets ready while the lists arrive
    if (matchMedia('(max-width: 760px), (pointer: coarse)').matches) setMost(ROOM_FOR.phone)
    let saved: string | null = null
    try { saved = localStorage.getItem(MOTION_KEY) } catch { /* private mode */ }
    setMotion(saved ? saved === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches)
    const p = new URLSearchParams(location.search), at = p.get('in'), [w, k, s] = ['w', 'k', 's'].map(n => p.get(n))
    if (isSection(at)) setSection(at)
    if (w && /^[0-9a-f]{32}$/.test(w)) setOpen(w); else if (k && /^\d{1,4}$/.test(k)) setOpen('k' + Number(k)); else if (s && /^\d{1,6}$/.test(s)) setOpen('s' + Number(s))
  }, [])

  // ── what there is, with my own changes on it at once ──
  const works = useMemo(() => {
    const own = new Set(shelf?.works.map(w => w.id))
    const others = (g.works ?? []).filter(w => !own.has(w.id) && !off.has(w.id))
    const me = (shelf?.works ?? []).filter(w => !w.off && !off.has(w.id)).map((w): WallWork => ({ ...w, artist: { key: 'me', name: shelf!.name, x: shelf!.x } }))
    return [...me, ...others]
  }, [g.works, shelf, off])
  const workPieces = useMemo(() => works.map((work): Piece => ({ kind: 'work', key: work.id, work })), [works])
  const skinPieces = useMemo(() => (g.skins ?? []).map((skin): Piece => ({ kind: 'skin', key: 's' + skin.id, skin, by: g.makerOf(skin.artist)?.name ?? '' })), [g])
  const kinPieces = useMemo(() => (g.kin ?? []).map((kin): Piece => ({ kind: 'k1n0', key: 'k' + kin.id, kin })), [g.kin])
  const mineIds = useMemo(() => new Set(mine.kin.map(k => k.id)), [mine.kin])
  const words = wanted.text.trim().toLowerCase()
  const pool = useMemo(() => {
    if (section === 'works') return words ? workPieces.filter(p => p.kind === 'work' && `${p.work.title} ${p.work.artist.name} ${p.work.artist.x} ${p.work.platform}`.toLowerCase().includes(words)) : workPieces
    if (section === 'skins') return wanted.kind ? skinPieces.filter(p => p.kind === 'skin' && (wanted.kind === 'open') === !p.skin.editions) : skinPieces
    if (section === 'k1n0') return wants(wanted) ? kinPieces.filter(p => p.kind === 'k1n0' && (wanted.colour === null || p.kin.c.includes(wanted.colour)) && (!wanted.worn || p.kin.skin > 0) && (!wanted.mine || mineIds.has(p.kin.id))) : kinPieces
    return null
  }, [section, words, wanted, workPieces, skinPieces, kinPieces, mineIds])
  const shown = useMemo(() => pool ?? mixed(most * 4, kinPieces, skinPieces, workPieces), [pool, most, kinPieces, skinPieces, workPieces])

  // ── the room: hung again when the section, the search or the works change, never for a K1N0 that comes to light ──
  const ready = section === 'works' ? g.works : section === 'skins' ? g.skins : section === 'k1n0' ? g.kin : g.works && g.skins && g.kin
  const lit = useRef<{ id: string; pieces: Piece[] }>({ id: '', pieces: [] })
  const onYours = section === 'skins' ? mine.one : null
  // a new K1N0 changes the lists but not this: what does is named here
  const about = [section, JSON.stringify(wanted), round, again, most, !!ready, workPieces.map(p => p.key).join(), skinPieces.length, onYours?.id ?? '', section === 'k1n0' && wanted.mine ? mine.kin.length : ''].join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inRoom = useMemo(() => (!ready ? [] : pool ? sample(pool, most, round) : mixed(most, ...[kinPieces, skinPieces, workPieces].map(k => (round ? stirred(k) : k)))), [about])
  const hung = useMemo<Hung[]>(() => inRoom.map(p => hang(p, onYours)), [inRoom, onYours])
  const lights = section === 'all' || section === 'k1n0' ? 32 : 0
  const space: Space = { least: inRoom.length < 30 ? 30 : inRoom.length < 60 ? 70 : undefined, dark: lights && !wants(wanted) && inRoom.length < most ? 1.5 : 1.12, lights }
  if (lit.current.id !== about) lit.current = { id: about, pieces: [] }
  const onWall = (i: number): Piece | undefined => inRoom[i] ?? lit.current.pieces[i - inRoom.length]
  useEffect(() => { room.current?.home() }, [section])

  useEffect(() => {
    if (!watching) { queue.current = []; return }
    const t = setInterval(() => {
      const k = queue.current[0]
      if (!k || document.hidden) return
      const p: Piece = { kind: 'k1n0', key: 'k' + k.id, kin: k }
      if (inRoom.some(x => x.key === p.key) || lit.current.pieces.some(x => x.key === p.key)) { queue.current.shift(); return } // hung meanwhile
      if (room.current?.light(hang(p, null))) { queue.current.shift(); lit.current.pieces.push(p); setSaid(k) }
      else if (queue.current.length > 12 || lit.current.pieces.length >= 30) { queue.current = []; setAgain(n => n + 1) }
    }, 1500)
    return () => clearInterval(t)
  }, [watching, inRoom])
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(null), 4000); return () => clearTimeout(t) }, [said])

  // ── opening things ──
  const show = useCallback((key: string | null) => {
    setOpen(key); setTip(null)
    const q = !key || key.startsWith('a:') ? (section === 'all' ? '' : '?in=' + section) : key[0] === 'k' ? '?k=' + key.slice(1) : key[0] === 's' ? '?s=' + key.slice(1) : '?w=' + key
    history.replaceState(history.state, '', location.pathname + q)
  }, [section])
  const go = (s: Section, f: Wanted = NOTHING) => { setSection(s); setWanted(f); setRound(0); setListed(LIST_STEP); setTip(null); setSaid(null); if (s === 'all') setFinding(false); history.replaceState(history.state, '', location.pathname + (s === 'all' ? '' : '?in=' + s)) }
  const byNumber = (id: number) => {
    if (id > MAX_SUPPLY) return `There is no K1N0 #${id}: numbers go from 0 to ${MAX_SUPPLY.toLocaleString('en')}.`
    if (!g.byId.has(id)) return `K1N0 #${id} is still asleep.`
    show('k' + id)
    return ''
  }
  const pieceOf = (key: string): Piece | undefined => (key[0] === 'k' ? kinPieces : key[0] === 's' ? skinPieces : workPieces).find(p => p.key === key)
  const maker: Maker | undefined = open?.startsWith('a:') ? (open === 'a:me' && shelf ? { key: 'me', name: shelf.name, x: shelf.x, wallet: '', works: works.filter(w => w.artist.key === 'me'), skins: [], kin: [] } : g.makers.get(open.slice(2))) : undefined
  const piece = open && !maker ? pieceOf(open) : undefined
  // the link of something that is not here any more: the room, as it is
  const gone = !!open && !piece && !maker && !!g.works && !!g.kin && !!g.skins
  useEffect(() => { if (gone) show(null) }, [gone, show])

  const pause = () => setMotion(m => { try { localStorage.setItem(MOTION_KEY, m ? 'off' : 'on') } catch { /* private mode */ } return !m })
  const judged = useCallback((d: Desk) => setOff(o => { const n = new Set(o); for (const w of d.works) if (w.off) n.add(w.id); else n.delete(w.id); return n }), [])
  const last = useRef<Own | null>(null)
  const shelved = useCallback((s: Own) => {
    const was = last.current, down = was?.account === s.account ? was.works.filter(w => !s.works.some(x => x.id === w.id)).map(w => w.id) : []
    last.current = s
    setShelf(s)
    if (down.length) setOff(o => new Set([...o, ...down]))
  }, [])

  const awake = g.kin?.length ?? 0, artists = new Set(works.map(w => w.artist.key)).size
  const total = {
    all: [awake && `${awake.toLocaleString('en')} K1N0`, hasSkins && count(g.skins!.length, 'skin'), works.length && count(works.length, 'work')].filter(Boolean).join(' · '),
    k1n0: g.errors.kin || `${awake.toLocaleString('en')} awake · ${(MAX_SUPPLY + 1 - awake).toLocaleString('en')} asleep`,
    skins: g.errors.skins || (hasSkins ? `${count(g.skins!.length, 'skin')} · ${count(new Set(g.skins!.map(s => s.artist)).size, 'artist')}` : 'The first skin is on its way'),
    works: g.errors.works || (works.length ? `${count(works.length, 'work')} · ${count(artists, 'artist')}` : 'The first place is free'),
  }[section]
  const lede = {
    all: KPAINT.live ? 'K1N0, what they wear, and the art of the people who hold one.' : 'K1N0, and the art of the people who hold one.',
    k1n0: 'Every K1N0 someone has brought to light.', skins: onYours ? `What artists draw for K1N0 to wear, here on yours, #${onYours.id}.` : 'What artists draw for K1N0 to wear.', works: 'The art of the people who hold a K1N0.',
  }[section]
  const tabs = TABS.filter(t => t.id !== 'skins' || hasSkins || section === 'skins')

  return (
    <section className="ku" data-list={list || undefined} aria-labelledby="ku-title">
      {!flat && (
        <div className="ku-room" hidden={list}>
          <RoomCanvas ref={room} works={hung} space={space} shape={view === 'list' ? 'globe' : view} motion={motion && !list && !piece && !maker && !yours}
            label={`${inRoom.length} pieces in a room you can turn. Use the arrow keys to turn it, plus and minus to come closer, or open the list to read them.`}
            onPoint={(i, x, y) => { const p = i === null ? undefined : onWall(i); setTip(p ? { p, x, y } : null) }} onOpen={i => { const p = onWall(i); if (p) show(p.key) }} onFail={() => setFlat(true)} />
          {tip && <p className="ku-tip" aria-hidden="true" style={{ translate: `${tip.x}px ${tip.y}px` }}><strong><Zt>{nameOf(tip.p)}</Zt></strong>{sub(tip.p)}</p>}
        </div>
      )}
      <header className="ku-head">
        <h1 id="ku-title" className="ku-title">KULTURA</h1>
        <div className="ku-tabs" role="group" aria-label="Sections">
          {tabs.map(t => <button key={t.id} type="button" aria-pressed={section === t.id} onClick={() => go(t.id)}><Zt>{t.name}</Zt></button>)}
        </div>
        <p className="ku-lede"><Zt>{lede}</Zt></p>
        <p className="lab-label" role="status"><Zt>{!ready ? 'Opening the room…' : (pool && wants(wanted) ? `${pool.length.toLocaleString('en')} found · ` : '') + total}</Zt></p>
      </header>

      {list && (
        <div className="ku-list">
          {(section === 'works' || section === 'all') && <p className="lab-note"><Zt>Every work opens where its artist keeps it. K1N0 is CC0; the works here are not: they belong to their artists.</Zt></p>}
          <ul>
            {shown.slice(0, listed).map(p => (
              <li key={p.key}>
                <button type="button" onClick={() => show(p.key)}>
                  <span className="ku-list__pic" style={{ background: p.kind === 'work' ? p.work.colour : ground(p.kind === 'skin' ? onYours?.c ?? sampleOf(p.skin) : p.kin.c) }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.kind === 'work' ? <img src={picture(p.work.id, 's')} alt="" width={p.work.w} height={p.work.h} loading="lazy" />
                      : p.kind === 'skin' ? <Pic id={`${p.key} ${onYours?.id}`} draw={drawSkin(p.skin, onYours?.c)} size={320} /> : <Pic id={`${p.key} ${p.kin.skin} ${p.kin.hand}`} draw={drawKin(p.kin)} size={320} />}
                  </span>
                  <strong><Zt>{nameOf(p)}</Zt></strong><span><Zt>{sub(p)}</Zt></span>
                </button>
              </li>
            ))}
          </ul>
          {shown.length > listed && <button type="button" className="lab-btn" onClick={() => setListed(n => n + LIST_STEP)}>Show more</button>}
          {ready && !shown.length && <p>{wants(wanted) ? 'Nothing here like that.' : 'Nothing here yet.'}</p>}
        </div>
      )}
      <div role="status">{said && <p className="ku-say"><button type="button" onClick={() => show('k' + said.id)}><span><Zt>{`K1N0 #${said.id} has just come to light`}</Zt></span></button></p>}</div>

      <div className="ku-dock">
        {finding && <Find section={section} wanted={wanted} hasMine={mine.kin.length > 0} skins={hasSkins} onNumber={byNumber}
          onWant={f => { setWanted(f); setListed(LIST_STEP); setRound(0); if (section === 'all') setSection('k1n0') }} />}
        <div className="ku-views" role="group" aria-label="How they stand">
          {VIEWS.filter(v => !flat || v.id === 'list').map(v => (
            <button key={v.id} type="button" aria-pressed={flat || view === v.id} title={v.name} onClick={() => { setTip(null); setView(v.id); if (v.id === 'list') scrollTo(0, 0) }}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{v.icon}</svg><span className="lab-sr">{v.name}</span>
            </button>
          ))}
          <i aria-hidden="true" />
          <button type="button" title="Find" aria-expanded={finding} data-on={wants(wanted) || undefined} onClick={() => setFinding(f => !f)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></svg><span className="lab-sr">Find</span></button>
          {!list && <button type="button" title="Shuffle" onClick={() => { if ((pool ?? kinPieces).length > inRoom.length) setRound(n => n + 1); else room.current?.shuffle() }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3.5c4.5 0 4.5 10 9 10H20m-3-3l3 3-3 3M4 17h3.5c1.6 0 2.6-1.2 3.4-2.7M13.1 9.7C13.9 8.2 14.9 7 16.5 7H20m-3-3l3 3-3 3" /></svg><span className="lab-sr">Shuffle</span></button>}
          {!list && <button type="button" title={motion ? 'Pause' : 'Play'} onClick={pause}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={motion ? 'M9 6v12M15 6v12' : 'M8 5.5v13l10.5-6.5z'} /></svg><span className="lab-sr">{motion ? 'Pause motion' : 'Play motion'}</span></button>}
        </div>
        <button type="button" className="lab-btn lab-btn--primary ku-add" onClick={() => { setTip(null); setYours(true) }}>{section === 'works' ? 'Hang your work' : 'Yours'}</button>
      </div>
      {!list && (
        <div className="ku-zoom" role="group" aria-label="Distance">
          <button type="button" aria-label="Further" onClick={() => room.current?.zoom(-0.15)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
          <button type="button" aria-label="Back to the start" onClick={() => room.current?.home()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg></button>
          <button type="button" aria-label="Closer" onClick={() => room.current?.zoom(0.15)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button>
        </div>
      )}
      {(piece || maker) && <PieceDialog piece={piece} maker={maker} gallery={g} mine={mine} works={works} all={shown} onGo={show} onYours={() => { show(null); setYours(true) }} onSkins={() => { show(null); go('skins') }} onClose={() => show(null)} />}
      {yours && <YoursDialog gallery={g} mine={mine} onGo={key => { setYours(false); show(key) }} onSkins={() => { setYours(false); go('skins') }} onClose={() => setYours(false)} onShelf={shelved} onJudged={judged} />}
    </section>
  )
}

const hang = (p: Piece, on: Kin | null): Hung => (p.kind === 'work' ? { id: p.key, w: p.work.w, h: p.work.h, colour: p.work.colour, src: picture(p.work.id, 's') }
  : p.kind === 'skin' ? { id: p.key, w: 1, h: 1, colour: ground(on?.c ?? sampleOf(p.skin)), draw: drawSkin(p.skin, on?.c) }
    : { id: p.key, w: 1, h: 1, colour: ground(p.kin.c), draw: drawKin(p.kin) })
const sub = (p: Piece) => (p.kind === 'work' ? p.work.artist.name : p.kind === 'skin' ? `Skin by ${p.by}` : p.kin.title || (p.kin.skin ? 'wears a skin' : p.kin.hand ? 'painted by hand' : 'in its clay'))
