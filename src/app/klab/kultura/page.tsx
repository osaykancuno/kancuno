import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { KULTURA } from '@/lib/kultura/open'
import { storeReady } from '@/lib/kultura/server/store'
import { wall } from '@/lib/kultura/server/works'
import { picture } from '@/lib/kultura/types'
import KulturaSoon from '@/components/lab/kultura/KulturaSoon'
import KulturaView from '@/components/lab/kultura/KulturaView'
import './kultura.css'

// k1n0.art/kultura?w=… is the link of one work: shared, it shows that work and its artist. Taken down, or sold
// with the K1N0, the link shows the room again.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ w?: string | string[] }> }): Promise<Metadata> {
  if (!KULTURA.open) return labMeta('KULTURA · Coming soon', 'A room in 3D for the art of the people who hold a K1N0: up to three works for each artist, shown together and opened where the artist keeps them. Coming soon to THE K.LAB.', '/kultura', 'kultura')
  const { w } = await searchParams
  const work = typeof w === 'string' && /^[0-9a-f]{32}$/.test(w) && storeReady() ? (await wall().catch(() => [])).find(x => x.id === w) : undefined
  if (!work) return labMeta('KULTURA', 'A room in 3D for the art of the people who hold a K1N0: up to three works for each artist, every one with the link to where it lives. Open to everyone.', '/kultura', 'kultura')
  const name = `${work.title}, by ${work.artist.name}`
  // the room is the page search engines keep; the link of a work is for sharing
  return { ...labMeta(`${name} · KULTURA`, `${name}. See it in KULTURA, the room for the art of the people who hold a K1N0, and open it on ${work.platform}.`, `/kultura?w=${work.id}`, { url: picture(work.id, 'l'), width: work.w, height: work.h, alt: name }), alternates: { canonical: '/kultura' } }
}

export default function KulturaPage() {
  return KULTURA.open ? <KulturaView /> : <KulturaSoon />
}
