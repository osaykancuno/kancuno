'use client'
// What is playing from Focus, on every other page of the Lab: pause it, or go back to the room.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSyncExternalStore } from 'react'
import { FREQUENCIES } from '@/lib/lab/focus/frequencies'
import { focus, focusStore } from '@/lib/lab/focus/player'
import { K1N0 } from '@/lib/lab/onchain'

export default function FocusPill() {
  const s = useSyncExternalStore(focusStore.subscribe, focusStore.get, focusStore.server)
  const path = usePathname()
  if (!s.playing || /(^|\/)focus$/.test(path)) return null
  const f = FREQUENCIES[s.index]
  return (
    <div className="fo-pill" role="group" aria-label="Focus" style={{ '--c': K1N0[f.colours[0]] } as React.CSSProperties}>
      <button type="button" onClick={focus.pause} aria-label={`Pause ${f.name}`}><i aria-hidden="true" /><i aria-hidden="true" /></button>
      <Link href="/focus" aria-label={`Focus: ${f.name} is playing`}>{f.name}</Link>
    </div>
  )
}
