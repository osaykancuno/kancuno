'use client'
// The reveal moment, full screen, from the moment the holder signs: K1N0's parts fly in from the dark
// and join (one X, seven blocks, four colours of its own), its three blocks charge while the block is
// mined, then switch it on and the light floods the room (src/lib/lab/reveal3d.ts). It ends on the
// Lab's motto. Each line stays long enough to read. Closable at any time (the transaction goes on in
// the wallet either way).
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { dataHex, K1N0, type Colours, type Look } from '@/lib/lab/onchain'
import { sfxRevealFlood, sfxRevealIgnite, sfxRevealLand, unlockSfx } from '@/lib/sfx'
import K1N0Piece from './K1N0Piece'
import ShareX from './ShareX'
import { tokenMarketUrl, txUrl } from '@/lib/lab/chain'
import '@/app/klab/reveal-stage.css'
import { ASSEMBLE } from '@/lib/lab/layout3d'
import type { RevealScene } from '@/lib/lab/reveal3d'
import { Zt } from './Zt'

export interface RevealStageProps {
  colours: Colours
  /** its first look: the real on-chain piece takes over with it at the end */
  look: Look
  /** the number being revealed (the one chosen; the minted one once known) */
  id: number
  title: string
  hash: string
  /** true once the reveal is confirmed on-chain */
  confirmed: boolean
  onClose: () => void
}

const SOUND_KEY = 'klab:reveal-sound'
// a short pulse on phones that allow it (only after a real tap on the page, as browsers require)
const buzz = (p: number | number[]) => {
  try {
    const n = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }
    if (n.userActivation?.hasBeenActive) n.vibrate?.(p)
  } catch { /* no vibration here */ }
}

