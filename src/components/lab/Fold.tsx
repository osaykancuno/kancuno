'use client'
// A part of a long page that phones show closed, behind a button that names it, and wider screens show
// always (.kl-fold in landing.css: the button does not exist there). Without JavaScript it is simply open.
import { useId, useState, type ReactNode } from 'react'

export default function Fold({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <div className="kl-fold" data-open={open || undefined}>
      <button type="button" className="kl-fold__btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <span>{label}</span><span className="kl-fold__sign" aria-hidden="true" />
      </button>
      <div id={id} className="kl-fold__body">{children}</div>
    </div>
  )
}
