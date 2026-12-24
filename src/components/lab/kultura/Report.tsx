'use client'
// "Something wrong with this?" No account needed; only the keeper of the room reads it.
import { useState } from 'react'
import { ask, says } from '@/lib/kultura/client'
import { REASONS, type Reason } from '@/lib/kultura/types'
import { Zt } from '../Zt'

export default function Report({ id, what }: { /** a work's id, 'k12' or 's3' */ id: string; what: 'work' | 'K1N0' | 'skin' }) {
  const [open, setOpen] = useState(false), [text, setText] = useState('')
  const send = async (why: Reason) => { try { await ask('POST', '/report', { id, why }); setOpen(false); setText('Thank you. It will be looked at.') } catch (e) { setText(says(e)) } }
  return (
    <>
      <button type="button" className="ku-quiet" aria-expanded={open} onClick={() => { setOpen(o => !o); setText('') }}>Report</button>
      {open && <div className="ku-work__report" role="group" aria-label={`What is wrong with this ${what}?`}>{(Object.keys(REASONS) as Reason[]).filter(k => what !== 'K1N0' || k !== 'stolen').map(k => <button key={k} type="button" className="lab-btn lab-btn--sm" onClick={() => void send(k)}><Zt>{REASONS[k]}</Zt></button>)}</div>}
      {text && <p className="lab-status" role="status">{text}</p>}
    </>
  )
}
