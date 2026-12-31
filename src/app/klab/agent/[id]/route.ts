// k1n0.art/agent/N: the public file of K1N0 #N as an agent (ERC-8004 registration file), the address its
// agent points to on-chain. Built from the contracts at each reading: a new look shows here by itself.
import { agentFileUrl, agentOf, AGENT, dataOf, isArtist, isMinted, KLAB, KPAINT, ownerOf, listSkins, paintOf, type SkinInfo, walletOf, wornSkin } from '@/lib/lab/chain'
import { decodeData, K1N0, MAX_SUPPLY, NAMES, SLOTS } from '@/lib/lab/onchain'
import { personaOf } from '@/lib/lab/persona'

const json = (body: unknown, status: number, cache: string) => new Response(JSON.stringify(body, null, 2), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' },
})

// an answer kept half a minute at the edge: asking for a thousand missing agents reads the chain no more than once each
const MISSING = 'public, max-age=0, s-maxage=30'
// the list of every skin, read once every few minutes: it is the same for all the agents
let skins: { at: number; list: Promise<SkinInfo[]> } | null = null
const everySkin = () => {
  if (!skins || Date.now() - skins.at > 300_000) { const mine = (skins = { at: Date.now(), list: listSkins() }); mine.list.catch(() => { if (skins === mine) skins = null }) }
  return skins.list
}
const artistPage = (a: string) => `https://k1n0.art/artist?a=${a}`
/** Its K PAINT and, when its holder is one of THE K.LAB's artists, their skins. Extras: if they cannot be
 *  read, the file goes out without them. */
async function artOf(id: number) {
  if (!KPAINT.live) return { words: '' }
  const [paint, artist] = await Promise.all([
    paintOf(id).catch(() => null),
    ownerOf(id).then(async o => ((await isArtist(o)) ? { address: o, page: artistPage(o), skins: (await everySkin()).filter(s => s.finished && s.artist.toLowerCase() === o.toLowerCase()).map(s => s.name) } : undefined)).catch(() => undefined),
  ])
  if (!paint) return { words: '', artist }
  const skin = paint.skin ? await wornSkin(id, paint.skin).catch(() => null) : null
  if (!skin) return { words: paint.skin ? '' : 'its own hand-painted K PAINT', wearing: paint.skin ? undefined : { paintedBy: paint.by }, artist }
  return {
    words: `the skin "${skin.name}"`,
    wearing: { skin: skin.name, artist: skin.artist, artistPage: artistPage(skin.artist), ...(skin.editions ? { edition: `${skin.edition} of ${skin.editions}` } : {}) },
    artist,
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id
  const id = /^\d{1,4}$/.test(raw) ? Number(raw) : -1
  if (!AGENT.live || id < 0 || id > MAX_SUPPLY) return json({ error: 'No such agent.' }, 404, MISSING)
  // one address for one agent (the one written on-chain): a query string would go round the edge's copy
  if (new URL(req.url).search) return new Response(null, { status: 308, headers: { location: `/agent/${id}`, 'cache-control': 'public, max-age=86400' } })
  try {
    if (!(await isMinted(id))) return json({ error: `K1N0 #${id} does not exist yet.` }, 404, MISSING)
    const [hex, agentId, wallet, art] = await Promise.all([dataOf(id), agentOf(id), walletOf(id), artOf(id)])
    if (agentId === null) return json({ error: `K1N0 #${id} is not an agent yet.` }, 404, MISSING)
    const { colours, look, title } = decodeData(hex)
    const p = personaOf(id, colours, look, title, art.words)
    const chain = `eip155:${KLAB.chainId}`
    return json({
      type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
      name: p.name,
      description: `${p.backstory} An agent of THE K.LAB: a character with its own wallet, controlled by whoever holds the K1N0. It does nothing on its own: no one runs it unless its holder does.`,
      image: `${agentFileUrl(id)}/image`,
      external_url: `https://k1n0.art/token?id=${id}`,
      services: [
        { name: 'web', endpoint: `https://k1n0.art/token?id=${id}` },
        { name: 'agentWallet', endpoint: `${chain}:${wallet}` },
      ],
      x402Support: false,
      active: true,
      registrations: [{ agentId, agentRegistry: `${chain}:${AGENT.registry}` }],
      nft: { chain, contract: KLAB.address, tokenId: String(id), colours: Object.fromEntries(colours.map((c, i) => [SLOTS[i], { name: NAMES[c], hex: K1N0[c] }])) },
      wearing: art.wearing,
      holderIsArtist: art.artist,
      tagline: p.tagline,
      backstory: p.backstory,
      greeting: p.greeting,
      personalityTraits: p.personalityTraits,
      communicationStyle: p.communicationStyle,
      systemPrompt: p.systemPrompt,
      license: 'CC0-1.0',
    }, 200, 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400')
  } catch {
    return json({ error: 'Ethereum could not be read right now. Try again in a minute.' }, 503, 'no-store')
  }
}
