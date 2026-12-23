'use client'
// For artists who hold a K1N0: log in, sign once, hang up to three works by their links. The contract's owner
// finds a second page here, the desk, to look after the room.
import { useCallback, useEffect, useState } from 'react'
import { explain, short } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { ask, Refusal, says, toHex } from '@/lib/kultura/client'
import { parseLink, PLATFORMS } from '@/lib/kultura/platforms'
import { MAX_WORKS, NAME_MAX, picture, REASONS, type DeskWork, type Me, type MyWork, type Reason, type Work } from '@/lib/kultura/types'
import { WalletList } from '../LabLogin'
import { Zt } from '../Zt'
import Modal from './Modal'

export type Shelf = Pick<Me, 'account' | 'name' | 'x' | 'works'>
export default function HangDialog({ onClose, onShelf, onJudged }: { onClose(): void; onShelf(s: Shelf): void; onJudged(works: DeskWork[]): void }) {
  const { account, wallet, logout } = useSession()
  const [me, setMe] = useState<Me | null | undefined>(undefined) // undefined: not known yet
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [desk, setDesk] = useState(false)

  const know = useCallback((m: Me | null) => { setMe(m); if (m) onShelf(m) }, [onShelf])
  useEffect(() => {
    let on = true
    ask<{ me: Me | null }>('GET', '/session').then(r => { if (on) know(r.me) }, e => { if (on) { setMe(null); setError(says(e)) } })
    return () => { on = false }
  }, [know])

  // another account chosen in the wallet: that one has to sign too
  const inside = me && (!account || account === me.account) ? me : null

  const enter = async () => {
    if (!wallet || !account) return
    setBusy('Sign the message in your wallet…'); setError('')
    try {
      const { nonce, message } = await ask<{ nonce: string; message: string }>('POST', '/session', { address: account })
      const signature = await wallet.provider.request({ method: 'personal_sign', params: [toHex(message), account] }) as string
      know((await ask<{ me: Me }>('PUT', '/session', { nonce, signature })).me)
    } catch (e) { setError(e instanceof Refusal ? e.message : explain(e)) } finally { setBusy('') }
  }
  const leave = async () => { setMe(null); setDesk(false); await logout() } // it closes the session here too (session.tsx)

  return (
    <Modal label="Hang your work in KULTURA" className="ku-hang" onClose={onClose}>
      <header className="ku-hang__head">
        <h2>{desk ? 'The desk' : 'Hang your work'}</h2>
        {inside && <p className="ku-hang__who"><span>{short(inside.account)}</span>{inside.keeper && <button type="button" className="ku-quiet" onClick={() => setDesk(d => !d)}>{desk ? 'My works' : 'The desk'}</button>}<button type="button" className="ku-quiet" onClick={() => void leave()}>Log out</button></p>}
      </header>
      {me === undefined ? <p className="lab-status" role="status">One moment…</p>
        : !inside ? (
          <div className="ku-hang__step">
            <p><Zt>KULTURA is for artists who hold a K1N0: up to three works each, shown here and opened where you keep them.</Zt></p>
            {!account ? <WalletList /> : (
              <>
                <button type="button" className="lab-btn lab-btn--primary" disabled={!!busy} onClick={() => void enter()}>Sign in as {short(account)}</button>
                <p className="lab-note">One signature, to show the wallet is yours. It sends nothing and costs nothing.</p>
              </>
            )}
            <p className="lab-status" role="status">{busy}</p>
          </div>
        ) : desk ? <Desk onJudged={onJudged} />
          : <Mine key={inside.account} me={inside} onShelf={s => { const m = { ...inside, ...s }; setMe(m); onShelf(m) }} />}
      {error && <p className="lab-error" role="alert">{error}</p>}
    </Modal>
  )
}

type Own = Pick<Me, 'name' | 'x' | 'works'>
function Mine({ me, onShelf }: { me: Me; onShelf(s: Own): void }) {
  const [name, setName] = useState(me.name), [x, setX] = useState(me.x), [url, setUrl] = useState('')
  const [work, setWork] = useState<Omit<Work, 'at'> | null>(null)
  const [mine, setMine] = useState(false)
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [done, setDone] = useState(''), [sure, setSure] = useState('')
  const link = url.trim() ? parseLink(url) : null
  const hint = link === 'platform' ? `Use a link from ${PLATFORMS.join(', ')}.` : link === 'work' ? 'This is not the page of one work. Open the work and copy its link.' : ''
  const full = me.works.length >= MAX_WORKS

  const run = async (what: string, f: () => Promise<void>) => { setBusy(what); setError(''); setDone(''); try { await f() } catch (e) { setError(says(e)) } finally { setBusy('') } }
  const read = () => run('Reading your work. It can take half a minute…', async () => { setWork(null); setMine(false); setWork((await ask<{ work: Omit<Work, 'at'> }>('POST', '/preview', { url })).work) })
  const hang = () => run('Hanging it…', async () => { onShelf(await ask<Own>('POST', '/work', { id: work!.id, name, x, mine })); setWork(null); setUrl(''); setDone('It hangs in KULTURA. Everyone sees it within a minute.') })
  const save = () => run('Saving…', async () => { onShelf(await ask<Own>('PUT', '/work', { name, x })); setDone('Saved.') })
  const down = (w: MyWork) => run('Taking it down…', async () => { onShelf(await ask<Own>('DELETE', '/work', { id: w.id })); setSure(''); setDone('Taken down.') })
  const changed = me.works.length > 0 && (name !== me.name || x.replace(/^@/, '') !== me.x)

  if (!me.holder) return (
    <div className="ku-hang__step">
      <p><Zt>This wallet holds no K1N0. Everyone can look around KULTURA; hanging works is for K1N0 holders.</Zt></p>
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
        {changed && !work && <button type="button" className="lab-btn lab-btn--sm" disabled={!!busy} onClick={() => void save()}>Save name</button>}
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

function Desk({ onJudged }: { onJudged(works: DeskWork[]): void }) {
  const [works, setWorks] = useState<DeskWork[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { ask<{ works: DeskWork[] }>('GET', '/desk').then(r => setWorks(r.works), e => setError(says(e))) }, [])
  const act = async (id: string, act: 'stolen' | 'unsafe' | 'on' | 'clear') => {
    setError('')
    try { const r = await ask<{ works: DeskWork[] }>('POST', '/desk', { id, act }); setWorks(r.works); onJudged(r.works) } catch (e) { setError(says(e)) }
  }
  return (
    <div className="ku-hang__body">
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
