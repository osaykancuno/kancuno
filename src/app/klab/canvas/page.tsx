import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { ONCHAIN } from '@/lib/lab/chain'
import KCanvas from '@/components/lab/KCanvas'
import './canvas.css'

export const metadata: Metadata = labMeta('K Canvas', `Paint on K1N0 in 3D: its black base turns white and becomes your canvas${ONCHAIN.open ? ', or paint your K1N0: it starts black and takes the three colours of its blocks' : ''}. Turn it, zoom on a part and paint right on the clay, with pressure-sensitive brushes, layers, blend modes, symmetry, straight lines, top, front and side views, a lock to one face, pattern fills and a pixel grid. In your browser, off-chain.`, '/canvas', 'canvas')

export default function CanvasPage() {
  return <KCanvas />
}
