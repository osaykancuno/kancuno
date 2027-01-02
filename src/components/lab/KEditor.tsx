'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { HEAD } from '@/lib/lab/base'
import { artOf, cloneDesign, periodOf, PRESETS, remix, roomOf, SPEED_PERIODS, type Fill, type KArtFx, type KDesign, type PartId } from '@/lib/lab/design'
import { downloadBlob, exportGlb, exportJson, exportPng, exportSvg, slug, smallDevice } from '@/lib/lab/export'
import { remixUrl } from '@/lib/lab/share'
import { STUFFS, type Stuff } from '@/lib/lab/stuff'
import { DESIGN_MAX, parseDesignText } from '@/lib/lab/validate'
import { CAM_DEFAULT, isDefaultCam } from '@/lib/lab/orbit'
import { useLab } from '@/lib/lab/store'
import { useSession } from '@/lib/lab/session'
import { KPreview, KThumb, stageOf } from './KArt'
import { ColorPick, FillEditor, Group, PhoneTabs, Range, Section, Seg } from './controls'
import K1N0Studio, { toK1N0 } from './K1N0Studio'
import { BG_FX, FINISHES, HEAD_FX, lookFromDesign, mintCheck, MOTIONS, SPEEDS } from '@/lib/lab/onchain'
import { Zt } from './Zt'
import { SoonLine } from './ComingSoon'

const PARTS: { id: PartId; name: string; hint: string }[] = [
  { id: 'bg', name: 'Background', hint: 'The field behind K1N0' },
  { id: 'body', name: 'Body', hint: 'The X' },
  { id: 'head', name: 'Head', hint: 'Seven squares' },
]

// The NFT's effects in Open remix: one per block, as the K1N0 shows them on-chain (squares in HEAD order)
const BLOCKS = ['Back left', 'Back right', 'Middle left', 'Centre', 'Middle right', 'Front left', 'Front right']

const chip = (f: Fill) =>
  f.kind === 'solid' ? f.a : f.kind === 'gradient' ? `linear-gradient(135deg, ${f.a}, ${f.b})` : `repeating-linear-gradient(45deg, ${f.a} 0 4px, ${f.b} 4px 8px)`

// phones: K1N0 stays on top and the controls come one group at a time
const TABS = [
  { value: 'layers', label: 'Layers' }, { value: 'look', label: 'Look' }, { value: 'presets', label: 'Presets' }, { value: 'save', label: 'Export' }, { value: 'mode', label: 'Mode' },
] as const

/** K1N0 mode → Open remix: the look becomes the NFT's effects of the free design, so nothing changes on screen */
const toFree = (x: KDesign): KDesign => (x.look ? { ...x, art: artOf(x), anim: { ...x.anim, period: periodOf(x) }, look: null } : x)

