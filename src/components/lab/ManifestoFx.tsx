'use client'
// The manifesto gets the landing's pointer light (LandingFx, .kl-panel): the same warm glow
// sits under the pointer, here over the whole page since the manifesto has no panels.
// Nothing for visitors who ask for reduced motion; without JS there is simply no light.
import { useEffect, useRef } from 'react'

export default function ManifestoFx() {
  const light = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = light.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const move = (e: PointerEvent) => {
      el.style.setProperty('--mx', `${e.clientX}px`)
      el.style.setProperty('--my', `${e.clientY}px`)
    }
    document.addEventListener('pointermove', move, { passive: true })
    return () => document.removeEventListener('pointermove', move)
  }, [])

  return <div ref={light} className="km-light" aria-hidden="true" />
}
