'use client'
// Image Wrap and K Motion: the background K1N0 stands on. The design is shared by every tool, so it arrives here as the
// last one left it, perhaps with a pattern or an effect. One choice only: a colour, and the background is that colour and
// nothing else. With a photograph behind K1N0 there is none to choose.
import { roomOf, withArt } from '@/lib/lab/design'
import { useLab } from '@/lib/lab/store'
import { ColorPick, Section } from './controls'

export default function GroundPanel() {
  const { design: d, set } = useLab()
  const paint = (a: string) => set(x => {
    const y = withArt(x, art => { art.bg = 0 })
    return { ...y, bg: { ...y.bg, visible: true, fill: { kind: 'solid', a } }, anim: { ...y.anim, loops: y.anim.loops.filter(l => l !== 'rain' && l !== 'scan') } }
  }, 'ground')
  if (roomOf(d) && d.form !== 'pixel') return null // Pixel Forge draws on the plain one
  return <Section title="Background"><ColorPick label="Colour" value={d.bg.fill.a} onChange={paint} /></Section>
}
