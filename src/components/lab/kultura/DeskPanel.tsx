'use client'
// The desk of who looks after the room (the owner of the K1N0 contract): what people reported, and taking it off.
import { useEffect, useState } from 'react'
import { short } from '@/lib/lab/chain'
import { ask, says } from '@/lib/kultura/client'
import { picture, REASONS, type Desk, type Reason } from '@/lib/kultura/types'
import { Zt } from '../Zt'

export default function DeskPanel({ onJudged }: { onJudged(d: Desk): void }) {
  const [desk, setDesk] = useState<Desk | null>(null), works = desk?.works
  const [error, setError] = useState('')
  useEffect(() => { ask<Desk>('GET', '/desk').then(setDesk, e => setError(says(e))) }, [])
  const act = async (id: string, act: 'stolen' | 'unsafe' | 'on' | 'clear') => {
    setError('')
    try { const r = await ask<Desk>('POST', '/desk', { id, act }); setDesk(r); onJudged(r) } catch (e) { setError(says(e)) }
  }
  return (
    <div className="ku-hang__body">
      {!!desk?.pieces.length && (
        <>
          <p className="lab-note"><Zt>K1N0 and skins live on Ethereum, and nobody can take them down. Shown plain, a K1N0 is in its clay and without its title here in KULTURA, and a skin is not here at all.</Zt></p>
          <ul className="ku-desk">
            {desk.pieces.map(p => {
              const said = Object.entries(p.reports) as [Reason, number][]
              return (
                <li key={p.piece} data-off={p.plain || undefined}>
                  <span className="ku-desk__mark"><Zt>{p.piece[0] === 'k' ? 'K1N0' : 'Skin'}</Zt></span>
                  <span className="ku-desk__what"><strong>{p.piece[0] === 'k' ? `#${p.piece.slice(1)}` : p.name}</strong><span className="lab-note">{p.plain ? 'Shown plain' : p.piece[0] === 'k' ? p.name || 'No title' : `Skin ${p.piece.slice(1)}`}</span>
                    {said.map(([k, n]) => <span key={k} className="ku-desk__said">{n} × {REASONS[k]}</span>)}</span>
                  <span className="ku-desk__do">
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => void act(p.piece, p.plain ? 'on' : 'unsafe')}>{p.plain ? 'Show it again' : 'Show it plain'}</button>
                    {said.length > 0 && <button type="button" className="ku-quiet" onClick={() => void act(p.piece, 'clear')}>It is fine</button>}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <p className="lab-note">Reported works come first. Not theirs: the work leaves, and only its real artist can hang it again. Not suitable: it leaves for good. You can put both back.</p>
      {error && <p className="lab-error" role="alert">{error}</p>}
      {!works ? !error && <p className="lab-status" role="status">One moment…</p> : !works.length ? <p>No works yet.</p> : (
        <ul className="ku-desk">
          {works.map(w => {
            const said = Object.entries(w.reports) as [Reason, number][]
            return (
              <li key={w.id} data-off={w.off}>
                <span className="ku-places__pic" style={{ background: w.colour }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {!w.off && <img src={picture(w.id, 's')} alt="" width={w.w} height={w.h} loading="lazy" />}
                </span>
                <span className="ku-desk__what"><a href={w.url} target="_blank" rel="noopener noreferrer nofollow ugc">{w.title}</a><span className="lab-note">{w.artist.name} · {short(w.wallet)}</span>
                  {said.map(([k, n]) => <span key={k} className="ku-desk__said">{n} × {REASONS[k]}</span>)}</span>
                <span className="ku-desk__do">
                  {w.off ? <button type="button" className="lab-btn lab-btn--sm" onClick={() => void act(w.id, 'on')}>Put back</button> : <>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => void act(w.id, 'stolen')}>Not theirs</button>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => void act(w.id, 'unsafe')}>Not suitable</button></>}
                  {said.length > 0 && <button type="button" className="ku-quiet" onClick={() => void act(w.id, 'clear')}>It is fine</button>}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