export default function RevealStage({ colours, look, id, title, hash, confirmed, onClose }: RevealStageProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<RevealScene | null>(null)
  const [alive, setAlive] = useState(false)
  const aliveRef = useRef(false)
  aliveRef.current = alive
  const [failed, setFailed] = useState(false) // no WebGL: the words still tell it
  const [ready, setReady] = useState(false) // the 3D scene is loaded
  const [elapsed, setElapsed] = useState(0) // seconds since the stage opened, for the words
  const [motto, setMotto] = useState(false)
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [sound, setSound] = useState(() => { try { return localStorage.getItem(SOUND_KEY) !== 'off' } catch { return true } })
  const soundOn = useRef(sound)
  soundOn.current = sound
  const [piece, setPiece] = useState(false) // the real on-chain 3D piece, once K1N0 is alive

  useEffect(() => {
    const d = ref.current
    d?.showModal()
    document.documentElement.setAttribute('data-reveal', '') // no page scrollbar behind the stage
    let gone = false
    import('@/lib/lab/reveal3d').then(({ RevealScene }) => {
      if (gone || !canvas.current) return
      try {
        const sc = new RevealScene(canvas.current, colours.map(c => K1N0[c]) as [string, string, string, string])
        // sound and touch follow the scene: a part lands, a block switches on, the light floods
        sc.events = {
          land: i => { if (soundOn.current) sfxRevealLand(i) },
          ignite: i => { if (soundOn.current) sfxRevealIgnite(i); buzz(28) },
          flood: () => { if (soundOn.current) sfxRevealFlood(); buzz([18, 50, 40]) },
        }
        scene.current = sc
        setReady(true)
      } catch { setFailed(true) }
    }, () => setFailed(true))
    const start = performance.now()
    const tick = window.setInterval(() => { if (!aliveRef.current) setElapsed((performance.now() - start) / 1000) }, 200) // stops re-rendering once alive
    const onResize = () => scene.current?.resize()
    window.addEventListener('resize', onResize)
    return () => { gone = true; clearInterval(tick); window.removeEventListener('resize', onResize); scene.current?.dispose(); scene.current = null; d?.close(); document.documentElement.removeAttribute('data-reveal') }
    // the colours of one reveal never change while it is on screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // confirmed: switch it on, once the scene is there (a replay, or a very fast block, may confirm first)
  useEffect(() => {
    if (!confirmed) return
    if (failed) { setAlive(true); return }
    if (ready) scene.current?.ignite(() => setAlive(true))
  }, [confirmed, failed, ready])
  // then the real on-chain piece takes over (its look moving), and the motto comes last
  useEffect(() => {
    if (!alive) return
    const a = setTimeout(() => setPiece(true), reduced ? 0 : 700)
    const b = setTimeout(() => setMotto(true), reduced ? 0 : 2200)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [alive, reduced])
  const toggleSound = () => {
    const next = !sound
    if (next) unlockSfx()
    setSound(next)
    try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off') } catch { /* private mode */ }
  }

  // the words of the joining, in step with the parts (layout3d ASSEMBLE)
  const joined = reduced || elapsed >= ASSEMBLE.end
  const joining = elapsed < 2.0 ? 'One X.' : elapsed < 3.8 ? 'Seven blocks.' : 'Four colours of your own.'
  const slow = !confirmed && elapsed > ASSEMBLE.end + 45 // a busy network: say it is fine

  const shareText = `K1N0 #${id} is alive. Revealed in THE K.LAB by @OsayKancuno: four colours that are mine, fully on-chain, and a look I can keep changing.`

  return (
    <dialog ref={ref} className="rvs" aria-label={alive ? `K1N0 #${id} is alive` : `Revealing K1N0 #${id}`} onCancel={onClose} data-alive={alive || undefined} data-piece={piece || undefined}
      style={{ '--rvs-bg': K1N0[colours[0]] } as React.CSSProperties}>
      <canvas ref={canvas} className="rvs__canvas" aria-hidden="true" />
      {piece && <div className="rvs__piece"><K1N0Piece data={dataHex(colours, look, 1, title)} label={`K1N0 #${id} in 3D: drag to turn it`} className="k1-piece" /></div>}
      <div className="rvs__tools">
        <button type="button" className="rvs__btn" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Sound on: turn it off' : 'Sound off: turn it on'} title={sound ? 'Sound on' : 'Sound off'}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" />{sound ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" /> : <path d="M17 9l5 6M22 9l-5 6" fill="none" />}</svg>
        </button>
        <button type="button" className="rvs__btn" onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className="rvs__words" aria-live="polite">
        {!joined ? (
          <p key={joining} className="rvs__say">{joining}</p>
        ) : !confirmed ? (
          <>
            <p className="rvs__big"><Zt>{`K1N0 #${id}`}</Zt></p>
            <p className="rvs__line">{slow ? 'The network is busy. It keeps charging: you can close this, nothing is lost.' : 'Its three blocks are charging. Waiting for the block…'}</p>
            {hash && <a className="lab-label rvs__tx" href={txUrl(hash)} target="_blank" rel="noopener noreferrer">Follow it on Etherscan ↗</a>}
          </>
        ) : !alive ? (
          <><p className="rvs__say">Lights on.</p><p className="rvs__line">The light was in you.</p></>
        ) : (
          <>
            <p className="rvs__big"><Zt>{`K1N0 #${id}`}</Zt></p>
            <p className="rvs__line rvs__line--alive">{title ? <>“{title}” is alive.</> : 'is alive.'}</p>
            <div className="lab-row rvs__cta">
              <Link className="lab-btn lab-btn--primary" href={`/token?id=${id}`} onClick={onClose}>Give it a look</Link>
              <ShareX id={id} text={shareText} warm />
              <a className="lab-btn lab-btn--ghost" href={tokenMarketUrl(id)} target="_blank" rel="noopener noreferrer">OpenSea</a>
            </div>
            {motto && <p className="rvs__motto">STAY CREATIVE.</p>}
          </>
        )}
      </div>
    </dialog>
  )
}
