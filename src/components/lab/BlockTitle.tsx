'use client'
// The hero title builds itself out of blocks: each letter starts as a quarter-block glyph and
// settles into place, left to right, like K1N0 assembled block by block. Screen readers get the
// plain text; reduced motion shows it at once.
import { useEffect, useRef, useState } from 'react'

const GLYPHS = '▖▗▘▙▚▛▜▝▞▟█▀▄▌▐'

export default function BlockTitle({ id, lines, className }: { id?: string; lines: string[]; className?: string }) {
  const [shown, setShown] = useState<string[]>(lines)
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const total = lines.join('').length
    const start = performance.now()
    const dur = 1100
    let raf = 0
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const frame = (now: number) => {
      const k = Math.min(1, (now - start) / dur)
      let n = 0
      setShown(lines.map(line => [...line].map(ch => {
        const at = n++ / total
        if (ch === ' ' || k >= at + 0.18) return ch
        if (k < at) return k > at - 0.25 ? GLYPHS[Math.floor(rnd() * GLYPHS.length)] : ' '
        return GLYPHS[Math.floor(rnd() * GLYPHS.length)]
      }).join('')))
      if (k < 1) raf = requestAnimationFrame(frame)
      else setShown(lines)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [lines])

  return (
    <h1 id={id} className={className} aria-label={lines.join(' ')}>
      {shown.map((l, i) => <span key={i} aria-hidden="true">{l}</span>)}
    </h1>
  )
}
