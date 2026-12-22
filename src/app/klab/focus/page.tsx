import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import FocusView from '@/components/lab/FocusView'
import './focus.css'

export const metadata: Metadata = labMeta('Focus', 'A quiet, dark room to make things in, with the face of K1N0: fourteen frequencies made live in your browser, from lo-fi, piano and handpan to rain, waves and a fireplace, a timer, and a few words to keep you company.', '/focus', 'focus')

export default function FocusPage() {
  return <FocusView />
}
