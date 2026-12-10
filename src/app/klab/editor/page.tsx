import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import KEditor from '@/components/lab/KEditor'

export const metadata: Metadata = labMeta('K Editor', 'Remix K1N0, the open CC0 character of THE K.LAB: colours, gradients, patterns, neon, glitch and pixel effects. Undo, redo, export PNG, GLB, SVG and JSON, in the browser.', '/editor')

export default function EditorPage() {
  return <KEditor />
}
