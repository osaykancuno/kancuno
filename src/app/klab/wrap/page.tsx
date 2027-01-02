import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import ImageWrap from '@/components/lab/ImageWrap'
import './wrap.css'

export const metadata: Metadata = labMeta('Image Wrap', 'Your work and K1N0. Put a photograph whole behind it, untouched and as large as it came; dress its X and four blocks in one picture, five, or a short video, while its three colours stay; or write a word on each of its seven blocks. It stays in your browser.', '/wrap', 'wrap')

export default function WrapPage() {
  return <ImageWrap />
}
