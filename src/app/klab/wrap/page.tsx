import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import ImageWrap from '@/components/lab/ImageWrap'
import './wrap.css'

export const metadata: Metadata = labMeta('Image Wrap', 'Dress the whole K1N0 in your picture: the X and every block of the head. Print it across or on every block, frame it, map it to the Lab colours. Stays in your browser.', '/wrap', 'wrap')

export default function WrapPage() {
  return <ImageWrap />
}
