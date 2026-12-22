// All copy and links for the site, in one place. Facts here must stay
// consistent with layout.tsx (metadata + JSON-LD), page.tsx and public/llms.txt.

export const LINKS = {
  x: 'https://x.com/OsayKancuno',
  normies: 'https://www.normies.art/',
  yachtClub: 'https://normiesyachtclub.com/',
  coffee: 'https://8362coffee.com/',
  lab: 'https://k1n0.art',
  nfcWall: 'https://onthewall.nfcsummit.com/people/k4ncun0',
  nfcSummit: 'https://www.nfcsummit.com',
  jamverse: 'https://jamverse.kancuno.com/',
  notFungibleAvatars: 'https://notfungibleavatars.party/',
}

// Order matters: Osay first (THE K.LAB, his own side quests), then the work he does for communities
// Chapter 2 is THE K.LAB: every detail of the project lives there (hero button and header pill lead to it)
export const CHAPTER_LABELS = ['Intro', 'THE K.LAB', 'Side quests', 'Community work', 'Contact'] as const

// About Kancuno: opened from the Contact chapter. 8362 Coffee lives in the Normies tab only.
export const PROFILE = {
  handle: '@osaykancuno',
  tagline: 'On-chain work → off-chain experiences',
  // First person, only facts already on the site (user chose "story + what I do", 2026-12-21)
  story: 'I am Italian, an artist and builder on-chain. I started as a holder and stayed as a builder. I have been part of The Normies since day 1, making tools, games and videos for the communities I belong to. Now I build my own world too: THE K.LAB, K1N0 and a long series of side quests.',
  motto: 'Culture belongs to the people who create it.',
  doing: [
    { verb: 'I create', text: 'Art and characters on-chain, like K1N0: an open character anyone can make their own.' },
    { verb: 'I build', text: 'Tools, games and videos for the communities I belong to, free to use.' },
    { verb: 'I connect', text: 'The digital world with the real one, bringing what lives on-chain off-chain: 8362 Coffee, and my name painted on the wall at NFC Summit 2027.' },
  ],
  tags: ['Artist', 'Builder on-chain', 'K4NCUN0'],
}

// ── THE K.LAB (k1n0.art): chapter 2 and its drawer ─────────────────────────
export const KLAB = {
  tagline: 'One symbol. Infinite variations.',
  lead: 'An open creative lab around K1N0, an open character with no owner. Create, remix and animate your own K1N0 in the browser, no wallet needed.',
  character: 'Seven head blocks over an X. K1N0 and its base files are public domain under CC0 1.0: anyone may use, remix and sell them, with no permission or credit needed.',
  // {where} is filled from PASS.where, so the copy follows the pass by itself
  collection: '8,361 K1N0 fully on-chain on Ethereum, to reveal in the Lab from a K1N0 Pass {where}. #0 and #1 are the genesis, already minted. Each has four colours of its own that never change, and a look its holder keeps changing for the gas only, kept on-chain with its story.',
  // until the on-chain side opens (ONCHAIN in lib/lab/chain/config.ts)
  soon: 'K1N0 on-chain is coming soon. The date will be announced on X.',
  // Rows on the card, each a door into the Lab
  rows: [
    // No collection row until the K1N0 Pass is live (user, 2026-12-21)
    { name: 'K1N0', type: 'Open character · CC0', url: 'https://k1n0.art' },
    { name: 'The manifesto', type: 'Read it', url: 'https://k1n0.art/manifesto' },
    { name: 'The tools', type: 'In the browser', url: 'https://k1n0.art/editor' },
  ],
  links: [
    { label: 'The manifesto', url: 'https://k1n0.art/manifesto' },
    { label: 'Contract on Etherscan', url: 'https://etherscan.io/address/0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f' },
  ],
}

export interface Work {
  name: string
  type: string
  community?: string // the community a work is made for (shown in the Communities chapter)
  status?: string
  desc: string
  url: string
  cta: string
  extra?: { label: string; url: string }[] // further links shown in the drawer
}

// ── Experiments: Osay's own series, on-chain and off-chain ────────────────
export const EXPERIMENTS_LEAD = 'A long series of experiments, on-chain and off-chain. Two are live, more are on the way.'

export interface Experiment {
  code: string
  name: string
  short?: string // name on the series track, when the full one is too long for a pill
  kind: 'Off-chain' | 'On-chain'
  status: string
  tagline: string
  desc: string // the card shows the tagline and the first sentence
  features: string[]
  url: string
  cta: string
  // focus = CSS object-position of the 6:1 banner crop on the card
  image: { src: string; width: number; height: number; alt: string; focus?: string }
  extra?: { label: string; url: string }[] // further links shown in the drawer
  // A mint with an opening and a closing time (ISO, UTC): MintWindow picks the label for "now"
  mint?: { opens: string; closes: string; label: Record<'soon' | 'open' | 'closed', string> }
}

