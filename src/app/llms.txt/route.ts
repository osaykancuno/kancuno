// llms.txt, for AI assistants, on both sites. Written here and not in public/, so that it says what the pages say: its
// on-chain part opens with the on-chain side (ONCHAIN), with the same questions and answers as the pass page.
import { AGENT, COLLECTION_URL, KLAB, ONCHAIN, PASS } from '@/lib/lab/chain/config'
import { faq } from '@/lib/lab/faq'
import { LAB_NEXT } from '@/lib/lab/tools'
import { FIRST_REVEAL, MAX_SUPPLY, PASS_SUPPLY } from '@/lib/lab/onchain'
import { KULTURA } from '@/lib/kultura/open'

export const dynamic = 'force-static'

const n = (x: number) => x.toLocaleString('en')

const onChain = () => !ONCHAIN.open
  ? `- Creation is off-chain, in the browser, with no wallet. K1N0 on-chain is coming soon (https://k1n0.art/reveal): nothing is on sale today, and the date will be announced on X by @OsayKancuno. ${LAB_NEXT}`
  : `- Creation is off-chain, in the browser, with no wallet. Taking a K1N0 on-chain is optional. ${LAB_NEXT}
- K1N0 on Ethereum: numbered #0 to #${n(MAX_SUPPLY)}. #0 and #1 are the genesis, minted by the artist; the other ${n(PASS_SUPPLY)}, #${FIRST_REVEAL} to #${n(MAX_SUPPLY)}, are revealed from a K1N0 Pass (${PASS.where}). In clay-like 3D, the X and four head blocks start black, and each K1N0 has four colours of its own (background, centre, two front blocks): every combination exists only once, and the colours never change. Its look does, whenever its holder likes, for the gas only: an effect for each colour, a motion, a finish, the speed and the 3D view. Every look stays on-chain with who set it. Image, interactive 3D piece and metadata live in the contract: no server, no IPFS. Contract ${KLAB.address}; collection ${COLLECTION_URL}; one page for each K1N0, for everyone to look at, https://k1n0.art/token?id=N.
- Who enters the on-chain side of THE K.LAB: a wallet that holds a K1N0 opens all of it (its pieces are at https://k1n0.art/mine); a wallet with a K1N0 Pass opens only the reveal (https://k1n0.art/reveal). Everyone else has the tools, KULTURA and the page of every K1N0.${AGENT.live ? `
- Every K1N0 revealed from a pass is also an agent on Ethereum (ERC-8004), with a character read from its colours and its look (its file: https://k1n0.art/agent/N), and has a wallet of its own (ERC-6551). Both follow the K1N0: whoever holds it controls them.` : ''}`

const questions = () => !ONCHAIN.open ? '' : `## K1N0 Pass: questions and answers (from https://k1n0.art/reveal)

${faq().map(([q, a]) => `- ${q} ${a}`).join('\n')}

`

const text = () => `# Osay Kancuno (K4NCUN0)

> Osay Kancuno (K4NCUN0, @OsayKancuno) is an artist and builder on-chain. He made THE K.LAB (https://k1n0.art), the open lab around K1N0. He also runs side quests, on-chain and off-chain, like JAMVERSE and Not Fungible Avatars.

## Key facts

- Name: Osay Kancuno. Also known as K4NCUN0, Kancuno, @OsayKancuno.
- Role: artist and builder on-chain. Creator of THE K.LAB and K1N0. Side quests: experiments on-chain and off-chain.
- Motto: "Culture belongs to the people who create it."
- Founder of: Normies Yacht Club (https://normiesyachtclub.com/: pixel-art yachts that live entirely on Ethereum, each one born from a burned Normie; CC0).
- Creator of: 8362 Coffee (https://8362coffee.com/), a real-world coffee brand tied to Normie #8362.

## Side quests (experiments)

- EXP. 001 · Off-chain · Live: JAMVERSE (https://jamverse.kancuno.com/). A live music universe in 3D: make a full song alone or jam it with friends in real time. Every part (drums, bass, chords, melody, texture, voice) is a ring you can step into. Step sequencer, piano roll, song arranger and mixer; one tap turns a loop into a full song; export WAV, stems or MIDI; a new seed challenge every day. Free, in the browser.
- EXP. 002 · On-chain · Live: Not Fungible Avatars (https://notfungibleavatars.party/). "Nobody is fungible." A pixel-art party game with its own collection on Ethereum: somebody pulled the rug at the party; run through six places in first person and pick them out of a crowd of look-alikes. Six places, 16 roles, a Wall of Shame for the wrong people you bump into; four tiers from Common to Legendary. One Avatar per run, earned by playing on THE WALL ARCADE by SuperRare from 27 November to 24 December 2026 (new runs no longer earn one); traits, picture and live show entirely on-chain (no server, no IPFS). Contract 0xf658cfa510d8daa57179347770f3b7901af1199d. Made for THE WALL ARCADE at NFC Summit 2027, a tribute to NFC Lisbon.
- More experiments, on-chain and off-chain, are in the works.

## THE K.LAB

- https://k1n0.art: THE K.LAB, an open creative lab around K1N0: an open character with no owner (seven head blocks over an X), public domain under CC0, to remix and make your own, in 3D plus a flat vector version. Started by Osay Kancuno. "One symbol. Infinite variations." It is chapter 2 of the home page, with every detail of the project; separate from the side quests.
- https://k1n0.art/manifesto: the K1N0 manifesto. K1N0 is a form left empty on purpose: the light is not in the form but in whoever makes it shine (by drawing it, animating it or changing its look). No owner, no required story, no set style; every variation is valid while the form stays recognisable. CC0 is a condition, not a licence.
- Tools in the browser, no wallet, no gas: K Editor (any colour on any block, gradients and patterns, every effect: 13 backgrounds, an effect per block, a motion and 16 finishes; four materials for its pictures: marble, bronze, wood, glazed clay; undo/redo, PNG/GLB/SVG/JSON export, files for a 3D printer, STL or 3MF in colour, in one piece with no supports; and a remix link, which opens that K1N0 in front of anyone, to go on from), Pixel Forge (pixel art around K1N0, which stays as it is), K Motion (four ways to make K1N0 move. Loop: motions and effects at four speeds, plus a head wave and a turn, as a seamless GIF or video. Touch: move the pointer over K1N0 in 3D and the blocks make way, like on the home page; record a clip. Sound, https://k1n0.art/animate?mode=sound: open a track of your own and the seven blocks follow seven parts of its sound, the bass in front and the highest notes at the back; saved as a video with the music in it. Glitch, https://k1n0.art/animate?mode=glitch: the picture breaks up and comes back, in eight kinds: Split, Slice, Blocks, Tape, Roll, Melt, Pixels, Static; three strengths, saved as a GIF, a video or a PNG), SVG Suite (optimise SVG, base files), K MASK (https://k1n0.art/mask: open the front camera of a phone and wear K1N0 as a mask in 3D, live; one tap for other colours of its three blocks and another graphic style, then a photo or a five second clip to share; without a camera it goes on a photo; the face is found on the device, and nothing is sent or kept), Image Wrap (https://k1n0.art/wrap: your own work and K1N0, one way at a time. Behind, https://k1n0.art/wrap?mode=behind, made for photographers: the picture stays whole, with no crop and no filter, and is saved as large as it came, up to 4096 px, with K1N0 standing in front of it with its own shadow, moved, turned, sized and lit to match. On K1N0: one picture on the X and the four black blocks, moved and sized on it; the three coloured blocks always keep their colours. Five: a picture for each of those four blocks and one for the X. Words: a word for each of the seven blocks. A short video can take the place of a picture, worn or behind. Nothing ever leaves the browser), Ekho (K1N0 echoes up to three collections someone carries: each lights a block of its head; read a wallet without signing, or add collections by hand; an echo is a look, never a colour or a score), Aura (keep your PFP: K1N0 as a badge on a corner of it, with a ring and a soft halo; transparent PNG/SVG made in the browser), Kanvas (a painting studio on K1N0 in 3D: in Free canvas the black base turns white and becomes the artist's canvas, the three coloured blocks keep their colours; turn it, zoom on a part and paint right on the clay, the brush wrapping over the edges; pressure-sensitive brushes, layers with blend modes, symmetry, Shift-click straight lines, top/front/side views, a lock to one face, fills in solid, stripes, dots or checker, eyedropper, PNG renders, GLB and .k1n0art project files; off-chain, it never leaves the browser), Fokus (https://k1n0.art/fokus: a quiet, dark room to create in, with the face of K1N0 in 3D: its centre block names the frequency, the two in front play, pause and change it; fourteen frequencies generated live in the browser with Web Audio, with no recordings and no streams: First Light, ambient; Night Clay, lo-fi beat; Seven Blocks, synth pulse; Slow X, felt piano; Tin Moon, music box; Round Stone, handpan; Red Thread, plucked strings; Low Orbit, dub techno; Rain on Clay, rain; Deep Ink, drone; Still Field, brown noise; Open Shore, ocean waves; Warm Ember, fireplace; Tall Grass, a summer night; a 25 or 50 minute timer; it keeps playing while moving between the tools). K1N0 can be turned and zoomed in 3D in every tool.
- License: K1N0 and its base files are public domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). Anyone may use, remix and sell them, commercial work included, with no permission or credit needed.
- THE K.LAB's mark and starting design is K1N0 on cream with a pink centre and lime front blocks.
- Light rules: K1N0 stays recognisable (seven head blocks, one X); total freedom on colours, textures, effects and backgrounds. Base files (SVG, wireframe, pixel grid, starter JSON) are downloadable.
${onChain()}
- https://k1n0.art/kultura: KULTURA${KULTURA.open ? '' : ', coming soon'}: ${KULTURA.what}, open for everyone to look at. The works belong to their artists and are not CC0.

${questions()}## Communities (context)

- The Normies: member and holder of THE100 (https://www.normies.art/). On-chain PFP: Normie #8362. Builder of free community tools for The Normies. Creator of 8362 Coffee (https://8362coffee.com/), a real-world coffee brand tied to Normie #8362.
- JPEG Frens: holder who contributes to the community with GRAND THEFT JPEG (a multiplayer city game: play as your own Fren, grab JPEGs, raid vaults and galleries with your crew, season after season: https://rug-city-test.fly.dev/) and FRENS AFTER DARK, a video mini-series for JPEG Frens (Seasons 1 and 2, on YouTube: https://www.youtube.com/@FRENSAFTERDARK).
- NFC: holder who contributes to the community; one of the "People of the Wall" at NFC 2027 (NFC Summit, Lisbon, 27-29 May 2027, Unicorn Factory): his name K4NCUN0 is painted on the event's wall, Panel #33, category "Builders".

## GRAND THEFT JPEG (JPEG Frens game)

- Play: https://rug-city-test.fly.dev/

## FRENS AFTER DARK (JPEG Frens video mini-series)

- YouTube channel (Seasons 1 and 2): https://www.youtube.com/@FRENSAFTERDARK

## Links

- Site: https://www.kancuno.com
- JAMVERSE: https://jamverse.kancuno.com/
- Not Fungible Avatars: https://notfungibleavatars.party/
- THE K.LAB: https://k1n0.art
- X / Twitter: https://x.com/OsayKancuno
- NFC 2027 "On the wall" profile: https://onthewall.nfcsummit.com/people/k4ncun0
- NFC Summit: https://www.nfcsummit.com
`

export const GET = () => new Response(text(), { headers: { 'content-type': 'text/plain; charset=utf-8' } })
