// k1n0.art/agent/N: the public file of K1N0 #N as an agent (ERC-8004 registration file), the address its
// agent points to on-chain. Built from the contracts at each reading: a new look shows here by itself.
import { agentFileUrl, agentOf, AGENT, dataOf, isMinted, KLAB, walletOf } from '@/lib/lab/chain'
import { decodeData, K1N0, MAX_SUPPLY, NAMES, SLOTS } from '@/lib/lab/onchain'
import { personaOf } from '@/lib/lab/persona'

const json = (body: unknown, status: number, cache: string) => new Response(JSON.stringify(body, null, 2), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' },
})

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id
  const id = /^\d{1,4}$/.test(raw) ? Number(raw) : -1
  if (!AGENT.live || id < 0 || id > MAX_SUPPLY) return json({ error: 'No such agent.' }, 404, 'no-store')
  try {
    if (!(await isMinted(id))) return json({ error: `K1N0 #${id} does not exist yet.` }, 404, 'no-store')
    const [hex, agentId, wallet] = await Promise.all([dataOf(id), agentOf(id), walletOf(id)])
    if (agentId === null) return json({ error: `K1N0 #${id} is not an agent yet.` }, 404, 'no-store')
    const { colours, look, title } = decodeData(hex)
    const p = personaOf(id, colours, look, title)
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
