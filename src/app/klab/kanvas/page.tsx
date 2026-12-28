import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import KCanvas from '@/components/lab/KCanvas'
import './kanvas.css'

export const metadata: Metadata = labMeta('Kanvas', `Paint on K1N0 in 3D: its black base turns white and becomes your canvas. Turn it, zoom in and paint right on the clay, with pressure-sensitive brushes, layers, symmetry and pattern fills. In your browser, no wallet needed.`, '/kanvas', 'kanvas')

export default function KanvasPage() {
  return <KCanvas />
}