export default function KEditor() {
  const { design: d, set, undo, redo, canUndo, canRedo, reset } = useLab()
  const { access } = useSession()
  const chain = access === 'holder' || access === 'pass' // K1N0 mode is for who can reveal; the others have one mode, Open remix
  const tabs = TABS.filter(t => t.value !== 'mode' || chain)
  const [part, setPart] = useState<PartId>('head')
  const [picked, setTab] = useState<(typeof TABS)[number]['value']>('layers')
  const tab = tabs.some(t => t.value === picked) ? picked : 'layers'
  const [cube, setCube] = useState(3)
  const [pngSize, setPngSize] = useState(2048)
  const [printed, setPrinted] = useState(100) // mm, the printed K1N0 from feet to head
  const [small, setSmall] = useState(false)
  useEffect(() => setSmall(smallDevice()), [])
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const pixel = d.form === 'pixel'

  const patch = (fn: (x: KDesign) => void, key?: string) => set(x => { const f = access === 'out' || access === 'none' ? toFree(x) : x; fn(f); return f }, key)
  // K1N0 mode while the design is still exactly a K1N0 (another tool may have added effects,
  // motion, a picture or pixels: then it is a free remix until the visitor switches back)
  const check = useMemo(() => mintCheck(d), [d])
  const k1 = chain && !!d.look && check.changes.length === 0 && check.notMinted.length === 0 && check.problems.length === 0

  const pick = (p: PartId | 'pixels') => {
    if (p === 'pixels') return
    setPart(p)
    setTab('layers')
  }

  const onImport = async (f: File | undefined) => {
    setError('')
    if (!f) return
    if (f.size > DESIGN_MAX) { setError('File too large for a K1N0 design.'); return }
    try {
      set(parseDesignText(await f.text()))
      setStatus(`Loaded “${f.name}”.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read this file.')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  const run = async (label: string, fn: () => unknown) => {
    setError('')
    setStatus(`${label}…`)
    try {
      await fn()
      setStatus(`${label}: done.`)
    } catch (e) {
      setStatus('')
      setError(e instanceof Error ? e.message : 'Export failed.')
    }
  }

  const print = (kind: 'stl' | '3mf') => run(kind === 'stl' ? 'STL' : '3MF', async () => {
    const { solidsOf, toStl, to3mf } = await import('@/lib/lab/print3d')
    const s = solidsOf(d, printed)
    if (!s.length) throw new Error('Show the head or the body first: there is nothing to print.')
    downloadBlob(kind === 'stl' ? new Blob([toStl(s)], { type: 'model/stl' }) : new Blob([to3mf(s, d.name)], { type: 'model/3mf' }), `${slug(d.name)}-${printed}mm.${kind}`)
  })

  const visibleFor = (id: PartId) => d[id].visible
  const toMintMode = () => {
    set(x => toK1N0(x, lookFromDesign(x))) // the effects of the background and the coloured blocks carry over
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    // the studio replaces this editor: give focus to its heading
    setTimeout(() => (document.querySelector('.lab-tool__title') as HTMLElement | null)?.focus({ preventScroll: true }), 50)
  }
  const fillFor = (id: PartId): Fill => (id === 'head' && !d.head.useFill ? { kind: 'solid', a: d.head.cubes[3] } : d[id].fill)

  if (k1) return <K1N0Studio onFree={() => set(toFree)} />

  const art = artOf(d)
  const legacy = !!(d.fx.glow || d.fx.glitch || d.fx.pixel || d.fx.grain || d.fx.scan || d.fx.depth)
  const setArt = (p: Partial<KArtFx>, key?: string) => patch(x => { x.art = { ...artOf(x), ...p, fx: (p.fx ?? artOf(x).fx).slice() } }, key)
  const setBlockFx = (i: number, v: number) => setArt({ fx: art.fx.map((f, j) => (j === i ? v : f)) })
  const period = periodOf(d)
  const speed = SPEED_PERIODS.reduce((b, p, i) => (Math.abs(p - period) < Math.abs(SPEED_PERIODS[b] - period) ? i : b), 0)
  const blockColour = (i: number) => (i === 7 ? d.body.fill.a : d.head.useFill ? d.head.fill.a : d.head.cubes[i])

  return (
    <div className="lab-tool ke">
      <div className="lab-tool__head">
        <span className="lab-label">T.01</span>
        <h1 className="lab-tool__title">K Editor</h1>
        <p className="lab-note">Pick a part. Any colour on any block, every effect: only the figure stays.</p>
      </div>

      <div className="lab-tool__stagewrap">
        <div className="lab-stage" {...stageOf(d)}>
          <KPreview design={d} uid="ke" selected={pixel ? null : part} onPick={pick} animate onCam={c => set(x => ({ ...x, cam: c }), 'cam')} onSpot={s => set(x => (x.img ? { ...x, img: { ...x.img, ...s } } : x), 'cam')} />
        </div>
        <div className="lab-bar">
          <div className="lab-seg" role="group" aria-label="View">
            <button type="button" aria-pressed={d.view === '3d'} onClick={() => patch(x => { x.view = '3d' })}>3D</button>
            <button type="button" aria-pressed={d.view === 'flat'} onClick={() => patch(x => { x.view = 'flat' })}>Flat</button>
          </div>
          <button type="button" className="lab-btn lab-btn--sm" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">Undo</button>
          <button type="button" className="lab-btn lab-btn--sm" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)">Redo</button>
          <button type="button" className="lab-btn lab-btn--sm" onClick={() => set(remix(d))} title="Random colours anywhere on K1N0 and random effects: the figure always stays recognisable">Remix</button>
          {d.view === '3d' && !isDefaultCam(d.cam) && (
            <button type="button" className="lab-btn lab-btn--sm" onClick={() => set(x => ({ ...x, cam: { ...CAM_DEFAULT } }))} title="Back to the front view (double-click the stage)">Front view</button>
          )}
          <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={reset}>Reset</button>
        </div>
        <p className="lab-note ke-hint">
          {d.view === '3d' ? 'Click a part, or choose it in Layers. Drag to turn K1N0, scroll or pinch to zoom.' : 'Click a part of K1N0, or choose it in Layers.'}
        </p>
        <PhoneTabs value={tab} options={tabs} onChange={setTab} />
      </div>

      <div className="lab-controls">
        {chain && <Group id="mode" tab={tab}>
        <Section title="Mode">
          <Seg label="Editing" value="free" options={[{ value: 'k1n0', label: 'K1N0 · on-chain ready' }, { value: 'free', label: 'Open remix' }]}
            onChange={v => { if (v === 'k1n0') toMintMode() }} />
          <p className="lab-note"><Zt>Open remix: everything can change, any colour on any block and every effect of the NFT, CC0, for your own work. K1N0 mode keeps the black X and blocks and the 16 colours, so the design can be revealed exactly as shown.</Zt></p>
        </Section>
        </Group>}

        <Group id="layers" tab={tab}>
        <Section title="Layers">
          <div className="lab-layers">
            {[...PARTS].reverse().map(p => {
              const disabled = pixel && (p.id === 'body' || p.id === 'head')
              return (
                <div key={p.id} className="lab-layer" data-active={part === p.id && !disabled}>
                  <button type="button" className="lab-layer__pick" onClick={() => setPart(p.id)} disabled={disabled} aria-pressed={part === p.id}>
                    <span className="lab-layer__chip" style={{ background: chip(fillFor(p.id)) }} aria-hidden="true" />
                    <span>{p.name}</span>
                    <span className="lab-label" style={{ marginLeft: 'auto' }}>{disabled ? 'Pixel form' : p.hint}</span>
                  </button>
                  {/* only the field can be hidden (the head and the X are K1N0); a hidden part can always come back */}
                  {(p.id === 'bg' || !visibleFor(p.id)) && (
                    <button
                      type="button"
                      className="lab-layer__eye"
                      aria-label={visibleFor(p.id) ? `Hide the ${p.name.toLowerCase()} (transparent PNG)` : `Show the ${p.name.toLowerCase()}`}
                      onClick={() => patch(x => { x[p.id].visible = !x[p.id].visible })}
                      disabled={disabled}
                    >
                      {visibleFor(p.id) ? 'Hide' : 'Show'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {pixel && (
            <p className="lab-note">
              This K is in <strong>pixel form</strong>. Paint it in <Link href="/pixel">Pixel Forge</Link>, or{' '}
              <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => patch(x => { x.form = 'vector' })}>switch to vector</button>
            </p>
          )}
        </Section>
        </Group>

        <Group id="layers" tab={tab}>
        <Section title={PARTS.find(p => p.id === part)!.name}>
          {part === 'bg' && roomOf(d) && (
            <div className="lab-row">
              <p className="lab-note" style={{ flex: '1 1 200px' }}>A picture is behind K1N0, in the place of its background: it comes from <Link href="/wrap?mode=behind">Image Wrap</Link>.</p>
              <button type="button" className="lab-btn lab-btn--sm" onClick={() => patch(x => { x.img = null })}>Remove the picture</button>
            </div>
          )}
          {part === 'bg' && !roomOf(d) && (
            <FillEditor k="bg" fill={d.bg.fill} onChange={(f, key) => patch(x => { x.bg.fill = f; x.bg.visible = true }, key)} />
          )}

          {part === 'body' && !pixel && (
            <>
              <Seg label="Style" value={d.body.line ? 'line' : 'solid'} options={[{ value: 'solid', label: 'Solid' }, { value: 'line', label: 'Line' }]}
                onChange={v => patch(x => { x.body.line = v === 'line' })} />
              <FillEditor k="bd" fill={d.body.fill} onChange={(f, key) => patch(x => { x.body.fill = f; x.body.visible = true }, key)} />
            </>
          )}

          {part === 'head' && !pixel && (
            <>
              <Seg label="Style" value={d.head.line ? 'line' : 'solid'} options={[{ value: 'solid', label: 'Solid' }, { value: 'line', label: 'Line' }]}
                onChange={v => patch(x => { x.head.line = v === 'line' })} />
              <Seg label="Colour" value={d.head.useFill ? 'fill' : 'cubes'} options={[{ value: 'cubes', label: 'Per square' }, { value: 'fill', label: 'One fill' }]}
                onChange={v => patch(x => { x.head.useFill = v === 'fill' })} />
              {d.head.useFill ? (
                <FillEditor k="hd" fill={d.head.fill} onChange={(f, key) => patch(x => { x.head.fill = f; x.head.visible = true }, key)} />
              ) : (
                <>
                  <div className="lab-row" style={{ alignItems: 'flex-start' }}>
                    <span className="lab-label">Square</span>
                    <div className="lab-cubes" role="group" aria-label="Choose a head square">
                      {HEAD.map((h, i) => (
                        <button
                          key={i}
                          type="button"
                          className="lab-cube"
                          style={{ left: `calc(${(h.x - 32.5) * 2.66}px * var(--cs, 1))`, top: `calc(${(h.y - 23) * 2.9}px * var(--cs, 1))`, background: d.head.cubes[i] }}
                          aria-pressed={cube === i}
                          aria-label={`Square ${i + 1}, row ${h.row + 1}: ${d.head.cubes[i]}`}
                          onClick={() => setCube(i)}
                        />
                      ))}
                    </div>
                  </div>
                  <ColorPick label={`Square ${cube + 1}`} value={d.head.cubes[cube]} onChange={c => patch(x => { x.head.cubes[cube] = c; x.head.visible = true }, `cube-${cube}`)} />
                  <div className="lab-row">
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => patch(x => { const c = x.head.cubes[cube]; x.head.cubes = x.head.cubes.map((_, i) => (HEAD[i].row === HEAD[cube].row ? c : x.head.cubes[i])) })}>Apply to row</button>
                    <button type="button" className="lab-btn lab-btn--sm" onClick={() => patch(x => { x.head.cubes = x.head.cubes.map(() => x.head.cubes[cube]) })}>Apply to all</button>
                  </div>
                </>
              )}
            </>
          )}
        </Section>
        </Group>

        <Group id="look" tab={tab}>
        <Section title="Look" aside={<button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => patch(x => { x.art = undefined; x.stuff = null })} disabled={!d.art && !d.look && !d.stuff}>All off</button>}>
          <p className="lab-note"><Zt>Every effect, on any colour: one for the background and one for each block, a motion and a finish for the whole K1N0.</Zt></p>
          <div className="tv-fx">
            <label className="tv-fx__row">
              <span><i style={{ background: d.bg.fill.a }} />Background</span>
              <select value={art.bg} onChange={e => setArt({ bg: Number(e.target.value) })}>
                {BG_FX.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
            </label>
            {[7, 0, 1, 2, 3, 4, 5, 6].map(i => (
              <label key={i} className="tv-fx__row">
                <span><i style={{ background: blockColour(i) }} />{i === 7 ? 'The X' : BLOCKS[i]}</span>
                <select value={art.fx[i] ?? 0} onChange={e => setBlockFx(i, Number(e.target.value))}>
                  {HEAD_FX.map((n, k) => <option key={n} value={k}>{n}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="tv-fx">
            <label className="tv-fx__row">
              <span>Motion</span>
              <select value={art.motion} onChange={e => setArt({ motion: Number(e.target.value) })}>
                {MOTIONS.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
            </label>
            <label className="tv-fx__row">
              <span>Finish</span>
              <select value={art.finish} onChange={e => setArt({ finish: Number(e.target.value) })}>
                {FINISHES.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
            </label>
            {!pixel && (
              <label className="tv-fx__row">
                <span>Material</span>
                <select value={d.stuff ?? ''} onChange={e => patch(x => { x.stuff = (e.target.value || null) as Stuff | null; if (x.stuff) x.view = '3d' })}>
                  <option value="">Clay</option>
                  {STUFFS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            )}
          </div>
          {d.stuff && <p className="lab-note">A material is for your own pictures, videos and models: solid, in 3D, every block in its own colour (bronze is one metal, dark or polished).{art.finish > 0 ? ' The finish goes over it: choose Clay there to see the material alone.' : ''}</p>}
          <Seg label="Speed" value={String(speed)} options={SPEEDS.map((n, i) => ({ value: String(i), label: n }))} onChange={v => patch(x => { x.anim.period = SPEED_PERIODS[Number(v)]; if (x.look) x.look.speed = Number(v) })} />
          <p className="lab-note">Recipes, extra loops and GIF or video export: <Link href="/animate">K Motion</Link>.</p>
        </Section>
        </Group>

        {/* the Lab's first effects: the Look above took their place; a design that still uses them shows them, to tune or clear */}
        {legacy && (
          <Group id="look" tab={tab}>
          <Section title="Older Lab effects" aside={<button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => patch(x => { x.fx = { ...x.fx, glow: 0, glitch: 0, pixel: 0, grain: 0, scan: 0, depth: 0 } })}>Clear</button>}>
            <p className="lab-note">This design was made with the Lab&apos;s first effects. They still work; the Look above has the same ideas.</p>
            <Range label="Neon glow" min={0} max={1} value={d.fx.glow} onChange={v => patch(x => { x.fx.glow = v }, 'fx-glow')} />
            <Range label="Glitch" min={0} max={1} value={d.fx.glitch} onChange={v => patch(x => { x.fx.glitch = v }, 'fx-glitch')} />
            <Range label="Pixelate" min={0} max={1} value={d.fx.pixel} onChange={v => patch(x => { x.fx.pixel = v }, 'fx-pixel')} />
            <Range label="Grain" min={0} max={1} value={d.fx.grain} onChange={v => patch(x => { x.fx.grain = v }, 'fx-grain')} />
            <Range label="Scanlines" min={0} max={1} value={d.fx.scan} onChange={v => patch(x => { x.fx.scan = v }, 'fx-scan')} />
            <Range label="Depth" min={0} max={1} value={d.fx.depth} onChange={v => patch(x => { x.fx.depth = v }, 'fx-depth')} />
          </Section>
          </Group>
        )}

        <Group id="presets" tab={tab}>
        <Section title="Presets">
          <div className="lab-presets">
            {PRESETS.map(p => (
              <button key={p.name} type="button" className="lab-preset" onClick={() => set(cloneDesign(p))} aria-label={`Load preset ${p.name}`}>
                <KThumb design={p} alt="" size={160} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </Section>
        </Group>

        {!pixel && (
          <Group id="save" tab={tab}>
          <Section title="3D print">
            <Range label="Size, mm" min={50} max={250} step={5} value={printed} format={String} onChange={setPrinted} />
            <div className="lab-row">
              <button type="button" className="lab-btn" onClick={() => print('stl')}>STL</button>
              <button type="button" className="lab-btn" onClick={() => print('3mf')}>3MF in colour</button>
            </div>
            <p className="lab-note"><Zt>{`K1N0 in one piece, ${printed} mm from the feet to the head, lying flat: no supports. STL is one colour, for any printer; 3MF keeps the colours of the blocks, for printers with more than one filament. CC0: print it, cast it, carve it.`}</Zt></p>
          </Section>
          </Group>
        )}

        <Group id="save" tab={tab}>
        <Section title="Save & export">
          <div className="lab-row">
            <label className="lab-label" htmlFor="ke-name">Name</label>
            <input id="ke-name" className="lab-input" style={{ flex: 1, width: 'auto' }} type="text" maxLength={60} value={d.name}
              onChange={e => patch(x => { x.name = e.target.value }, 'name')} />
          </div>
          <div className="lab-row">
            <label className="lab-label" htmlFor="ke-png">PNG size</label>
            <select id="ke-png" className="lab-select" value={pngSize} onChange={e => setPngSize(Number(e.target.value))}>
              {(small ? [1024, 2048] : [1024, 2048, 4096]).map(s => <option key={s} value={s}>{s} px</option>)}
            </select>
          </div>
          <div className="lab-row">
            <button type="button" className="lab-btn lab-btn--primary" onClick={() => run('PNG', () => exportPng(d, pngSize))}>PNG</button>
            <button type="button" className="lab-btn" onClick={() => run('GLB', () => exportGlb(d))} title="The 3D model, for AR and 3D apps">GLB 3D</button>
            <button type="button" className="lab-btn" onClick={() => run('SVG', () => exportSvg(d))} title="The flat vector version">SVG flat</button>
            <button type="button" className="lab-btn" onClick={() => run('JSON', () => exportJson(d))} title="Reload it later or share it">JSON</button>
            {!pixel && <button type="button" className="lab-btn" onClick={() => run('Copy of the remix link', async () => {
              const url = remixUrl(d)
              if (!url) throw new Error('This K1N0 does not fit in a link: share its JSON.')
              await navigator.clipboard.writeText(url).catch(() => { throw new Error('The link could not be copied in this browser.') })
            })} title="A link that opens this K1N0 for the next person to go on from">Remix link</button>}
            <button type="button" className="lab-btn lab-btn--ghost" onClick={() => file.current?.click()}>Import JSON</button>
            <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => onImport(e.target.files?.[0])} />
          </div>
          <p className="lab-status" aria-live="polite">{status}</p>
          {error && <p className="lab-error" role="alert">{error}</p>}
          <p className="lab-note">PNG follows the view (3D or flat). Your design is saved in this browser. Remix link opens this K1N0 in front of anyone, to go on from{d.img || d.seven?.on ? ', without your pictures and words' : ''}.</p>
          {!chain ? <SoonLine /> : <div className="mcheck" data-state="free">
            <p className="mcheck__title"><i aria-hidden="true" /><span>An open remix is yours to export, not to reveal</span></p>
            <p className="lab-note"><Zt>To reveal it as a K1N0, switch to K1N0 mode: your colours move to the nearest of the 16, the X and the other blocks turn black, the view stays. The look keeps the effects of the background and the three coloured blocks, the motion, the finish and the speed; Lab effects, loops and effects on the X and the black blocks are left out (Undo brings them back).</Zt></p>
            <button type="button" className="lab-btn lab-btn--primary" onClick={toMintMode}><span><Zt>Switch to K1N0 mode</Zt></span></button>
          </div>}
        </Section>
        </Group>
      </div>
    </div>
  )
}
