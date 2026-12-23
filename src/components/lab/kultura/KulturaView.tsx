'use client'
// KULTURA, open: the room in 3D, the same works as a list, and the way in for artists.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { Hung, Shape } from '@/lib/kultura/room'
import { ask, says } from '@/lib/kultura/client'
import { ROOM_FOR, sample } from '@/lib/kultura/soon'
import { picture, type DeskWork, type WallWork } from '@/lib/kultura/types'
import type { Shelf } from './HangDialog'
import { Zt } from '../Zt'
import RoomCanvas, { type RoomHandle } from './RoomCanvas'
import WorkDialog from './WorkDialog'

const HangDialog = dynamic(() => import('./HangDialog'), { ssr: false })
const MOTION_KEY = 'klab:motion'
type View = Shape | 'list'
const VIEWS: { id: View; name: string; icon: React.ReactNode }[] = [
  { id: 'globe', name: 'Globe', icon: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c3 2.6 3 14.4 0 17M12 3.5c-3 2.6-3 14.4 0 17" /></> },
  { id: 'wall', name: 'Wall', icon: <><rect x="3.5" y="4.5" width="7.5" height="6" rx="1.5" /><rect x="14" y="5.5" width="6.5" height="9" rx="1.5" /><rect x="4.5" y="13.5" width="6.5" height="6" rx="1.5" /></> },
  { id: 'k1n0', name: 'K1N0', icon: <g className="ku-solid"><rect x="7" y="2.5" width="4.5" height="3" rx=".8" /><rect x="12.5" y="2.5" width="4.5" height="3" rx=".8" /><rect x="4.3" y="6.2" width="4.5" height="3" rx=".8" /><rect x="9.750" y="6.2" width="4.5" height="3" rx=".8" /><rect x="15.2" y="6.2" width="4.5" height="3" rx=".8" /><rect x="7" y="9.9" width="4.5" height="3" rx=".8" /><rect x="12.5" y="9.9" width="4.5" height="3" rx=".8" /><path d="M5.5 14.5l13 7M18.5 14.5l-13 7" /></g> },
  { id: 'list', name: 'List', icon: <path d="M4 6h16M4 12h16M4 18h16" /> },
]

export default function KulturaView() {
  const [remote, setRemote] = useState<WallWork[] | null>(null)
  const [error, setError] = useState('')
  const [shelf, setShelf] = useState<Shelf | null>(null)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set()) // taken down while this page is open: the wall may still have them
  const [round, setRound] = useState(0)
  const [most, setMost] = useState<number>(ROOM_FOR.wide)
  const [view, setView] = useState<View>('globe')
  const [flat, setFlat] = useState(false)
  const [motion, setMotion] = useState(true)
  const [open, setOpen] = useState<string | null>(null)
  const [hanging, setHanging] = useState(false)
  const [find, setFind] = useState('')
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null)
  const room = useRef<RoomHandle>(null)

  useEffect(() => {
    if (matchMedia('(max-width: 760px), (pointer: coarse)').matches) setMost(ROOM_FOR.phone)
    let saved: string | null = null
    try { saved = localStorage.getItem(MOTION_KEY) } catch { /* private mode */ }
    setMotion(saved ? saved === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches)
    ask<{ works: WallWork[] }>('GET', '/works').then(r => {
      setRemote(r.works)
      const id = new URLSearchParams(location.search).get('w')
      if (id && r.works.some(w => w.id === id)) setOpen(id)
    }, e => { setRemote([]); setError(says(e)) })
  }, [])

  // the wall, with my own changes on it at once
  const works = useMemo(() => {
    const own = new Set(shelf?.works.map(w => w.id))
    const others = (remote ?? []).filter(w => !own.has(w.id) && !off.has(w.id))
    const mine = (shelf?.works ?? []).filter(w => !w.off && !off.has(w.id)).map(w => ({ ...w, artist: { key: 'me', name: shelf!.name, x: shelf!.x } }))
    return [...mine, ...others]
  }, [remote, shelf, off])
  const artists = useMemo(() => new Set(works.map(w => w.artist.key)).size, [works])
  // the room is built again only when its works change, not when a name does
  const inRoom = useMemo(() => sample(works, most, round), [works, most, round])
  const ids = inRoom.map(w => w.id).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hung = useMemo<Hung[]>(() => inRoom.map(w => ({ id: w.id, w: w.w, h: w.h, colour: w.colour, src: picture(w.id, 's') })), [ids])
  const words = find.trim().toLowerCase()
  const listed = words ? works.filter(w => `${w.title} ${w.artist.name} ${w.artist.x} ${w.platform}`.toLowerCase().includes(words)) : works

  const show = useCallback((id: string | null) => {
    setOpen(id); setTip(null)
    history.replaceState(history.state, '', location.pathname + (id ? '?w=' + id : ''))
  }, [])
  const at = works.findIndex(w => w.id === open), work = works[at]
  const step = (by: 1 | -1) => show(works[(at + by + works.length) % works.length].id)
  const pause = () => setMotion(m => { try { localStorage.setItem(MOTION_KEY, m ? 'off' : 'on') } catch { /* private mode */ } return !m })
  const judged = useCallback((all: DeskWork[]) => setOff(o => { const n = new Set(o); for (const w of all) if (w.off) n.add(w.id); else n.delete(w.id); return n }), [])
  const last = useRef<Shelf | null>(null)
  const shelved = useCallback((s: Shelf) => {
    const was = last.current, down = was?.account === s.account ? was.works.filter(w => !s.works.some(x => x.id === w.id)).map(w => w.id) : []
    last.current = s
    setShelf(s)
    if (down.length) setOff(o => new Set([...o, ...down]))
  }, [])
  const list = view === 'list' || flat
  const pointed = tip ? inRoom[tip.i] : null

  return (
    <section className="ku" data-list={list || undefined} aria-labelledby="ku-title">
      {!flat && (
        <div className="ku-room" hidden={list}>
          <RoomCanvas ref={room} works={hung} shape={view === 'list' ? 'globe' : view} motion={motion && !list && !open && !hanging}
            label={`${works.length} works in a room you can turn. Use the arrow keys to turn it, plus and minus to come closer, or open the list to read them.`}
            onPoint={(i, x, y) => setTip(i === null ? null : { i, x, y })} onOpen={i => { if (inRoom[i]) show(inRoom[i].id) }} onFail={() => setFlat(true)} />
          {pointed && tip && <p className="ku-tip" aria-hidden="true" style={{ translate: `${tip.x}px ${tip.y}px` }}><strong>{pointed.title}</strong>{pointed.artist.name}</p>}
        </div>
      )}
      <header className="ku-head">
        <h1 id="ku-title" className="ku-title">KULTURA</h1>
        <p className="ku-lede"><Zt>The art of the people who hold a K1N0.</Zt></p>
        <p className="lab-label" role="status">{remote === null ? 'Opening the room…' : works.length ? `${works.length} ${works.length === 1 ? 'work' : 'works'} · ${artists} ${artists === 1 ? 'artist' : 'artists'}` : error || 'The first place is free'}</p>
      </header>

      {list && (
        <div className="ku-list">
          <p className="lab-note"><Zt>Every work opens where its artist keeps it. K1N0 is CC0; the works here are not: they belong to their artists.</Zt></p>
          {works.length > 6 && <label className="ku-find"><span className="lab-sr">Find a work or an artist</span><input className="lab-input" type="search" placeholder="Find a work or an artist" value={find} onChange={e => setFind(e.target.value)} /></label>}
          <ul>
            {listed.map(w => (
              <li key={w.id}>
                <button type="button" onClick={() => show(w.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <span className="ku-list__pic" style={{ background: w.colour }}><img src={picture(w.id, 's')} alt="" width={w.w} height={w.h} loading="lazy" /></span>
                  <strong>{w.title}</strong><span>{w.artist.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {words && !listed.length && <p>Nothing here with that name.</p>}
        </div>
      )}

      <div className="ku-dock">
        <div className="ku-views" role="group" aria-label="How the works stand">
          {VIEWS.filter(v => !flat || v.id === 'list').map(v => (
            <button key={v.id} type="button" aria-pressed={flat || view === v.id} title={v.name} onClick={() => { setTip(null); setView(v.id); if (v.id === 'list') scrollTo(0, 0) }}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{v.icon}</svg><span className="lab-sr">{v.name}</span>
            </button>
          ))}
          {!list && <i aria-hidden="true" />}
          {!list && <button type="button" title="Shuffle" onClick={() => { if (works.length > most) setRound(n => n + 1); else room.current?.shuffle() }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3.5c4.5 0 4.5 10 9 10H20m-3-3l3 3-3 3M4 17h3.5c1.6 0 2.6-1.2 3.4-2.7M13.1 9.7C13.9 8.2 14.9 7 16.5 7H20m-3-3l3 3-3 3" /></svg><span className="lab-sr">Shuffle</span></button>}
          {!list && <button type="button" title={motion ? 'Pause' : 'Play'} onClick={pause}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={motion ? 'M9 6v12M15 6v12' : 'M8 5.5v13l10.5-6.5z'} /></svg><span className="lab-sr">{motion ? 'Pause motion' : 'Play motion'}</span></button>}
        </div>
        <button type="button" className="lab-btn lab-btn--primary ku-add" onClick={() => { setTip(null); setHanging(true) }}>Hang your work</button>
      </div>
      {!list && (
        <div className="ku-zoom" role="group" aria-label="Distance">
          <button type="button" aria-label="Further" onClick={() => room.current?.zoom(-0.15)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
          <button type="button" aria-label="Back to the start" onClick={() => room.current?.home()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg></button>
          <button type="button" aria-label="Closer" onClick={() => room.current?.zoom(0.15)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button>
        </div>
      )}
      {work && <WorkDialog work={work} more={works.filter(w => w.artist.key === work.artist.key && w.id !== work.id)} onGo={show} onStep={step} onClose={() => show(null)} />}
      {hanging && <HangDialog onClose={() => setHanging(false)} onShelf={shelved} onJudged={judged} />}
    </section>
  )
}
