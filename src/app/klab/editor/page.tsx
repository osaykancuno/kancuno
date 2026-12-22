import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import KEditor from '@/components/lab/KEditor'
import './editor.css'

export const metadata: Metadata = labMeta('K Editor', 'Remix K1N0, the open CC0 character of THE K.LAB: any colour on any block, gradients and patterns, and every effect of the on-chain NFT (13 backgrounds, an effect per block, a motion and 16 finishes). Undo, redo, export PNG, GLB, SVG and JSON, in the browser.', '/editor', 'editor')

export default function EditorPage() {
  return <KEditor />
}
