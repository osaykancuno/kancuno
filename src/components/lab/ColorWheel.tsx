'use client'
// A painter's colour picker: saturation and value square, a hue strip, hex entry.
import { useEffect, useRef, useState } from 'react'

export function hexToHsv(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [((h * 60) + 360) % 360, max ? d / max : 0, max]
}

export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0')
  }
  return `#${f(5)}${f(3)}${f(1)}`
}

export default function ColorWheel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState(() => hexToHsv(value))
  const [text, setText] = useState(value)
  const sv = useRef<HTMLDivElement>(null)
  const hue = useRef<HTMLDivElement>(null)

  // follow outside changes (eyedropper, swatches) without losing the hue of greys
  useEffect(() => {
    if (hsvToHex(...hsv) === value) return
    const next = hexToHsv(value)
    setHsv(next[1] === 0 ? [hsv[0], 0, next[2]] : next)
    setText(value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const emit = (h: number, s: number, v: number) => {
    setHsv([h, s, v])
    const hex = hsvToHex(h, s, v)
    setText(hex)
    onChange(hex)
  }

  const drag = (ref: React.RefObject<HTMLDivElement | null>, on: (x: number, y: number) => void) => (e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    const at = (ev: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      on(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height)))
    }
    at(e)
    const move = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) at(ev) } // a second finger does not pull it away
    const up = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up) }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  const [h, s, v] = hsv
  return (
    <div className="kc-wheel">
      <div
        ref={sv}
        className="kc-wheel__sv"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hsvToHex(h, 1, 1)})` }}
        onPointerDown={drag(sv, (x, y) => emit(h, x, 1 - y))}
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuetext={`saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`}
        aria-valuenow={Math.round(s * 100)}
        onKeyDown={e => {
          const d = e.shiftKey ? 0.1 : 0.02
          if (e.key === 'ArrowRight') emit(h, Math.min(1, s + d), v)
          else if (e.key === 'ArrowLeft') emit(h, Math.max(0, s - d), v)
          else if (e.key === 'ArrowUp') emit(h, s, Math.min(1, v + d))
          else if (e.key === 'ArrowDown') emit(h, s, Math.max(0, v - d))
          else return
          e.preventDefault()
        }}
      >
        <span className="kc-wheel__dot" style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: value }} />
      </div>
      <div
        ref={hue}
        className="kc-wheel__hue"
        onPointerDown={drag(hue, x => emit(x * 360, s, v))}
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(h)}
        onKeyDown={e => {
          const d = e.shiftKey ? 15 : 3
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') emit((h + d) % 360, s, v)
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') emit((h - d + 360) % 360, s, v)
          else return
          e.preventDefault()
        }}
      >
        <span className="kc-wheel__knob" style={{ left: `${(h / 360) * 100}%` }} />
      </div>
      <label className="kc-wheel__hex">
        <span className="lab-label">Hex</span>
        <input
          value={text}
          spellCheck={false}
          maxLength={7}
          onChange={e => {
            const t = e.target.value.trim()
            setText(t)
            const m = /^#?([0-9a-f]{6})$/i.exec(t)
            if (m) { const hex = `#${m[1].toLowerCase()}`; setHsv(hexToHsv(hex)); onChange(hex) }
          }}
        />
      </label>
    </div>
  )
}
