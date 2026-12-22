'use client'
// K Canvas: the colours. The free canvas takes any; K PAINT only ink and the K1N0's three block colours.
import { Zt } from '../Zt'
import { Section } from '../controls'
import ColorWheel from '../ColorWheel'
import { K1N0_PALETTE } from '@/lib/lab/base'
import { SLOT_NAMES } from '@/lib/lab/paint/onchain'

interface Props { colour: string; setColour: (c: string) => void; remember: (c: string) => void }

export function BlockColours({ colour, setColour, remember, palette, whose }: Props & { palette: string[]; whose: string }) {
  return (
    <Section title="Colour">
      <p className="lab-note"><Zt>{`Only ${whose}'s three block colours, and ink: its background stays as it was revealed. On-chain each colour is a slot, so the paint always shows in the K1N0's own colours.`}</Zt></p>
      <div className="kc-slots" role="radiogroup" aria-label="Paint colour">
        {/* each colour once: blocks that share a colour give one paint colour (as a merge adds only new ones) */}
        {palette.map((c, i) => palette.indexOf(c) !== i ? null : (
          <button key={i} type="button" role="radio" aria-checked={colour === c} className="kc-slot" onClick={() => { setColour(c); remember(c) }}>
            <i style={{ background: c }} /><span>{palette.map((x, k) => (x === c ? SLOT_NAMES[k] : '')).filter(Boolean).join(' · ')}</span>
          </button>
        ))}
      </div>
      <p className="lab-note">X swaps the two colours, D resets them. The eyedropper (I) snaps to the nearest of these.</p>
    </Section>
  )
}

export function AnyColour({ colour, setColour, remember, recent }: Props & { recent: string[] }) {
  return (
    <Section title="Colour">
      <ColorWheel value={colour} onChange={setColour} />
      <span className="lab-label">K1N0 palette</span>
      <div className="kc-swatches">
        {[...K1N0_PALETTE, '#ffffff'].map(c => (
          <button key={c} type="button" className="kc-sw" style={{ background: c }} aria-label={`Use ${c}`} aria-pressed={colour === c} onClick={() => { setColour(c); remember(c) }} />
        ))}
      </div>
      {recent.length > 0 && (
        <>
          <span className="lab-label">Recent</span>
          <div className="kc-swatches">
            {recent.map(c => <button key={c} type="button" className="kc-sw" style={{ background: c }} aria-label={`Use ${c}`} aria-pressed={colour === c} onClick={() => setColour(c)} />)}
          </div>
        </>
      )}
      <p className="lab-note">The eyedropper (I) picks any colour on K1N0, its coloured blocks too. X swaps the two colours, D resets them.</p>
    </Section>
  )
}
