import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { SvgSuite } from '@/components/lab/SvgSuite'
import './svg.css'

export const metadata: Metadata = labMeta('SVG Suite', 'Render, clean and download SVG. Optimise K1N0 or your own file and grab the base K1N0 files.', '/svg', 'svg')

export default function Page() {
  return <SvgSuite />
}
