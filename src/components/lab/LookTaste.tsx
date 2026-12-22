'use client'
// /mine, before a wallet's K1N0 are listed: the original K1N0 in 3D wearing a few looks, so a holder sees
// what changes (the look) and what never does (the form and its colours).
import { useMemo, useState } from 'react'
import { dataHex, FINISHES, type Colours, type Look } from '@/lib/lab/onchain'
import K1N0Piece from './K1N0Piece'
import { Seg } from './controls'
import { Zt } from './Zt'

const ORIGINAL: Colours = [4, 2, 15, 15]
const finish = (n: string) => Math.max(0, FINISHES.indexOf(n))
const look = (o: Partial<Look>): Look => ({ fx: [0, 0, 0, 0], speed: 1, yaw: 0, pitch: 74, zoom: 100, ...o })
const LOOKS: { value: string; label: string; look: Look }[] = [
  { value: 'clay', label: 'Clay', look: look({}) },
  { value: 'glow', label: 'Glow', look: look({ fx: [0, 1, 2, 2] }) },
  { value: 'neon', label: 'Neon', look: look({ finish: finish('Neon') }) },
  { value: 'toon', label: 'Toon', look: look({ motion: 1, finish: finish('Toon') }) },
  { value: 'glass', label: 'Stained glass', look: look({ finish: finish('Stained glass'), motion: 3 }) },
]

export default function LookTaste() {
  const [on, setOn] = useState('clay')
  const data = useMemo(() => dataHex(ORIGINAL, (LOOKS.find(l => l.value === on) ?? LOOKS[0]).look, 1, ''), [on])
  return (
    <section className="hv-taste" aria-label="The original K1N0 and some of its looks">
      <div className="lab-stage">
        <K1N0Piece data={data} label="The original K1N0 in 3D: drag to turn it" />
      </div>
      <Seg label="Look" value={on} options={LOOKS} onChange={setOn} />
      <p className="lab-note"><Zt>One K1N0, many looks: its form and its colours stay, the rest keeps changing.</Zt></p>
    </section>
  )
}
