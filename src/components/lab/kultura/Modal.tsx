'use client'
// A dialog of KULTURA: the browser's own, so focus, Escape and the page behind take care of themselves.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'

export default function Modal({ label, className, onClose, onKey, children }: { label: string; className: string; onClose(): void; onKey?(key: string): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // before the browser takes the dialog away, so that focus goes back to what opened it
  useLayoutEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    document.documentElement.toggleAttribute('data-ku-open', true)
    return () => { d?.close(); document.documentElement.removeAttribute('data-ku-open') }
  }, [])
  // a button that disappears when pressed must not leave the keyboard outside
  useEffect(() => { const d = ref.current; if (d?.open && !d.contains(document.activeElement)) d.focus() })
  return (
    <dialog ref={ref} tabIndex={-1} className={`ku-dialog ${className}`} aria-label={label}
      onCancel={e => { e.preventDefault(); onClose() }}
      onPointerDown={e => { const b = e.currentTarget.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) onClose() }}
      onKeyDown={e => { if (!/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) onKey?.(e.key) }}>
      <div className="ku-dialog__in">
        <button type="button" className="ku-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        {children}
      </div>
    </dialog>
  )
}
