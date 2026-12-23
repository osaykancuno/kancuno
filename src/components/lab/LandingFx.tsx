'use client'
// The landing's effects on top of the 3D world, all from one place:
// - panels enter as they come into view (their content rises in a stagger)
// - a soft light follows the pointer over panels, tool cards and the wall; tool cards tilt
// - each panel's big index number drifts against the scroll (depth without 3D)
// - the band runs faster while the page moves, and turns with the scroll direction
// - buttons in the calls to action lean towards the pointer
// Nothing moves for visitors who ask for reduced motion; without JS everything is simply visible.
import { useEffect } from 'react'

export default function LandingFx() {
  useEffect(() => {
    const root = document.documentElement
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    root.setAttribute('data-fx', '')

    // entrances
    // (the sections are watched, not the panels: a panel clipped shut has no area to intersect)
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.querySelector('.kl-panel')?.setAttribute('data-in', '')
        io.unobserve(e.target)
      }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0 })
    document.querySelectorAll('.kl-st').forEach(s => io.observe(s))

    // scroll: index numbers drift, the band runs with the page
    const sections = [...document.querySelectorAll<HTMLElement>('.kl-st')]
    const band = document.querySelector<HTMLElement>('.kl-band')
    let bandIn = false
    const bandIo = new IntersectionObserver(es => { bandIn = es[es.length - 1].isIntersecting }, { rootMargin: '80px 0px' })
    if (band) bandIo.observe(band)
    let lastY = window.scrollY
    let drawnAt = '' // scroll and height the numbers were last placed for
    let vel = 0
    let shift = 0
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(64, now - last) / 1000
      last = now
      const y = window.scrollY
      const dy = y - lastY
      lastY = y
      vel += (dy / Math.max(dt, 0.001) - vel) * 0.12
      const h = window.innerHeight
      const at = `${y}|${h}|${root.scrollHeight}`
      if (at !== drawnAt) for (const s of sections) {
        const r = s.getBoundingClientRect()
        if (r.bottom < -h || r.top > 2 * h) continue
        s.style.setProperty('--sp', ((h / 2 - (r.top + r.height / 2)) / h).toFixed(3))
      }
      drawnAt = at
      if (band && bandIn && !root.hasAttribute('data-kl-paused')) {
        const dir = vel < -5 ? -1 : 1
        shift = (shift + dt * (40 + Math.min(900, Math.abs(vel)) * 0.35) * dir) % 2000
        band.style.setProperty('--shift', `${-shift}px`)
        band.style.setProperty('--skew', `${Math.max(-6, Math.min(6, vel / 260))}deg`)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    // pointer: light, tilt, magnetic buttons
    const fine = window.matchMedia('(pointer: fine)').matches
    const move = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null
      if (!t?.closest) return
      for (const el of [t.closest<HTMLElement>('.kl-panel'), t.closest<HTMLElement>('.kl-tool, .kl-wall__item, .kl-steps li')]) {
        if (!el) continue
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
        if (fine && el.classList.contains('kl-tool')) {
          el.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -7}deg`)
          el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 9}deg`)
        }
      }
      const btn = t.closest<HTMLElement>('.kl-cta .lab-btn')
      document.querySelectorAll<HTMLElement>('.kl-cta .lab-btn[data-mag]').forEach(b => { if (b !== btn) { b.style.removeProperty('--tx'); b.style.removeProperty('--ty'); b.removeAttribute('data-mag') } })
      if (fine && btn) {
        const r = btn.getBoundingClientRect()
        btn.setAttribute('data-mag', '')
        btn.style.setProperty('--tx', `${(e.clientX - (r.left + r.width / 2)) * 0.22}px`)
        btn.style.setProperty('--ty', `${(e.clientY - (r.top + r.height / 2)) * 0.3}px`)
      }
    }
    const out = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('.kl-tool')
      if (el && !el.contains(e.relatedTarget as Node)) { el.style.removeProperty('--rx'); el.style.removeProperty('--ry') }
    }
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerout', out, { passive: true })

    return () => {
      root.removeAttribute('data-fx')
      io.disconnect()
      bandIo.disconnect()
      cancelAnimationFrame(raf)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerout', out)
    }
  }, [])
  return null
}
