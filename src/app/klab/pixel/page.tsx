import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import PixelForge from '@/components/lab/PixelForge'
import './pixel.css'

export const metadata: Metadata = labMeta('Pixel Forge', 'Pixel art around K1N0: pencil, fill and mirror, then PNG, SVG or JSON. K1N0 itself stays as it is.', '/pixel', 'pixel')

export default function PixelPage() {
  return <PixelForge />
}
