'use client'
// Everything of one person in one place: their K1N0, the works they hang, the skins they draw. Who holds no K1N0
// finds here what one opens. The K1N0 are read from the wallet alone; hanging works asks for one signature.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { eth, explain, KPAINT, ONCHAIN, short } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { ask, Refusal, says, toHex } from '@/lib/kultura/client'
import { drawKin, drawSkin, ground, sample } from '@/lib/kultura/pictures'
import { MAX_WORKS, type Desk, type Me, type Shelf } from '@/lib/kultura/types'
import { WalletList } from '../LabLogin'
import { Zt } from '../Zt'
import DeskPanel from './DeskPanel'
import HangWorks from './HangWorks'
import Modal from './Modal'
import Pic from './Pic'
import type { Gallery } from './useGallery'
import type { Mine } from './useMine'

interface Props { gallery: Gallery; mine: Mine; onGo(key: string): void; onSkins(): void; onClose(): void; onShelf(s: Shelf & { account: string }): void; onJudged(d: Desk): void }
export default function YoursDialog({ gallery, mine, onGo, onSkins, onClose, onShelf, onJudged }: Props) {
  const { account, wallet, logout, access, recheck } = useSession()
  const [me, setMe] = useState<Me | null | undefined>(undefined) // undefined: not known yet
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [desk, setDesk] = useState(false)

  const know = useCallback((m: Me | null) => { setMe(m); if (m) onShelf(m) }, [onShelf])
  useEffect(() => {
    let on = true
    ask<{ me: Me | null }>('GET', '/session').then(r => { if (on) know(r.me) }, e => { if (on) { setMe(null); setError(says(e)) } })
    return () => { on = false }
  }, [know])
  // another account chosen in the wallet: that one has to sign too
  const signed = me && account === me.account ? me : null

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
  const skins = account ? gallery.skins?.filter(s => s.artist === account) ?? [] : [], worn = (id: number) => (gallery.kin ?? []).filter(k => k.skin === id).length
  const inside = mine.inside || !!signed // who signed can always reach their own works, also after selling
  const title = desk ? 'The desk' : inside ? 'Yours' : 'Enter the creative lab of K1N0'

  return (
    <Modal label={title} className="ku-hang" onClose={onClose}>
      <header className="ku-hang__head">
        <h2><Zt>{title}</Zt></h2>
        {account && <p className="ku-hang__who"><span>{short(account)}</span>{signed?.keeper && <button type="button" className="ku-quiet" onClick={() => setDesk(d => !d)}>{desk ? 'Yours' : 'The desk'}</button>}<button type="button" className="ku-quiet" onClick={() => void leave()}>Log out</button></p>}
      </header>
      {desk && signed ? <DeskPanel onJudged={onJudged} /> : !inside ? (
        <div className="ku-hang__step">
          <p><Zt>Looking is open to everyone. A K1N0 opens the rest.</Zt></p>
          <ul className="ku-opens">
            {KPAINT.live && <li><strong>Wear</strong><span><Zt>the skins of the artists, on your own K1N0</Zt></span></li>}
            <li><strong>Hang</strong><span>up to three works of your own</span></li>
            <li><strong>Change</strong><span>{KPAINT.live ? 'its look and paint it, whenever you like' : 'its look, whenever you like'}</span></li>
          </ul>
          {access === 'out' ? <><p>Hold one? Log in with its wallet.</p><WalletList /></>
            : access === 'checking' ? <p className="lab-status" role="status">One moment…</p>
              : access === 'error' ? <p className="lab-error">Ethereum could not be read right now. <button type="button" className="ku-quiet" onClick={recheck}>Try again</button></p>
                : <p><strong><Zt>{access === 'pass' ? 'This wallet holds a K1N0 Pass: reveal your K1N0 with it.' : 'This wallet holds no K1N0.'}</Zt></strong></p>}
          {ONCHAIN.open && access !== 'checking' && <Link className={access === 'pass' ? 'lab-btn lab-btn--primary' : 'lab-btn'} href="/reveal"><span><Zt>{access === 'pass' ? 'Reveal your K1N0' : 'The K1N0 Pass'}</Zt></span> <span aria-hidden="true">→</span></Link>}
        </div>
      ) : (
        <div className="ku-yours">
          {mine.reading && <p className="lab-status" role="status"><Zt>Reading your K1N0…</Zt></p>}
          {mine.kin.length > 0 && (
            <section aria-labelledby="ku-mine">
              <h3 id="ku-mine" className="lab-label"><Zt>Your K1N0</Zt></h3>
              <ul className="ku-places">
                {mine.kin.slice(0, 12).map(k => {
                  const s = gallery.skins?.find(x => x.id === k.skin)
                  return (
                    <li key={k.id}>
                      <button type="button" className="ku-places__pic" style={{ background: ground(k.c) }} onClick={() => onGo('k' + k.id)} aria-label={`K1N0 #${k.id}`}><Pic id={`k${k.id} ${k.skin} ${k.hand}`} draw={drawKin(k)} size={320} /></button>
                      <strong>#{k.id}</strong><span className="ku-places__name">{s ? `wears ${s.name}` : k.hand ? 'painted by hand' : k.title || 'in its clay'}</span>
                    </li>
                  )
                })}
              </ul>
              <div className="lab-row">
                {KPAINT.live && !!gallery.skins?.length && <button type="button" className="lab-btn lab-btn--sm" onClick={onSkins}>Find a skin</button>}
                {ONCHAIN.open && <Link className="lab-btn lab-btn--sm" href="/mine">{mine.kin.length > 12 ? `All ${mine.kin.length}` : 'Looks and agents'}</Link>}
              </div>
            </section>
          )}
          <section aria-labelledby="ku-works">
            <h3 id="ku-works" className="lab-label">Your works{signed && ` · ${signed.works.length} of ${MAX_WORKS}`}</h3>
            {me === undefined ? <p className="lab-status" role="status">One moment…</p>
              : signed ? <HangWorks key={signed.account} me={signed} onShelf={s => { const m = { ...signed, ...s }; setMe(m); onShelf(m) }} />
                : (
                  <div className="ku-hang__step">
                    <p>Up to three works of your own art, shown here and opened where you keep them.</p>
                    <button type="button" className="lab-btn lab-btn--primary" disabled={!!busy} onClick={() => void enter()}>Sign in to hang your work</button>
                    <p className="lab-note">One signature, to show the wallet is yours. It sends nothing and costs nothing.</p>
                    <p className="lab-status" role="status">{busy}</p>
                  </div>
                )}
          </section>
          {(skins.length > 0 || signed?.artist) && (
            <section aria-labelledby="ku-skins">
              <h3 id="ku-skins" className="lab-label">Your skins</h3>
              {skins.length > 0 && (
                <ul className="ku-mine">
                  {skins.map(s => (
                    <li key={s.id}>
                      <button type="button" className="ku-places__pic" style={{ background: ground(sample(s)) }} onClick={() => onGo('s' + s.id)} aria-label={s.name}><Pic id={'s' + s.id} draw={drawSkin(s)} size={200} /></button>
                      <p><strong><Zt>{s.name}</Zt></strong>{s.editions ? `${eth(s.price)} · ${s.sold} of ${s.editions} taken` : 'Open: the gas only'}<br /><Zt>{worn(s.id) ? `worn by ${worn(s.id)} K1N0` : 'no one wears it yet'}</Zt></p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="lab-row"><Link className="lab-btn lab-btn--sm" href="/canvas">Draw a new skin</Link>{ONCHAIN.open && account && skins.length > 0 && <Link className="lab-btn lab-btn--sm" href={`/artist?a=${account}`}>What they earned</Link>}</div>
            </section>
          )}
        </div>
      )}
      {error && <p className="lab-error" role="alert">{error}</p>}
    </Modal>
  )
}