// The card features EXPERIMENTS[0] (JAMVERSE leads); the series track lists every one in order
export const EXPERIMENTS: Experiment[] = [
  {
    code: 'EXP. 001',
    name: 'JAMVERSE',
    kind: 'Off-chain',
    status: 'Live',
    tagline: 'Jam together in space.',
    desc: 'A live music universe in 3D. Make a full song alone or jam it with friends: every part (drums, bass, chords, melody, texture, voice) is a ring you can step into.',
    features: [
      'The space reacts: harmony builds calm structures, clashes glitch until you resolve them.',
      'Jam live with pads, keys or a MIDI keyboard, friends join from a link in real time.',
      'A real studio: step sequencer, piano roll, song arranger and mixer.',
      'One tap turns a loop into a song, from intro to drop to outro.',
      'Export WAV, stems or MIDI, and play a new seed challenge every day.',
    ],
    url: LINKS.jamverse,
    cta: 'Enter JAMVERSE',
    image: { src: '/experiments/jamverse.png', width: 1200, height: 630, alt: 'JAMVERSE: jam together in space' },
  },
  {
    code: 'EXP. 002',
    name: 'NOT FUNGIBLE AVATARS',
    short: 'Not Fungible',
    kind: 'On-chain',
    status: 'Live',
    tagline: 'Nobody is fungible.',
    desc: 'A pixel-art party game with its own collection on Ethereum. Somebody pulled the rug at the party: run through six places in first person, pick them out of a crowd of look-alikes and mint the one you caught.',
    features: [
      'Six places and 16 roles: bump into the wrong people and they end up on the Wall of Shame.',
      'The rooftop chase at the end is the person you mint, with its role, look, moment, expression, item and tier.',
      'Four tiers, from Common to Legendary: Legendary needs all six levels with a full phone bar.',
      'Traits, picture and live show are entirely on-chain, with no server and no IPFS behind them.',
      'Up to 10,000 Avatars, one per run on THE WALL ARCADE by SuperRare, after a 30-second trial run.',
      'Made for THE WALL ARCADE at NFC Summit 2027, a tribute to NFC Lisbon.',
    ],
    url: LINKS.notFungibleAvatars,
    cta: 'Join the party',
    image: { src: '/experiments/notfungibleavatars.png', width: 1200, height: 630, alt: 'Not Fungible Avatars: pixel people at a party in Lisbon, each one different', focus: '50% 18%' },
    extra: [
      { label: 'How to mint', url: 'https://notfungibleavatars.party/mint/' },
      { label: 'Contract on Etherscan', url: 'https://etherscan.io/address/0xf658cfa510d8daa57179347770f3b7901af1199d' },
    ],
    // Opens Friday 27 November, 4 pm in Lisbon (WET = UTC in winter); closes at the end of 24 December, Lisbon time
    mint: {
      opens: '2026-11-27T16:00:00Z',
      closes: '2026-12-25T00:00:00Z',
      label: {
        soon: 'Mint opens Fri 27 Nov · 4 pm Lisbon · until 24 Dec',
        open: 'Mint open · closes 24 Dec',
        closed: 'Mint closed on 24 Dec',
      },
    },
  },
]

// Placeholders for the series: shown as upcoming slots, never with invented names
export const EXPERIMENT_SLOTS = 3

// Work made for the communities Osay belongs to
export const WORKS: Work[] = [
  {
    name: 'GRAND THEFT JPEG',
    type: 'Game',
    community: 'JPEG Frens',
    status: 'Early access',
    desc: 'A multiplayer city game for the JPEG Frens community. Play as your own Fren: walk or drive through the city, grab JPEGs, raid vaults and galleries with your crew, season after season.',
    url: 'https://rug-city-test.fly.dev/',
    cta: 'Play',
  },
  {
    name: 'Frens After Dark',
    type: 'Video series',
    community: 'JPEG Frens',
    status: 'Seasons 1–2',
    desc: 'A video mini-series for the JPEG Frens community, on its own YouTube channel. Two seasons so far.',
    url: 'https://www.youtube.com/@FRENSAFTERDARK',
    cta: 'Watch on YouTube',
  },
  {
    name: 'We Are All Normies',
    type: 'Tribute',
    community: 'The Normies',
    status: 'Live',
    desc: 'A tribute NFT collection celebrating The Normies community. A collaborative 69x69 canvas.',
    url: 'https://opensea.io/collection/we-are-all-normies',
    cta: 'View on OpenSea',
  },
  {
    name: 'Normies Yacht Club',
    type: 'On-chain collection',
    community: 'The Normies',
    status: 'Founder',
    desc: 'Pixel-art yachts that live entirely on Ethereum, each one born from a burned Normie. A fleet with an end, to sail in a 3D marina. CC0.',
    url: LINKS.yachtClub,
    cta: 'Visit the club',
  },
]

