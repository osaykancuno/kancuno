'use client'
// Finding something in the room: a K1N0 by its number, its colours or what it wears; a skin; a work or its artist.
import { useState } from 'react'
import { K1N0, INK, MAX_SUPPLY, NAMES } from '@/lib/lab/onchain'
import { Zt } from '../Zt'
import type { Section } from './sections'

export interface Wanted { colour: number | null; worn: boolean; mine: boolean; kind: '' | 'open' | 'edition'; text: string }
export const NOTHING: Wanted = { colour: null, worn: false, mine: false, kind: '', text: '' }
export const wants = (f: Wanted) => f.colour !== null || f.worn || f.mine || !!f.kind || !!f.text.trim()

export default function Find({ section, wanted, hasMine, skins, onWant, onNumber }: {
  section: Section; wanted: Wanted; hasMine: boolean; /** there are skins to look for */ skins: boolean
  onWant(f: Wanted): void
  /** opens that K1N0, or says why not */
  onNumber(id: number): string
}) {
  const [n, setN] = useState(''), [said, setSaid] = useState('')
  const chip = (on: boolean, label: string, f: Partial<Wanted>) => <button type="button" className="lab-btn lab-btn--sm" aria-pressed={on} onClick={() => onWant({ ...wanted, ...f })}><span><Zt>{label}</Zt></span></button>
  return (
    <div className="ku-find" role="group" aria-label="Find">
      {section === 'works' ? (
        <input className="lab-input" type="search" autoFocus placeholder="A work or an artist" aria-label="Find a work or an artist" value={wanted.text} onChange={e => onWant({ ...wanted, text: e.target.value })} />
      ) : section === 'skins' ? (
        <>{chip(!wanted.kind, 'All', { kind: '' })}{chip(wanted.kind === 'open', 'Open: the gas only', { kind: 'open' })}{chip(wanted.kind === 'edition', 'Editions', { kind: 'edition' })}</>
      ) : (
        <>
          <form className="ku-go" onSubmit={e => { e.preventDefault(); if (n) setSaid(onNumber(Number(n))) }}>
            <label className="lab-label" htmlFor="ku-n">Number</label>
            <input id="ku-n" className="lab-input" inputMode="numeric" autoComplete="off" placeholder={String(MAX_SUPPLY)} value={n} onChange={e => { setN(e.target.value.replace(/\D/g, '').slice(0, 4)); setSaid('') }} />
            <button type="submit" className="lab-btn lab-btn--sm">Go</button>
          </form>
          <div className="ku-colours" role="group" aria-label="With this colour">
            {K1N0.map((c, i) => i !== INK && <button key={c} type="button" title={NAMES[i]} aria-label={NAMES[i]} aria-pressed={wanted.colour === i} onClick={() => onWant({ ...wanted, colour: wanted.colour === i ? null : i })}><i style={{ background: c }} /></button>)}
          </div>
          {skins && chip(wanted.worn, 'Wearing a skin', { worn: !wanted.worn })}
          {hasMine && chip(wanted.mine, 'Yours', { mine: !wanted.mine })}
          {said && <p className="lab-note" role="status"><Zt>{said}</Zt></p>}
        </>
      )}
    </div>
  )
}
