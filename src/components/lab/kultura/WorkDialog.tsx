'use client'
// One work, close up: the picture, who made it, and the way to where it lives.
import { useEffect, useState } from 'react'
import { ask, says } from '@/lib/kultura/client'
import { picture, REASONS, type Reason, type WallWork } from '@/lib/kultura/types'
import Modal from './Modal'

export default function WorkDialog({ work, more, onGo, onStep, onClose }: { work: WallWork; more: WallWork[]; onGo(id: string): void; onStep(by: 1 | -1): void; onClose(): void }) {
  const [full, setFull] = useState('')
  const [note, setNote] = useState<{ open: boolean; text: string }>({ open: false, text: '' })
  const [copied, setCopied] = useState(false)
  useEffect(() => { setNote({ open: false, text: '' }); setCopied(false) }, [work.id])

  const send = async (why: Reason) => {
    try { await ask('POST', '/report', { id: work.id, why }); setNote({ open: false, text: 'Thank you. It will be looked at.' }) } catch (e) { setNote({ open: true, text: says(e) }) }
  }
  // its own link: shared, it shows this work (app/klab/kultura/page.tsx)
  const link = `https://k1n0.art/kultura?w=${work.id}`
  const post = `${work.title}, by ${work.artist.x ? '@' + work.artist.x : work.artist.name}, in KULTURA.`
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true) } catch { /* the address bar has it too */ } }

  return (
    <Modal label={`${work.title}, by ${work.artist.name}`} className="ku-work" onClose={onClose} onKey={k => { if (k === 'ArrowRight') onStep(1); if (k === 'ArrowLeft') onStep(-1) }}>
      <div className="ku-work__art" style={{ '--c': work.colour } as React.CSSProperties}>
        {/* the small picture stands in until the large one is here */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {full !== work.id && <img src={picture(work.id, 's')} alt="" width={work.w} height={work.h} data-small="" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={work.id} src={picture(work.id, 'l')} alt={`${work.title}, by ${work.artist.name}`} width={work.w} height={work.h} onLoad={() => setFull(work.id)} data-in={full === work.id || undefined} />
      </div>
      <div className="ku-work__side">
        <h2 className="ku-work__title">{work.title}</h2>
        <p className="ku-work__by">by <strong>{work.artist.name}</strong>
          {work.artist.x && <> · <a href={`https://x.com/${work.artist.x}`} target="_blank" rel="noopener noreferrer nofollow ugc">@{work.artist.x}<span className="lab-sr"> on X (opens in a new tab)</span></a></>}
        </p>
        <a className="lab-btn lab-btn--primary ku-work__go" href={work.url} target="_blank" rel="noopener noreferrer nofollow ugc">See it on {work.platform} <span aria-hidden="true">↗</span><span className="lab-sr"> (opens in a new tab)</span></a>
        <p className="lab-note">Opens {new URL(work.url).hostname.replace(/^www\./, '')}. The work and its rights belong to the artist.</p>
        {more.length > 0 && (
          <div className="ku-work__more">
            <span className="lab-label">More by {work.artist.name}</span>
            <div>
              {more.map(m => (
                <button key={m.id} type="button" onClick={() => onGo(m.id)} aria-label={m.title}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={picture(m.id, 's')} alt="" width={m.w} height={m.h} loading="lazy" />
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="ku-work__foot">
          <a className="lab-btn lab-btn--sm share-x" target="_blank" rel="noopener noreferrer" href={`https://x.com/intent/post?text=${encodeURIComponent(post)}&url=${encodeURIComponent(link)}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>Share on X<span className="lab-sr"> (opens in a new tab)</span></a>
          <button type="button" className="ku-quiet" onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy link'}</button>
          <button type="button" className="ku-quiet" aria-expanded={note.open} onClick={() => setNote({ open: !note.open, text: '' })}>Report</button>
        </div>
        {note.open && <div className="ku-work__report" role="group" aria-label="What is wrong with this work?">{(Object.keys(REASONS) as Reason[]).map(k => <button key={k} type="button" className="lab-btn lab-btn--sm" onClick={() => void send(k)}>{REASONS[k]}</button>)}</div>}
        <p className="lab-status" role="status">{note.text}</p>
      </div>
      <div className="ku-step">
        <button type="button" aria-label="Previous work" onClick={() => onStep(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" /></svg></button>
        <button type="button" aria-label="Next work" onClick={() => onStep(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5L16 12l-6.5 6.5" /></svg></button>
      </div>
    </Modal>
  )
}