// NFC Summit 2027 (Lisbon): holder and community contributor, one of the People of the Wall (not a patron)
export const ON_THE_WALL = {
  short: 'On the wall at NFC Summit 2027',
  text: 'Holder and community contributor at NFC: one of the People of the Wall at NFC Summit 2027 (Lisbon, 27–29 May 2027, Unicorn Factory). K4NCUN0 is painted on the event’s wall: Panel #33, category Builders.',
  cta: 'See the panel',
  url: LINKS.nfcWall,
}

export const NORMIE_TOOLS: Work[] = [
  { name: 'Normies University', type: 'Agent academy', url: 'https://normie-university.vercel.app/', cta: 'Open', desc: 'Enroll your Normie as a learning agent: buy skill modules in USDC and earn on-chain soulbound credentials that build a composable reputation other protocols can read.' },
  { name: 'Air Normies', type: 'Gesture suite', url: 'https://air-normies.netlify.app/', cta: 'Open', desc: 'Touchless app suite: point and pinch with your fingers to control Normies tools — no keyboard, no mouse.' },
  { name: 'The Normies City', type: '3D cityscape', url: 'https://the-normies-city.vercel.app/', cta: 'Open', desc: 'Every Normie is a building in a 3D city — orbit from above, fly through, or drop into street view and walk.' },
  { name: 'Normie Sticker', type: 'AR studio', url: 'https://normie-sticker.vercel.app', cta: 'Open', desc: 'See your Normie in AR through your camera, pose it in the real world and export stickers or animated GIFs to share.' },
  { name: 'Video Normifier', type: 'Video → pixel', url: 'http://video-normifier.vercel.app', cta: 'Open', desc: 'Upload a clip or record from your camera and turn it into pixel art. Pick aspect ratio, color mode, resolution and frame rate, then download.' },
  { name: 'Super Normie', type: 'Platformer', url: 'http://super-normie-production.up.railway.app', cta: 'Open', desc: 'Run, jump and stomp enemies in a community platformer. Daily challenges, multiplayer mode and a global leaderboard.' },
  { name: 'NormieMap', type: '3D globe + chat', url: 'http://normie-map-production.up.railway.app', cta: 'Open', desc: 'Pin your Normie on a 3D globe as resident or traveler, link your X, chat in Normchat and watch the worldwide holder heatmap.' },
  { name: 'Normsky', type: 'Street art frames', url: 'http://normski-generator.vercel.app', cta: 'Open', desc: 'Type a Token ID and frame your Normie on a concrete, brick or plaster wall. Export still images or animated GIFs at any resolution.' },
]

export const MY_NORMIE = 'Normie #8362, my on-chain PFP: fully on-chain and customized.'

// ── Community work: one tab per community, in the Communities chapter and drawer ──
export type CommunityId = 'jpegfrens' | 'normies'

export interface Community {
  id: CommunityId
  name: string
  role: string // Osay's place in the community, one or two sentences
  works: Work[]
  link?: { label: string; url: string; sub: string; cta: string } // a key link next to the works (card button + drawer feature)
}

const featureFirst = (works: Work[], names: string[]) => [
  ...names.map(n => works.find(w => w.name === n)).filter((w): w is Work => !!w),
  ...works.filter(w => !names.includes(w.name)),
]

// The card shows the first CARD_WORKS of each community; the drawer lists them all
export const CARD_WORKS = 2

export const COMMUNITIES: Community[] = [
  {
    id: 'jpegfrens',
    name: 'JPEG Frens',
    role: 'Holder, contributing to the community with a game and a video series.',
    works: WORKS.filter(w => w.community === 'JPEG Frens'),
  },
  {
    id: 'normies',
    name: 'The Normies',
    role: 'THE100 member and holder, part of the community since day 1. I build free tools for the community.',
    // Air Normies and Normies Yacht Club lead (shown on the card), then the rest
    works: featureFirst([...WORKS.filter(w => w.community === 'The Normies'), ...NORMIE_TOOLS], ['Air Normies', 'Normies Yacht Club']),
    // 8362 Coffee: the real-world brand of Normie #8362 (always "creator", never "founder")
    link: { label: '8362 Coffee', url: LINKS.coffee, sub: 'A real-world coffee brand tied to Normie #8362, created by K4NCUN0.', cta: 'Visit 8362 Coffee' },
  },
]

export const COMMUNITY_WORK_COUNT = COMMUNITIES.reduce((n, c) => n + c.works.length, 0)
