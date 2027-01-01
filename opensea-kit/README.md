# OpenSea · THE K.LAB

Everything for the collection page. Images in this folder: `logo.png` (Logo, 350×350, made at 2×: THE K.LAB's mark on its black, not the K4NCUN0 logo), `banner.gif` (Banner, 1400×350, animated: a wall of K1N0 that keep changing, the mark fixed in the middle; `banner.png` is the still version, made at 2×), `featured.png` (Featured image, 600×400, made at 2×). The tiles show K1N0 as the contract draws them. Rebuild with `python scripts/opensea-kit.py`.

## Collection settings

- **Name:** THE K.LAB
- **URL slug:** `k1n0` (live: opensea.io/collection/k1n0)
- **Category:** Art
- **Links:** Website `https://k1n0.art` · X `https://x.com/OsayKancuno`
- **Creator earnings:** your choice (the contract's own royalty is 0% until you set it with `setRoyalty`)
- **Display theme:** Contained (the pieces are square)
- **Explicit content:** off
- **Traits:** keep them as they come from the contract. Colours and Looks are numbers; the rest are text. Suggested order on the page: Background, Centre, Front left, Front right, then the effects, Motion, Finish, Speed, Colours, Looks. From update 6 (KLabRenderer4, look traits out of rarity): Background, Centre, Front left, Front right, Head, Number, Revealed, Colours, Looks.

## Description (OpenSea, markdown)

**One symbol, infinite variations.** K1N0 is an open character with no owner: take it, remix it, make it yours.

K1N0 in clay-like 3D: seven blocks for a head over an X. The X and four blocks of the head start black; the other four colours are its own: the background, the centre block and the two front blocks. 16 colours in the palette, and **every combination exists only once.** You pick its number, from 2 to 8,362, or press Random. #0 and #1 are the genesis of K1N0, minted by the artist.

**Born from a K1N0 Pass.** Every K1N0 is revealed from a K1N0 Pass: the holder designs it in THE K.LAB (k1n0.art/reveal) and the pass becomes it, in one transaction.

**The look is alive.** The four colours are fixed forever; the art keeps moving. Whoever holds a K1N0 gives each of its colours an effect (glow, pulse, blink, float, shimmer, neon, metal, glitch; the background has its own), a motion and a finish for the whole K1N0 made only of its own colours, the speed and the 3D view. Each change costs only gas, and every look stays on-chain with who set it and when. A holder can also let it echo up to three collections they carry: each lights a block of the head. When a K1N0 changes hands, its story goes on with the next holder.

**CC0.** K1N0 is public domain (https://creativecommons.org/publicdomain/zero/1.0/): use it, remix it, build on it, commercial work included.

**Fully on-chain on Ethereum.** The contract draws the image in 3D and an interactive 3D piece you can turn right here: drag it, scroll to zoom. No IPFS, no server.

Design yours in THE K.LAB, no wallet needed, and wear it next to your PFP: k1n0.art

## Short texts

- **Tagline (≤ 80):** One symbol. Infinite variations. Four colours, a living look.
- **Short description (≤ 160):** 8,361 K1N0 to reveal in 3D, fully on-chain. Four colours that are yours alone, and a look you keep changing for the gas only. CC0, for everyone.

## Launch post (X)

The K1N0 Pass is live.

A pass is for one thing: to reveal a K1N0. Get it on OpenSea, design your K1N0 in THE K.LAB with four colours nobody else has, press Reveal. The pass is used up; the K1N0 is yours to keep, and it opens the rest.

8,361 passes · 0.0024 ETH · fully on-chain
k1n0.art/reveal

## Thread (X)

1/ K1N0 is an open character with no owner, CC0: seven blocks for a head over an X, in clay-like 3D. In THE K.LAB anyone makes their own, no wallet needed. As a K1N0 the X and four blocks start black, and it takes four colours of its own: background, centre, two front blocks.

2/ It starts as a K1N0 Pass on OpenSea. In the Lab you log in, design it and press Reveal: the pass becomes your K1N0, gas only. Every combination of the four colours exists once: when it is yours, nobody can have it again. You also pick your number from 2 to 8,362. The number of the pass means nothing.

3/ The look is alive. Glow, pulse, float, neon, metal… one effect per colour; a motion and a finish for the whole K1N0, from neon and toon to pixel, pop art, riso and stained glass, all in its own colours; plus speed and 3D view. Gas only, as often as you like, every look on-chain with your name. Or let it echo three collections you carry. When it changes hands, the story goes on.

4/ A K1N0 opens a side of the Lab that is only for the people who hold one, and a place for your own art in KULTURA, a room everyone can visit: k1n0.art/kultura

5/ Nothing sits off-chain: the contract draws the 3D image and the interactive piece you turn on OpenSea. No IPFS, no server. Pass 0.0024 ETH. k1n0.art

## Notes for collectors (FAQ, optional)

- **Before buying,** check the token page (k1n0.art/token?id=…): its looks are listed with dates. A holder can change the look until the sale; the colours never change.
- **Holders:** log in at the top of k1n0.art (Rabby, MetaMask, any installed wallet or WalletConnect): a K1N0 opens the whole on-chain side of the Lab, and your pieces are at k1n0.art/mine. A K1N0 Pass opens only the reveal, at k1n0.art/reveal, where the questions about the pass are answered. The page of each K1N0 is for everyone to look at.
- **What a holder can change:** the look (an effect per colour, a motion, a finish, speed, 3D view), an Ekho included (k1n0.art/ekho), and, from update 6, K PAINT: the black base painted with ink and the three block colours (the background never changes). The image and the 3D piece here always show the latest look; OpenSea refreshes on its own (the contract signals every change, EIP-4906). A holder can also let an app set looks for them (looks only, never transfers); a marketplace approved to sell a K1N0 cannot touch its look.
- **What can evolve, and what never will:** the number, the four colours, every look already set and the cap (#0 to #8,362: the two genesis pieces, #0 and #1, and 8,361 from passes) are permanent. The artist can add new effects and new artwork through a new renderer until it is locked, and new ways to mint the remaining numbers through public extensions (same rules: unique colours, same cap). Every such change is an on-chain event.
- **Busy moments:** the number and the colours are public while a reveal waits. If someone takes them first, the reveal simply fails: the pass stays yours (only gas is spent). A private RPC such as Flashbots Protect avoids that.

## K1N0 Pass drop (OpenSea Studio)

Set up by the artist in OpenSea Studio (Create a Drop, ERC-721). Price 0.0024 ETH, at most 8,361 passes (the K1N0 numbers still open), date to be announced. Every pass shows the same art: `pass.gif` (900×900, 4.2 MB, a 15 s loop of twelve K1N0 variations drawn by the contract's own 3D piece: colours, effects, motions and finishes, no text); `pass.png` is a still for places that take no GIF. Rebuild with `scripts/pass-gif.cjs`.

- **Name:** K1N0 Pass
- **Description:**

  **A pass for one thing: to reveal a K1N0.** Mint it here, then go to k1n0.art/reveal and log in with the wallet that holds it. Design your K1N0: four colours nobody else has, a look, its number from 2 to 8,362 and a title. Press Reveal. One transaction, gas only, and the pass becomes your K1N0, fully on-chain on Ethereum.

  **Every pass is the same, and its number means nothing:** you choose the number of your K1N0. The pass is used up by the reveal. The K1N0 is yours to keep: its look changes whenever you like, and it opens the side of THE K.LAB that is for the people who hold one.

  The pass comes first; the reveal opens later, for everyone at the same moment (the date is on k1n0.art/reveal). A pass never expires. Every combination of colours exists once, and numbers and colours go to whoever reveals first. K1N0 is CC0.

- **Phases:** the pass is sold first, in phases not decided yet; the reveal opens later, for everyone at the same moment. When they are, write them here, in OpenSea Studio and in `src/lib/lab/launch.ts`: the site and llms.txt then say them by themselves.
- **Creator earnings on the pass:** 5%, on resales only. If they are enforced, OpenSea sets a transfer validator. With some of its settings a smart contract wallet (Safe, Coinbase Smart Wallet) cannot send its pass, so it cannot reveal. Check it on the real contract before the sale opens.
- **After the drop exists:** its contract address and the drop page go in `src/lib/lab/chain/config.ts` (PASS_DEPLOYED), and the redeem contract (KLabPassRedeem) is deployed with the pass address and the agent adapter, and approved as a KLab extension.

## To add when the reveal opens (agents)

Every K1N0 revealed from a pass is also an agent NFT. Add this to the collection description the day the reveal opens, not before:

**Born an agent.** The reveal registers each K1N0 as an agent on Ethereum (ERC-8004), with a character read from its colours and its look, and opens its own wallet (ERC-6551). Both follow the K1N0: whoever holds it controls them. Before buying, do not count on what is in a wallet: its holder can empty it until the sale.
