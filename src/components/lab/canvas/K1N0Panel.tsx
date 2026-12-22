'use client'
// K Canvas: which K1N0 is painted (K PAINT), or the background and block colours (the free canvas).
import Link from 'next/link'
import { Zt } from '../Zt'
import { Section } from '../controls'
import { K1N0 } from '@/lib/lab/onchain'
import { HEX, type Source } from './shared'

export function PickK1N0({ designSource, held, src, setSource, account }: {
  designSource: Source; held: Source[] | null; src: Source; setSource: (s: Source | null) => void; account: string | null
}) {
  return (
    <Section title="K1N0">
      <p className="lab-note">The K1N0 you paint: ink and the colours of its three blocks are the ones you paint with.</p>
      <div className="kc-sources" role="radiogroup" aria-label="K1N0 to paint">
        {[designSource, ...(held ?? [])].map(o => (
          <button key={o.id ?? 'design'} type="button" role="radio" aria-checked={src.id === o.id} className="kc-source" onClick={() => setSource(o.id === null ? null : o)}>
            <span className="kc-source__sw">{o.colours.map((c, i) => <i key={i} style={{ background: K1N0[c] }} />)}</span>
            <Zt>{o.label}</Zt>
          </button>
        ))}
      </div>
      {!account && <p className="lab-note">Log in (top bar) to paint one of your K1N0.</p>}
      {account && held === null && <p className="lab-note">Looking for your K1N0…</p>}
      {account && held?.length === 0 && <p className="lab-note"><Zt>No K1N0 in this wallet yet: paint your design, and reveal it later.</Zt></p>}
      <p className="lab-note">Change your design&apos;s colours in the <Link href="/editor">K Editor</Link>.</p>
    </Section>
  )
}

export function FreeColours({ freeBg, pickBg, colours, setBlock }: {
  freeBg: string; pickBg: (c: string) => void; colours: string[]; setBlock: (cube: number, colour: string) => void
}) {
  return (
    <Section title="K1N0">
      <p className="lab-note">The background and the three coloured blocks, in any colour. The blocks keep their colours on your artwork and follow your K1N0 in the Lab:</p>
      <div className="kc-blocks kc-blocks--four">
        {/* the background first, the same kind of picker as the blocks (user, 2026-12-21: one row) */}
        <label className="kc-block">
          <input type="color" value={freeBg || '#fbc500'} aria-label="Background colour, any colour" onChange={e => pickBg(e.target.value)} />
          <span className="lab-label">Background</span>
        </label>
        {([[3, 'Centre'], [5, 'Front left'], [6, 'Front right']] as const).map(([i, label]) => (
          <label key={i} className="kc-block">
            <input type="color" value={HEX.test(colours[i]) ? colours[i] : '#0f0d0a'} aria-label={`${label} block colour`} onChange={e => setBlock(i, e.target.value)} />
            <span className="lab-label">{label}</span>
          </label>
        ))}
      </div>
      {freeBg && <div className="lab-row"><button type="button" className="lab-btn lab-btn--sm" onClick={() => pickBg('')}>Default background</button></div>}
      <p className="lab-note">The background shows here while you paint (PNG pictures stay transparent), never on-chain. The blocks can be set in the <Link href="/editor">K Editor</Link> too.</p>
    </Section>
  )
}
