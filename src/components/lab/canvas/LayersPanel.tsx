'use client'
// K Canvas: the layers, top first, and the settings of the one in use.
import { Range, Section } from '../controls'
import { BLENDS, MAX_LAYERS, type Blend, type PaintDoc } from '@/lib/lab/paint/engine'
import { LayerThumb } from './previews'

export function LayersPanel({ doc, colour, remember }: { doc: PaintDoc; colour: string; remember: (c: string) => void }) {
  const layers = doc.info()
  const active = doc.active
  const activeLayer = layers[active]
  return (
    <Section title="Layers" aside={<span className="lab-label">{layers.length}/{MAX_LAYERS}</span>}>
      <div className="lab-row kc-layerbar">
        <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.addLayer()} disabled={layers.length >= MAX_LAYERS}>New</button>
        <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.duplicate()} disabled={layers.length >= MAX_LAYERS}>Duplicate</button>
        <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.mergeDown()} disabled={active === 0}>Merge down</button>
        <button type="button" className="lab-btn lab-btn--sm" onClick={() => { doc.fillLayer(colour); remember(colour) }} title="Cover the whole base in the colour">Base coat</button>
      </div>
      <ol className="kc-layers" aria-label="Layers, top first">
        {layers.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => (
          <li key={l.id} className="kc-layer" data-active={i === active || undefined}>
            <button type="button" className="kc-layer__eye" aria-pressed={l.visible} aria-label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`} onClick={() => doc.setLayer(i, { visible: !l.visible })}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={l.visible ? 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z' : 'M3 3l18 18M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.7M6.6 6.6A17 17 0 002 12s4 7 10 7a9.6 9.6 0 005.4-1.6'} /></svg>
            </button>
            <button type="button" className="kc-layer__main" aria-current={i === active || undefined} onClick={() => doc.select(i)}>
              <LayerThumb doc={doc} index={i} rev={l.rev} />
              <span className="kc-layer__name">{l.name}</span>
              {l.alphaLock && <span className="lab-label" title="Transparency locked">α</span>}
              {l.blend !== 'source-over' && <span className="lab-label">{BLENDS.find(b => b.value === l.blend)?.label}</span>}
            </button>
          </li>
        ))}
      </ol>
      {activeLayer && (
        <>
          <label className="kc-field">
            <span className="lab-label">Name</span>
            <input value={activeLayer.name} maxLength={40} onChange={e => doc.setLayer(active, { name: e.target.value }, true)} />
          </label>
          <Range label="Layer opacity" min={0} max={1} step={0.01} value={activeLayer.opacity} format={v => `${Math.round(v * 100)}%`} onChange={opacity => doc.setLayer(active, { opacity }, true)} />
          <label className="kc-field">
            <span className="lab-label">Blend</span>
            <select value={activeLayer.blend} onChange={e => doc.setLayer(active, { blend: e.target.value as Blend })}>
              {BLENDS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </label>
          <label className="kc-check"><input type="checkbox" checked={activeLayer.alphaLock} onChange={e => doc.setLayer(active, { alphaLock: e.target.checked })} /> Lock transparency</label>
          <div className="lab-row kc-layerbar">
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.moveLayer(1)} disabled={active >= layers.length - 1}>Up</button>
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.moveLayer(-1)} disabled={active === 0}>Down</button>
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.clearLayer()}>Clear</button>
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => doc.remove()}>Delete</button>
          </div>
        </>
      )}
      <p className="lab-note">Lock transparency paints only where the layer already has paint. Every change can be undone.</p>
    </Section>
  )
}
