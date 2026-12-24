'use client'
// The bar of THE K.LAB: a floating glass bar that tightens as you scroll. Sections of the landing
// with a light that slides to the one you point at (and follows the one you read), a Tools menu
// laid out as a board of the tools, and a scroll meter made of K1N0's seven head blocks.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { LAB_NEXT, LAB_SECTIONS, LAB_TOOLS } from '@/lib/lab/tools'
import LabMark from './LabMark'
import LabLogin from './LabLogin'
import { ONCHAIN } from '@/lib/lab/chain'
import { useSession } from '@/lib/lab/session'
import { Zt } from './Zt'

export { LAB_TOOLS }

// the seven head blocks, in reading order: back row, middle row (centre pink), front row (lime)
const HEAD = ['#fbc500', '#fbc500', '#fbc500', '#fc98ca', '#fbc500', '#c8f04a', '#c8f04a']

export default function LabHeader() {
  // the same on k1n0.art (/editor) and on the app's own route (/klab/editor)
  const path = (usePathname() || '').replace(/^\/klab(?=\/|$)/, '') || '/'
  const home = path === '/'
  const { access } = useSession()
  const barRef = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLDivElement>(null)
  const toolsBtn = useRef<HTMLButtonElement>(null)
  const burger = useRef<HTMLButtonElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false) // the Tools board
  const [sheet, setSheet] = useState(false) // the phone menu
  const [section, setSection] = useState<string | null>(null)
  const closeTimer = useRef(0)
  const hoveredAt = useRef(0)

  // scroll: tighten the bar, fill the seven blocks
  useEffect(() => {
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight
        barRef.current?.style.setProperty('--p', String(max > 0 ? Math.min(1, window.scrollY / max) : 0))
        setScrolled(window.scrollY > 12)
      })
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [path])

  // on the landing, the section being read lights its link
  useEffect(() => {
    if (!home) { setSection(null); return }
    const ids = ['tools', ...LAB_SECTIONS.map(s => s.id)]
    const els = ids.map(id => document.getElementById(id)).filter((e): e is HTMLElement => !!e)
    if (!els.length) return
    const io = new IntersectionObserver(entries => {
      const seen = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (seen) setSection(seen.target.id)
      else if (window.scrollY < window.innerHeight * 0.5) setSection(null)
    }, { rootMargin: '-35% 0px -55% 0px', threshold: [0, 0.2, 0.6] })
    els.forEach(e => io.observe(e))
    return () => io.disconnect()
  }, [home])

  // the light under the links: on the one pointed at, else the one being read, else the tool open
  const place = useCallback((el: HTMLElement | null) => {
    const nav = navRef.current
    if (!nav) return
    if (!el) { nav.style.setProperty('--pill-o', '0'); return }
    const a = el.getBoundingClientRect(), b = nav.getBoundingClientRect()
    nav.style.setProperty('--pill-x', `${a.left - b.left}px`)
    nav.style.setProperty('--pill-w', `${a.width}px`)
    nav.style.setProperty('--pill-o', '1')
  }, [])
  const current = useCallback(() => navRef.current?.querySelector<HTMLElement>('[data-on="true"]') ?? null, [])
  useEffect(() => { place(current()) }, [section, path, scrolled, place, current])
  useEffect(() => {
    const on = () => place(current())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [place, current])

  // menus close on a new page, on Escape, on a click elsewhere
  useEffect(() => { setMenu(false); setSheet(false) }, [path])
  useEffect(() => {
    if (!menu && !sheet) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (menu) toolsBtn.current?.focus()
      else burger.current?.focus()
      setMenu(false)
      setSheet(false)
    }
    const click = (e: MouseEvent) => { if (!barRef.current?.contains(e.target as Node)) { setMenu(false); setSheet(false) } }
    window.addEventListener('keydown', key)
    window.addEventListener('mousedown', click)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('mousedown', click) }
  }, [menu, sheet])
  useEffect(() => {
    document.documentElement.toggleAttribute('data-lab-sheet', sheet)
    if (!sheet) return
    // the page behind the sheet is out of reach, for Tab and for screen readers
    const behind = document.querySelectorAll<HTMLElement>('#lab-main, .lab-foot, .fo-pill')
    behind.forEach(e => { e.inert = true })
    // a tablet turned on its side has the wide bar, without the button that closes the sheet
    const wide = window.matchMedia('(min-width: 1041px)')
    const close = () => { if (wide.matches) setSheet(false) }
    wide.addEventListener('change', close)
    return () => {
      behind.forEach(e => { e.inert = false })
      wide.removeEventListener('change', close)
      document.documentElement.removeAttribute('data-lab-sheet')
    }
  }, [sheet])

  // a mouse hovering Tools opens the board; leaving it closes it after a breath
  const hoverOpen = (e: RPointerEvent) => { if (e.pointerType === 'mouse') { clearTimeout(closeTimer.current); if (!menu) hoveredAt.current = performance.now(); setMenu(true) } }
  const hoverClose = (e: RPointerEvent) => { if (e.pointerType === 'mouse') closeTimer.current = window.setTimeout(() => setMenu(false), 180) }

  // a soft light follows the pointer over the tool tiles
  const spot = (e: RPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
  }

  const onTool = LAB_TOOLS.some(t => t.href === path)
  const toolsOn = onTool || section === 'tools'

  const board = (
    <ul className="lab-board__grid">
      {LAB_TOOLS.map((t, i) => (
        <li key={t.href} style={{ '--i': i } as React.CSSProperties}>
          <Link href={t.href} className="lab-board__tile" aria-current={path === t.href ? 'page' : undefined} onPointerMove={spot} onClick={() => { setMenu(false); setSheet(false) }}>
            <span className="lab-board__code">{t.code}</span>
            <span className="lab-board__name">{t.name}</span>
            <span className="lab-board__desc">{t.desc}</span>
            <span className="lab-board__go" aria-hidden="true">→</span>
          </Link>
        </li>
      ))}
    </ul>
  )

  return (
    <header ref={barRef} className="lab-head" data-scrolled={scrolled || undefined} data-menu={menu || sheet || undefined}>
      <div className="lab-head__bar">
        <Link href="/" className="lab-brand" aria-label="THE K.LAB home">
          <span className="lab-brand__mark"><LabMark size={34} /></span>
          <span className="lab-brand__name">THE K.LAB</span>
        </Link>

        <nav className="lab-nav" aria-label="THE K.LAB">
          <div ref={navRef} className="lab-nav__row" onPointerLeave={() => place(current())}>
            <span className="lab-nav__pill" aria-hidden="true" />
            <div className="lab-nav__tools" onPointerEnter={hoverOpen} onPointerLeave={hoverClose}>
              <button
                ref={toolsBtn}
                type="button"
                className="lab-nav__link"
                aria-expanded={menu}
                aria-controls="lab-board"
                data-on={toolsOn}
                onClick={() => setMenu(m => (performance.now() - hoveredAt.current < 600 ? true : !m))}
                onPointerEnter={e => place(e.currentTarget)}
                onFocus={e => place(e.currentTarget)}
              >
                Tools <span className="lab-nav__count">{LAB_TOOLS.length}</span>
                <svg className="lab-nav__caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
              </button>
              <div id="lab-board" className="lab-board" hidden={!menu}>
                <div className="lab-board__head">
                  <span className="lab-label">The suite · in your browser, no wallet</span>
                  <span className="lab-label lab-board__next">Soon: {LAB_NEXT.join(' · ')}</span>
                </div>
                {board}
              </div>
            </div>
            {LAB_SECTIONS.map(s => (
              <Link
                key={s.id}
                href={s.page && (!home || s.id === 'mint' || s.id === 'kultura') ? s.page : `/#${s.id}`}
                className="lab-nav__link"
                data-on={home ? section === s.id : path === s.page}
                onPointerEnter={e => place(e.currentTarget)}
                onFocus={e => place(e.currentTarget)}
              >
                <Zt>{s.name}</Zt>{s.id === 'mint' && !ONCHAIN.open && <span className="lab-nav__soon">Soon</span>}
              </Link>
            ))}
          </div>
        </nav>

        <div className="lab-head__end">
          {ONCHAIN.open && <LabLogin />}
          <Link href="/editor" className="lab-head__go">
            <span className="lab-head__gotext">Open the Lab</span>
            <span aria-hidden="true" className="lab-head__arrow">→</span>
          </Link>
          <button ref={burger} type="button" className="lab-head__burger" aria-expanded={sheet} aria-controls="lab-sheet" aria-label={sheet ? 'Close the menu' : 'Open the menu'} onClick={() => setSheet(s => !s)}>
            {/* the menu icon is K1N0's head: its blocks fold into a cross */}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect className="b1" x="5" y="4" width="6" height="4" rx="1" /><rect className="b2" x="13" y="4" width="6" height="4" rx="1" />
              <rect className="b3" x="2" y="10" width="6" height="4" rx="1" /><rect className="b4" x="9" y="10" width="6" height="4" rx="1" /><rect className="b5" x="16" y="10" width="6" height="4" rx="1" />
              <rect className="b6" x="5" y="16" width="6" height="4" rx="1" /><rect className="b7" x="13" y="16" width="6" height="4" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* the scroll meter: K1N0's head blocks fill one after another */}
      <div className="lab-meter" aria-hidden="true">
        {HEAD.map((c, i) => <span key={i} style={{ '--i': i, '--c': c } as React.CSSProperties}><i /></span>)}
      </div>

      <div id="lab-sheet" className="lab-sheet" hidden={!sheet}>
        <nav aria-label="THE K.LAB, menu">
          <ul className="lab-sheet__sections">
            {LAB_SECTIONS.map((s, i) => (
              <li key={s.id} style={{ '--i': i } as React.CSSProperties}>
                <Link href={s.page ?? `/#${s.id}`} onClick={() => setSheet(false)}>
                  <span className="lab-label">0{i + 1}</span><Zt>{s.name}</Zt>{s.id === 'mint' && !ONCHAIN.open && <span className="lab-soon">Coming soon</span>}
                </Link>
              </li>
            ))}
            {access === 'holder' && <li style={{ '--i': 5 } as React.CSSProperties}><Link href="/mine" onClick={() => setSheet(false)}><span className="lab-label">06</span><Zt>My K1N0</Zt></Link></li>}
          </ul>
          <span className="lab-label lab-sheet__title">Tools</span>
          {board}
        </nav>
      </div>
    </header>
  )
}
