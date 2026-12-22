'use client'
// /reveal: the visitor's own design from the Lab, asleep. The whole K1N0 waits in the dark until they
// switch on a light; then it shows exactly as its NFT would, with its own look. Only light: the piece is
// the contract's own viewer, untouched.
import { useMemo, useState } from 'react'
import { useLab } from '@/lib/lab/store'
import { cleanName, coloursFromDesign, dataHex, fixColours, isDefaultName, lookFromDesign } from '@/lib/lab/onchain'
import K1N0Piece from './K1N0Piece'
import { Zt } from './Zt'

export default function K1N0Asleep() {
  const { design: d } = useLab()
  const [lit, setLit] = useState(false)
  const data = useMemo(() => dataHex(fixColours(coloursFromDesign(d).colours), lookFromDesign(d), 1, cleanName(isDefaultName(d.name) ? '' : d.name)), [d])
  return (
    <section className="rv-sleep" data-lit={lit || undefined} aria-label="Your design, waiting for a light">
      <div className="lab-stage">
        <K1N0Piece data={data} label={lit ? 'Your design in 3D, as its NFT would show it: drag to turn it' : 'Your design in 3D, asleep in the dark'} />
      </div>
      <div className="rv-sleep__bar">
        <p className="lab-note"><Zt>{lit ? 'Your design, awake. This is the K1N0 a pass becomes.' : 'Your design from the Lab, asleep.'}</Zt></p>
        <button type="button" className="lab-btn" aria-pressed={lit} onClick={() => setLit(l => !l)}>Light</button>
      </div>
    </section>
  )
}
