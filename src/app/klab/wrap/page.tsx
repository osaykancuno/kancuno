import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import ImageWrap from '@/components/lab/ImageWrap'
import './wrap.css'

export const metadata: Metadata = labMeta('Image Wrap', 'Dress the black base of K1N0 in your picture: the X and the black blocks, while its colours stay. Print it across or on every block, frame it, map it to the Lab colours. Stays in your browser.', '/wrap')

export default function WrapPage() {
  return <ImageWrap />
}
