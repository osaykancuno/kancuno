import type { Metadata } from 'next'
import { labMeta } from '@/lib/lab/meta'
import { KULTURA } from '@/lib/kultura/open'
import { storeReady } from '@/lib/kultura/server/store'
import { linkName } from '@/lib/kultura/server/kin'
import { wall } from '@/lib/kultura/server/works'
import { KPAINT } from '@/lib/lab/chain'
import { cardPath } from '@/lib/lab/meta'
import { picture } from '@/lib/kultura/types'
import KulturaSoon from '@/components/lab/kultura/KulturaSoon'
import KulturaView from '@/components/lab/kultura/KulturaView'
import './kultura.css'

// k1n0.art/kultura?w=… is the link of one work: shared, it shows that work and its artist. Taken down, or sold
// with the K1N0, the link shows the room again. ?k=12 is a K1N0 and ?s=3 a skin.
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  if (!KULTURA.open) return labMeta('KULTURA · Coming soon', 'A room in 3D for the art of the people who hold a K1N0: up to three works for each artist, shown together and opened where the artist keeps them. Coming soon to THE K.LAB.', '/kultura', 'kultura')
  const { w, k, s } = await searchParams
  const room = { alternates: { canonical: '/kultura' } }
  if (typeof k === 'string' && /^\d{1,4}$/.test(k)) {
    const title = await linkName('k' + Number(k)).catch(() => null), name = `K1N0 #${Number(k)}`
    if (title !== null) return { ...labMeta(`${name} · KULTURA`, `${name}${title ? `, “${title}”` : ''}: see it in KULTURA, with every K1N0 someone has brought to light.`, `/kultura?k=${Number(k)}`, { url: cardPath(Number(k)), width: 1200, height: 630, alt: name }), ...room }
  }
  if (typeof s === 'string' && /^[1-9]\d{0,5}$/.test(s)) {
    const name = await linkName('s' + s).catch(() => null)
    if (name) return { ...labMeta(`${name} · KULTURA`, `${name}, a skin for K1N0: it takes the colours of the K1N0 that wears it. Try it on in KULTURA.`, `/kultura?s=${s}`, 'kultura'), ...room }
  }
  const work = typeof w === 'string' && /^[0-9a-f]{32}$/.test(w) && storeReady() ? (await wall().catch(() => [])).find(x => x.id === w) : undefined
  if (!work) return labMeta('KULTURA', `A room in 3D for every K1N0 someone has brought to light, ${KPAINT.live ? 'the skins artists draw for them ' : ''}and the art of the people who hold one. Open to everyone.`, '/kultura', 'kultura')
  const name = `${work.title}, by ${work.artist.name}`
  // the room is the page search engines keep; the link of a work is for sharing
  return { ...labMeta(`${name} · KULTURA`, `${name}. See it in KULTURA, the room for the art of the people who hold a K1N0, and open it on ${work.platform}.`, `/kultura?w=${work.id}`, { url: picture(work.id, 'l'), width: work.w, height: work.h, alt: name }), alternates: { canonical: '/kultura' } }
}

export default function KulturaPage() {
  return KULTURA.open ? <KulturaView /> : <KulturaSoon />
}
