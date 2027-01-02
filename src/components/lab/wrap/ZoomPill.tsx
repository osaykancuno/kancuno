'use client'
// Image Wrap: the size of the picture K1N0 wears, on the picture itself. Plus, minus, and Fit to put it back in its place.
export default function ZoomPill({ zoom, min, max, home, what, onZoom, onFit }: { zoom: number; min: number; max: number; home: boolean; what: string; onZoom: (z: number) => void; onFit: () => void }) {
  const to = (k: number) => { const z = Math.round(Math.min(max, Math.max(min, zoom * k)) * 100) / 100; if (z !== zoom) onZoom(z) }
  return (
    <div className="iw-zoom" role="group" aria-label={`Size of ${what}`}>
      <button type="button" aria-label={`Enlarge ${what}`} aria-disabled={zoom >= max || undefined} onClick={() => to(1.12)}>+</button>
      <output aria-live="polite">{Math.round(zoom * 100)}%</output>
      <button type="button" aria-label={`Reduce ${what}`} aria-disabled={zoom <= min || undefined} onClick={() => to(1 / 1.12)}>−</button>
      <button type="button" className="iw-zoom__fit" aria-label={`Fit: ${what} back in its place`} aria-disabled={home || undefined} onClick={() => { if (!home) onFit() }}>Fit</button>
    </div>
  )
}
