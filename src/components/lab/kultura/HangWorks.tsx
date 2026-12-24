'use client'
// The three places of an artist: a link becomes a work on the wall. The name they sign with, and whether what else
// is theirs is shown next to the works.
import { useState } from 'react'
import { ask, says } from '@/lib/kultura/client'
import { parseLink, PLATFORMS } from '@/lib/kultura/platforms'
import { MAX_WORKS, NAME_MAX, picture, type Me, type MyWork, type Shelf, type Work } from '@/lib/kultura/types'
import { Zt } from '../Zt'

export default function HangWorks({ me, onShelf }: { me: Me; onShelf(s: Shelf): void }) {
  const [name, setName] = useState(me.name), [x, setX] = useState(me.x), [url, setUrl] = useState('')
  const [tie, setTie] = useState(me.tie)
  const [work, setWork] = useState<Omit<Work, 'at'> | null>(null)
  const [mine, setMine] = useState(false)
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [done, setDone] = useState(''), [sure, setSure] = useState('')
  const link = url.trim() ? parseLink(url) : null
  const hint = link === 'platform' ? `Use a link from ${PLATFORMS.join(', ')}.` : link === 'work' ? 'This is not the page of one work. Open the work and copy its link.' : ''
  const full = me.works.length >= MAX_WORKS

  const run = async (what: string, f: () => Promise<void>) => { setBusy(what); setError(''); setDone(''); try { await f() } catch (e) { setError(says(e)) } finally { setBusy('') } }
  const read = () => run('Reading your work. It can take half a minute…', async () => { setWork(null); setMine(false); setWork((await ask<{ work: Omit<Work, 'at'> }>('POST', '/preview', { url })).work) })
  const hang = () => run('Hanging it…', async () => { onShelf(await ask<Shelf>('POST', '/work', { id: work!.id, name, x, tie, mine })); setWork(null); setUrl(''); setDone('It hangs in KULTURA. Everyone sees it within a minute.') })
  const save = () => run('Saving…', async () => { onShelf(await ask<Shelf>('PUT', '/work', { name, x, tie })); setDone('Saved.') })
  const down = (w: MyWork) => run('Taking it down…', async () => { onShelf(await ask<Shelf>('DELETE', '/work', { id: w.id })); setSure(''); setDone('Taken down.') })
  // an approved artist signs their skins with the same name, also without works
  const signs = me.artist && (tie || me.tie)
  const changed = (me.works.length > 0 || signs) && (name !== me.name || x.replace(/^@/, '') !== me.x || tie !== me.tie)

  if (!me.holder) return (
    <div className="ku-hang__step">
      <p><Zt>This wallet holds no K1N0. Everyone can look around KULTURA; hanging works is for the people who hold one.</Zt></p>
      <p className="lab-note"><Zt>Is your K1N0 in another wallet? Log out and come in with that one. The works of a wallet leave KULTURA together with its last K1N0.</Zt></p>
    </div>
  )
  return (
    <div className="ku-hang__body">
      <ul className="ku-places" aria-label={`Your places: ${me.works.length} of ${MAX_WORKS} taken`}>
        {Array.from({ length: MAX_WORKS }, (_, i) => me.works[i]).map((w, i) => (
          <li key={w?.id ?? i} data-free={!w || undefined}>
            {w ? (
              <>
                <span className="ku-places__pic" style={{ background: w.colour }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {!w.off && <img src={picture(w.id, 's')} alt="" width={w.w} height={w.h} />}
                </span>
                <span className="ku-places__name">{w.title}</span>
                {w.off && <span className="lab-note">Taken down by THE K.LAB</span>}
                {sure === w.id
                  ? <span className="ku-places__sure"><button type="button" className="lab-btn lab-btn--sm" disabled={!!busy} onClick={() => void down(w)}>Take down</button><button type="button" className="ku-quiet" onClick={() => setSure('')}>Keep</button></span>
                  : <button type="button" className="ku-quiet" onClick={() => setSure(w.id)}>Take down<span className="lab-sr"> {w.title}</span></button>}
              </>
            ) : <span className="lab-label">Place {i + 1}</span>}
          </li>
        ))}
      </ul>
      <form className="ku-form" onSubmit={e => { e.preventDefault(); if (work) void hang(); else if (!full) void read(); else if (changed) void save() }}>
        <div className="ku-form__two">
          <label><span className="lab-label">Artist name</span><input className="lab-input" value={name} onChange={e => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="nickname" required minLength={2} /></label>
          <label><span className="lab-label">X, if you like</span><input className="lab-input" value={x} onChange={e => setX(e.target.value)} maxLength={16} placeholder="@name" autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
        </div>
        <label className="lab-check ku-tie"><input type="checkbox" checked={tie} onChange={e => setTie(e.target.checked)} /><span><Zt>{me.artist ? 'Show my K1N0 and my skins next to my works, with my name' : 'Show my K1N0 next to my works'}</Zt><small>Off until you say so: it lets people see which wallet is yours.</small></span></label>
        {changed && !work && <button type="button" className="lab-btn lab-btn--sm" disabled={!!busy || name.trim().length < 2} onClick={() => void save()}>Save</button>}
        {full ? <p className="lab-note">Your three places are taken. Take one down to hang another.</p> : (
          <>
            <label><span className="lab-label">Link to the work</span>
              <input className="lab-input" type="url" inputMode="url" value={url} onChange={e => { setUrl(e.target.value); setWork(null) }} placeholder="https://opensea.io/item/ethereum/…" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="ku-hint" />
            </label>
            <p id="ku-hint" className="lab-note" data-warn={!!hint || undefined}>{hint || `From ${PLATFORMS.join(', ')}.`}</p>
            {!work && <button type="submit" className="lab-btn lab-btn--primary" disabled={!!busy || !link || typeof link === 'string' || name.trim().length < 2}>Show the preview</button>}
          </>
        )}
        {work && (
          <div className="ku-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={picture(work.id, 'l')} alt={`Preview of ${work.title}`} width={work.w} height={work.h} style={{ background: work.colour }} />
            <div>
              <strong>{work.title}</strong><span className="lab-note">{work.platform}</span>
              <label className="lab-check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /><span>I made this work, and KULTURA may show this picture of it with a link.</span></label>
              <button type="submit" className="lab-btn lab-btn--primary" disabled={!!busy || !mine || name.trim().length < 2}>Hang it</button>
            </div>
          </div>
        )}
      </form>
      <p className="lab-status" role="status">{busy || done}</p>
      {error && <p className="lab-error" role="alert">{error}</p>}
      <p className="lab-note"><Zt>Your rights stay yours: K1N0 is CC0, the works in KULTURA are not. If you sell your last K1N0, your works and your name leave with it.</Zt></p>
    </div>
  )
}
