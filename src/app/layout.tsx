import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { Archivo, JetBrains_Mono } from 'next/font/google'
import { KULTURA } from '@/lib/kultura/open'
import { ONCHAIN, PASS } from '@/lib/lab/chain'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

// Archivo (variable width + weight) for the editorial display type, JetBrains Mono for labels
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jbmono', display: 'swap', adjustFontFallback: false }) // its fallback is in globals.css

const SITE = 'https://www.kancuno.com'
const LAB = 'https://k1n0.art' // THE K.LAB's own domain since 2026-12-10
// Share link and search copy are about Osay only: no community names here
// (communities stay as context in the chapters, JSON-LD nodes and llms.txt).
const TITLE = 'KANCUNO - Artist & Builder'
const SHARE_DESCRIPTION =
  'Osay Kancuno (K4NCUN0) is an artist and builder on-chain. ' +
  'THE K.LAB: one symbol, infinite variations, with K1N0 on Ethereum.'
const DESCRIPTION =
  'Osay Kancuno (K4NCUN0, @OsayKancuno) is an artist and builder on-chain. ' +
  `He made THE K.LAB, an open lab around K1N0, an open CC0 character anyone can remix${ONCHAIN.open ? ', with 8,361 K1N0 to reveal fully on-chain on Ethereum from an optional K1N0 Pass' : '; K1N0 on-chain is coming soon'}. ` +
  'Also side quests like JAMVERSE, a live music universe in 3D, and Not Fungible Avatars, a pixel-art party game with an on-chain collection, plus games, tools and video for the communities he belongs to.'
const IMAGE_ALT = 'Osay Kancuno (K4NCUN0), artist and builder on-chain, with the K4NCUN0 logo'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: 'Osay Kancuno',
  manifest: '/kancuno.webmanifest',
  authors: [{ name: 'Osay Kancuno', url: SITE }],
  creator: 'Osay Kancuno',
  keywords: [
    'Osay Kancuno', 'K4NCUN0', 'Kancuno', '@OsayKancuno',
    'artist on-chain', 'on-chain artist', 'on-chain builder', 'on-chain art', 'pixel art',
    'Not Fungible Avatars', 'Nobody is fungible', 'pixel-art party game', 'JAMVERSE', 'on-chain experiments', 'off-chain experiments', '3D music studio', 'jam online with friends',
    'THE K.LAB', 'K1N0', 'K1N0 NFT', 'on-chain NFT', 'K1N0 remix', 'pixel art editor', 'CC0 character', 'creative framework',
    // secondary context
    'Normies Yacht Club', '8362 Coffee', 'The Normies', 'THE100', 'Normie #8362',
    'JPEG Frens', 'GRAND THEFT JPEG', 'FRENS AFTER DARK', 'NFC Summit', 'NFC 2027', 'NFC Summit Lisbon', 'On the Wall',
  ],
  alternates: { canonical: '/' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  openGraph: {
    type: 'profile',
    url: SITE,
    siteName: 'Osay Kancuno',
    title: TITLE,
    description: SHARE_DESCRIPTION,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: IMAGE_ALT }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@OsayKancuno',
    creator: '@OsayKancuno',
    title: TITLE,
    description: SHARE_DESCRIPTION,
    images: [{ url: '/og.png', alt: IMAGE_ALT }],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#fbc500',
}

