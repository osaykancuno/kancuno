'use client'
// The hero title builds itself out of blocks: each letter starts as a quarter-block glyph and
// settles into place, left to right, like K1N0 assembled block by block. Screen readers get the
// plain text; reduced motion shows it at once. The real words hold their place all along (.bt in landing.css) and
// the glyphs are drawn over them: as wide as they come, they never move a line or the page under it.
import { Fragment, useEffect, useRef, useState } from 'react'

/** how long it takes; the 3D world of the landing starts after it (LabStage), or it would stop it halfway */
export const TITLE_MS = 1100
const GLYPHS = '▖▗▘▙▚▛▜▝▞▟█▀▄▌▐'

export default function BlockTitle({ id, lines, className }: { id?: string; lines: string[]; className?: string }) {
  const [glyphs, setGlyphs] = useState<string[] | null>(null) // a line each, while it builds itself
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const total = lines.join('').length
    const start = performance.now()
    let raf = 0
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const frame = (now: number) => {
      const k = Math.min(1, (now - start) / TITLE_MS)
      let n = 0
      if (k === 1) return setGlyphs(null)
      setGlyphs(lines.map(line => [...line].map(ch => {
        const at = n++ / total
        if (ch === ' ' || k >= at + 0.18) return ch
        if (k < at) return k > at - 0.25 ? GLYPHS[Math.floor(rnd() * GLYPHS.length)] : ' '
        return GLYPHS[Math.floor(rnd() * GLYPHS.length)]
      }).join('')))
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [lines])

  return (
    <h1 id={id} className={className} aria-label={lines.join(' ')}>
      {lines.map((line, i) => {
        let at = 0
        return <span key={i} aria-hidden="true">{line.split(' ').map((word, j) => {
          const from = at
          at += word.length + 1
          return <Fragment key={j}>{j > 0 && ' '}<i className="bt" data-glyphs={glyphs?.[i].slice(from, from + word.length)}>{word}</i></Fragment>
        })}</span>
      })}
    </h1>
  )
}
