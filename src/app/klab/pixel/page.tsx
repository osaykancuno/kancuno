import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import PixelForge from '@/components/lab/PixelForge'
import './pixel.css'

export const metadata: Metadata = labMeta('Pixel Forge', 'Draw K1N0 pixel by pixel. A pixel editor with mirror, fill, limited palette and PNG, SVG and JSON export.', '/pixel', 'pixel')

export default function PixelPage() {
  return <PixelForge />
}