// Structured data so search engines and AI assistants read the key facts directly.
const PERSON_ID = `${SITE}/#person`
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': PERSON_ID,
      name: 'Osay Kancuno',
      alternateName: ['K4NCUN0', 'Kancuno', '@OsayKancuno', 'osaykancuno'],
      url: SITE,
      image: `${SITE}/kancuno-logo.png`,
      jobTitle: 'Artist and builder on-chain',
      description: DESCRIPTION,
      memberOf: [
        {
          '@type': 'Organization',
          name: 'THE100 (The Normies)',
          description: 'THE100 group of The Normies community. Osay Kancuno is a member and holder.',
          parentOrganization: { '@type': 'Organization', name: 'The Normies', url: 'https://www.normies.art/' },
        },
        { '@id': `${SITE}/#jpegfrens` },
      ],
      brand: { '@id': `${SITE}/#8362coffee` },
      knowsAbout: ['On-chain art', 'Pixel art', 'On-chain building', 'Web3 community tools', 'Interactive 3D experiences'],
      sameAs: ['https://x.com/OsayKancuno', 'https://onthewall.nfcsummit.com/people/k4ncun0'],
      subjectOf: {
        '@type': 'WebPage',
        name: 'K4NCUN0 · People of the wall, NFC Summit 2027 (Lisbon)',
        url: 'https://onthewall.nfcsummit.com/people/k4ncun0',
      },
    },
    {
      '@type': 'VideoGame',
      '@id': `${SITE}/#notfungibleavatars`,
      name: 'Not Fungible Avatars',
      alternateName: 'Side quest 002',
      url: 'https://notfungibleavatars.party/',
      description:
        'Nobody is fungible. A pixel-art party game with its own collection on Ethereum: run through six places in first person ' +
        'and pick the one who pulled the rug out of a crowd of look-alikes. One Avatar per run, earned by playing on THE WALL ARCADE by SuperRare from 27 November to 24 December 2026; ' +
        'traits, picture and live show are entirely on-chain. Made for THE WALL ARCADE at NFC Summit 2027, a tribute to NFC Lisbon. ' +
        'A side quest by Osay Kancuno, from a series of on-chain and off-chain experiments.',
      genre: ['Party game', 'Pixel art'],
      gamePlatform: 'Web browser',
      applicationCategory: 'GameApplication',
      operatingSystem: 'Web browser',
      image: 'https://notfungibleavatars.party/assets/og-1200x630.png',
      author: { '@id': PERSON_ID },
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE}/#jamverse`,
      name: 'JAMVERSE',
      alternateName: 'Side quest 001',
      url: 'https://jamverse.kancuno.com/',
      description:
        'A live music universe in 3D: make a full song alone or jam it with friends in real time. ' +
        'Step sequencer, piano roll, arranger and mixer; export WAV, stems or MIDI. Free, in the browser. ' +
        'A side quest by Osay Kancuno, from a series of on-chain and off-chain experiments.',
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Web browser',
      isAccessibleForFree: true,
      image: 'https://jamverse.kancuno.com/og-image.png',
      author: { '@id': PERSON_ID },
    },
    {
      '@type': 'WebApplication',
      '@id': `${LAB}/#app`,
      name: 'THE K.LAB',
      url: LAB,
      description:
        'K1N0 is an open character with no owner, public domain under CC0. One symbol, infinite variations: browser tools to create, remix and animate your own K1N0, ' +
        'in 3D: K Editor, Pixel Forge, K Motion (loops and glitches saved as a GIF or a video, blocks that make way for a finger or dance to the visitor\'s own track), SVG Suite, K MASK (K1N0 worn on the face through the front camera, live, on the visitor\'s own device), Image Wrap (the visitor\'s photograph, video or words on K1N0, or whole behind it), Ekho (K1N0 echoes up to three collections you carry), Aura (K1N0 as a badge next to your PFP), Kanvas (paint right on K1N0 in 3D) and Fokus (a quiet room with fourteen frequencies made live in the browser). Creation is off-chain, no wallet needed. ' +
        `KULTURA (${LAB}/kultura${KULTURA.open ? '' : ', coming soon'}) is its ${KULTURA.what.slice(2)}, open for everyone to look at. ` +
        (!ONCHAIN.open ? 'K1N0 on-chain is coming soon.' : `Optional K1N0 Pass (${PASS.where}), revealed in the Lab: ` +
        '8,361 K1N0 (#2 to #8,362) fully on-chain on Ethereum, four colours of your own that never change and a look you keep changing, kept on-chain with its story. #0 and #1 are the genesis, minted by the artist.'),
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Web browser',
      isAccessibleForFree: true,
      image: `${LAB}/klab/og/lab.jpg`,
      author: { '@id': PERSON_ID },
    },
    {
      '@type': 'CreativeWork',
      '@id': `${LAB}/#k1n0`,
      name: 'K1N0',
      url: LAB,
      description: 'An open character with no owner: seven head blocks over an X. K1N0 and its base files are public domain under CC0 1.0.',
      license: 'https://creativecommons.org/publicdomain/zero/1.0/',
      creator: { '@id': PERSON_ID },
      sameAs: ['https://opensea.io/collection/k1n0', 'https://etherscan.io/address/0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'],
    },
    {
      '@type': 'Organization',
      name: 'Normies Yacht Club',
      url: 'https://normiesyachtclub.com/',
      description: 'Pixel-art yachts that live entirely on Ethereum, each one born from a burned Normie, in a fleet with an end. CC0.',
      founder: { '@id': PERSON_ID },
    },
    {
      '@type': 'Brand',
      '@id': `${SITE}/#8362coffee`,
      name: '8362 Coffee',
      url: 'https://8362coffee.com/',
      description: 'A real-world coffee brand tied to Normie #8362, created by Osay Kancuno.',
    },
    {
      '@type': 'Organization',
      '@id': `${SITE}/#jpegfrens`,
      name: 'JPEG Frens',
      description: 'NFT community. Osay Kancuno is a holder who contributes to the community with GRAND THEFT JPEG and FRENS AFTER DARK.',
    },
    {
      '@type': 'VideoGame',
      '@id': `${SITE}/#grand-theft-jpeg`,
      name: 'GRAND THEFT JPEG',
      description: 'Multiplayer city game for the JPEG Frens NFT community: play as your own Fren, grab JPEGs and raid vaults and galleries with your crew, season after season.',
      url: 'https://rug-city-test.fly.dev/',
      author: { '@id': PERSON_ID },
      about: { '@id': `${SITE}/#jpegfrens` },
      gamePlatform: 'Web browser',
    },
    {
      '@type': 'CreativeWorkSeries',
      '@id': `${SITE}/#frens-after-dark`,
      name: 'FRENS AFTER DARK',
      description: 'Video mini-series for the JPEG Frens NFT community, on its own YouTube channel. Seasons 1 and 2.',
      url: 'https://www.youtube.com/@FRENSAFTERDARK',
      sameAs: ['https://www.youtube.com/@FRENSAFTERDARK'],
      creator: { '@id': PERSON_ID },
      about: { '@id': `${SITE}/#jpegfrens` },
      inLanguage: 'en',
    },
    {
      '@type': 'ProfilePage',
      '@id': `${SITE}/#profile`,
      url: SITE,
      name: TITLE,
      mainEntity: { '@id': PERSON_ID },
    },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable}`}>
      <head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      </head>
      <body>
        {children}
        <Analytics />
        {/* the id must not be "clarity": an element id becomes window.clarity, the tag then skips
            defining its queue and Clarity fails with "a[c] is not a function" */}
        {/* kancuno.com only, never on THE K.LAB (k1n0.art, /klab): its pages sign transactions (mint, reveal, paint,
            skins, withdraw) and a third-party script there could read wallet addresses or alter the buttons; a
            client-side navigation keeps a script loaded on the landing page (security review, 2026-12-21).
            Consent is always denied: no cookies, nobody is followed from a page to the next */}
        <Script id="ms-clarity-tag" strategy="afterInteractive">{`
          (function(c,l,a,r,i,t,y){
            var h=l.location.hostname,p=l.location.pathname;if(h==='k1n0.art'||h.slice(-9)==='.k1n0.art'||p==='/klab'||p.indexOf('/klab/')===0||/^\\/(editor|pixel|animate|svg|mask|wrap|echo|ekho|aura|canvas|kanvas|manifesto|mine|reveal|token|artist|focus|fokus|kultura)\\b/.test(p))return;
            c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
            c[a]('consentv2',{ad_Storage:'denied',analytics_Storage:'denied'});
            t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
            y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "wf04ptva0z");
        `}</Script>
      </body>
    </html>
  )
}
