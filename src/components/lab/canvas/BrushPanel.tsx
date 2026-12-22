'use client'
// K Canvas: the brush, the eraser and the fill.
import { Zt } from '../Zt'
import { Range, Section } from '../controls'
import type { Brush } from '@/lib/lab/paint/brushes'
import { PAINT_DENSITY } from '@/lib/lab/paint/onchain'
import { BrushSample } from './previews'
import type { BrushSettings, Mode, Tool } from './shared'
import type { LiveSettings } from './usePaintInput'

/** a brush with the visitor's own settings; K PAINT paints at full strength with a crisp edge */
export const withTweaks = (b: Brush, t: BrushSettings | undefined, mode: Mode): Brush =>
  mode === 'kpaint' ? { ...b, ...t, opacity: 1, flow: 1, hardness: 1, minFlow: 1 } : { ...b, ...t }

export function BrushPanel({
  mode, tool, setTool, brushes, brush, brushId, setBrushId, tweaks, tweak, resetTweaks, streamline, setStreamline,
  penOnly, setPenOnly, fillStyle, setFillStyle, patternSize, setPatternSize, tolerance, setTolerance,
}: {
  mode: Mode; tool: Tool; setTool: (t: Tool) => void
  brushes: Brush[]; brush: Brush; brushId: string; setBrushId: (id: string) => void
  tweaks: Record<string, BrushSettings>; tweak: (o: Partial<BrushSettings>) => void; resetTweaks: () => void
  streamline: number; setStreamline: (n: number) => void
  penOnly: boolean; setPenOnly: (on: boolean) => void
  fillStyle: LiveSettings['fillStyle']; setFillStyle: (f: LiveSettings['fillStyle']) => void
  patternSize: number; setPatternSize: (n: number) => void
  tolerance: number; setTolerance: (n: number) => void
}) {
  return (
    <Section title={tool === 'fill' ? 'Fill' : tool === 'eraser' ? 'Eraser' : 'Brush'}>
      {tool === 'fill' ? (
        <>
          <div className="lab-seg kc-fillstyle" role="group" aria-label="Fill style">
            {(['solid', 'stripes', 'dots', 'checker'] as const).map(f => (
              <button key={f} type="button" aria-pressed={fillStyle === f} onClick={() => setFillStyle(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
            ))}
          </div>
          {fillStyle !== 'solid' && (
            <Range label="Pattern size" min={1} max={mode === 'kpaint' ? 12 : 24} step={1} value={patternSize} format={v => (mode === 'kpaint' ? `${v} on-chain px` : `${v * 4} px`)} onChange={setPatternSize} />
          )}
          <Range label="Tolerance" min={0} max={0.6} step={0.01} value={tolerance} format={v => `${Math.round(v * 100)}%`} onChange={setTolerance} />
          {fillStyle !== 'solid' && <p className="lab-note">The pattern uses your two colours (X swaps them) and starts from the face&apos;s corner{mode === 'kpaint' ? ', on the on-chain pixels' : ''}.</p>}
          <p className="lab-note">Tap a face: it fills up to the lines you drew. Each face of each block fills on its own. For the whole base at once, use Base coat in Layers.</p>
        </>
      ) : (
        <>
          <div className="kc-brushes" role="radiogroup" aria-label="Brush">
            {brushes.map(b => (
              <button key={b.id} type="button" role="radio" aria-checked={brushId === b.id} className="kc-brush" onClick={() => { setBrushId(b.id); if (tool !== 'eraser') setTool('brush') }}>
                <BrushSample b={withTweaks(b, tweaks[b.id], mode)} />
                <span>{b.name}</span>
              </button>
            ))}
          </div>
          <Range label="Size" min={1} max={400} step={1} value={brush.size} format={v => `${Math.round(v)} px`} onChange={size => tweak({ size })} />
          {mode === 'free' && <>
            <Range label="Opacity" min={0.02} max={1} step={0.01} value={brush.opacity} format={v => `${Math.round(v * 100)}%`} onChange={opacity => tweak({ opacity })} />
            <Range label="Flow" min={0.02} max={1} step={0.01} value={brush.flow} format={v => `${Math.round(v * 100)}%`} onChange={flow => tweak({ flow })} />
          </>}
          {mode === 'free' && (brush.shape === 'round' || brush.shape === 'grain') && (
            <Range label="Hardness" min={0} max={1} step={0.01} value={brush.hardness} format={v => `${Math.round(v * 100)}%`} onChange={hardness => tweak({ hardness })} />
          )}
          <Range label="Streamline" min={0} max={1} step={0.01} value={streamline} format={v => `${Math.round(v * 100)}%`} onChange={setStreamline} />
          <div className="lab-row kc-layerbar">
            <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={resetTweaks}>Reset brush</button>
            <label className="kc-check"><input type="checkbox" checked={penOnly} onChange={e => setPenOnly(e.target.checked)} /> Paint with the pen only</label>
          </div>
          {mode === 'kpaint' && <p className="lab-note"><Zt>{`Solid colour only, as the chain keeps it: what you see while you paint is what K1N0 will wear, ${PAINT_DENSITY} px per block face.`}</Zt></p>}
          <p className="lab-note">The size is on screen: zoom in for fine lines, out for broad strokes. Near an edge the brush wraps onto the next face (or stays on its face with L). Shift-click draws a straight line from where the last stroke ended. [ and ] change the size; 1, 2 and 3 show the top, the front and the sides.</p>
        </>
      )}
    </Section>
  )
}
