# THE K.LAB · K1N0 contracts

The K1N0 collection on Ethereum: 8,363 K1N0, #0 to #8362 (#0 and #1 are the genesis, minted by the artist; the other 8,361 are revealed from passes), each with a combination of four colours that exists only once.

## What is in use

Every deployed address and its verification is in `deploy/verify/MAINNET.txt`. The superseded sources stay where they are: Etherscan's verified files name these paths, and the owner can switch back to an earlier renderer.

| Status | Sources |
|---|---|
| **In use** on Ethereum | `KLab`, `KLabRenderer3`, `KLabArt3D` (with `KLabArtBg`), `KLabFaces`, `KLabViewer2` |
| **Pending**, not deployed yet | update 6: `KLabRenderer4`, `KLabArt3D2`, `KLabViewer3`, `KLabPaint`, `KLabPaintArt`; the pass: `KLabPassRedeem` |
| **Superseded**, still deployed | `KLabRenderer`, `KLabRenderer2`, `KLabViewer` |
| Used once | `KLabDeployer` |
| **Retired** | `v1/` |
| Tests only | `src/mocks/` |

## Contracts

- `src/KLab.sol`: the ERC-721 **THE K.LAB** (symbol `K1N0`). #0 is the K4NCUN0 logo, minted to the owner in the constructor; then at most 8,362 tokens, #1 to #8362, 0.0024 ETH each (owner can change). The minter picks the number (`mint(colours, title, look, id)`; `usedMap()` and `isAvailable()` let the site offer Random). A K1N0 is the clay K: the X and four head blocks always black, four colours of its own (`bytes4`: background, centre, front left, front right) from the 16-colour `PALETTE`; background never black, coloured blocks never the background. **Each combination can be minted once** (`coloursTaken`). The colours are written once at mint and never change. The holder changes only the **look** (`setLook`, gas only): an effect per colour, speed, 3D view; every look is kept with who set it and when (`looksCount`, `lookAt`), emits `MetadataUpdate` (EIP-4906) so marketplaces show it, and the story goes on with the next holder. A holder may let an app set looks for them (`setLookOperator`, looks only); transfer approvals give no look rights. The mint is closed at deploy (`setMintOpen`). Owner: price, withdraw, royalties (EIP-2981, 0 by default, max 10%), site URL, renderer (until `lockRenderer`), two-step ownership (`transferOwnership` + `acceptOwnership`).
- **Built to evolve** without touching what is minted: which looks exist is decided by the renderer (`validLook`), so a new renderer can bring new effects (it must be a contract that accepts the default look); owner-approved **extensions** (`setExtension`, public `ExtensionSet` events) can mint the remaining numbers under their own rules (`extensionMint`: allowlists, claims, other sales; same cap and unique colours) and ask marketplaces to refresh (`refreshMetadata`). `lockExtensions` stops new extensions for good (removing one stays possible). Permanent: number, colours, looks already set, 8,362 cap.
- `src/KLabRenderer2.sol` (2026-11-19): the same renderer with the words aligned (K1N0 as an open character with no owner, CC0. Same `KLabArt3D` and `KLabViewer`, so the art, the 3D piece and the traits are unchanged (`test/renderer2.test.cjs`). `scripts/renderer2-fork-check.cjs` rehearses it on a mainnet fork (`FORK_URL=… npx hardhat run …`).
- `src/KLabRenderer3.sol` (in use since 2026-12-10, now **update 5** at `0x6b1a187d848b9794f5be5b8b99ac40d2c8654d56`; every deployed version is in `deploy/verify/MAINNET.txt`): the words and traits of KLabRenderer2 with a newer image (`KLabArt3D` + `KLabArtBg`, clay blocks with soft edges) and a new 3D piece, `src/KLabViewer2.sol`, deployed by its constructor. The look byte 4 holds speed (bits 0-1), a motion for the whole K1N0 (bits 2-3: Still, Bounce, Sway, Breathe) and a finish (bits 4-7: Clay, Neon, Outline, Deep, Grain, Dyed, Tinted, Pixel, Flat, Toon, Pop art, Sketch, Riso, Stained glass, Mosaic, Engraving); backgrounds go up to 12 (Gradient, Checker, Spotlight, Scan beam); traits Motion and Finish. The viewer gets the token id after the data: inside a marketplace only THE K.LAB mark shows in the corner, fading while nobody moves; a tap gives a random look made of the token's own colours, and "Keep" copies the link to the token page on k1n0.art (OpenSea frames the piece with `sandbox="allow-scripts"` only), where the holder saves it. The page (`viewer/viewer2.js`, built by `node viewer/build2.cjs` into the contract and into `src/lib/lab/k1n0-viewer.ts`) is kept as the code of its own contract and read with `extcodecopy`, under the 24 KB contract limit. `test/renderer3.test.cjs`; `scripts/update5-fork-check.cjs` rehearses the switch on a mainnet fork and `scripts/update5-render.cjs` draws every finish next to its 3D twin.
- `src/KLabPassRedeem.sol` (not deployed yet): a K1N0 Pass from the OpenSea drop becomes the K1N0 its holder designed, in one transaction (an extension of KLab; the direct mint stays closed). The same transaction registers the K1N0 as an ERC-8004 agent through the ERC-8217 adapter and opens its ERC-6551 wallet; if either fails the K1N0 is revealed all the same. `test/redeem.test.cjs`, `test/agents.test.cjs`, `scripts/agents-fork-check.cjs`.
- `src/KLabPaint.sol`, `KLabPaintArt.sol`, `KLabArt3D2.sol`, `KLabViewer3.sol`, `KLabRenderer4.sol` (update 6, not deployed yet): K PAINT, paint and artists' skins on the black base, in the K1N0's own colours, and permanent rarity traits. A skin belongs to the K1N0 that wears it: it cannot be moved or sold on its own. `scripts/agents-paint-fork-setup.cjs` rehearses it all with the site on a local copy of mainnet.
- `src/KLabRenderer.sol`: the metadata JSON: `image` (a 3D SVG with SMIL effects, by `KLabArt3D` + `KLabArtBg` from the faces in `KLabFaces.sol`, generated by `art3d/`) and `animation_url` (the interactive 3D piece). Effects and finishes use only the token's own four palette colours (finishes such as Dyed or Tinted may lay them on the black X and head blocks); the colours themselves never change.
- `src/KLabViewer.sol`: the 3D piece, a small WebGL engine (`viewer/viewer.js`, built into the contract by `node viewer/build.cjs`; since KLabViewer2 the site's `k1n0-viewer.ts` comes from `build2.cjs`, so do not run `build.cjs` again without restoring it): drag to turn, wheel or pinch to zoom, double-click for the holder's view.
- `src/KLabDeployer.sol`: deploys everything in two transactions on Ethereum mainnet.
- `v1/`: the first, retired version (paused on mainnet).

## Test

```bash
npm install
npm test                       # local suite (needs the site's `npm install` too: it tests the site's paint encoder)
npx hardhat run scripts/sepolia-deploy.cjs --network sepolia  # needs KLAB_TEST_KEY (throwaway)
npx hardhat run scripts/sepolia-check.cjs --network sepolia   # needs KLAB_TEST_KEY and KLAB_ADDRESS
```

Tested on Sepolia on 2026-11-18 (one contract per transaction there: Sepolia prices code at ~1,540 gas a byte with a 16.7M gas cap per transaction, and new storage costs about four times mainnet): logo #0, mint with a random number, refusals (same colours, black background, taken number, #0), looks, history across a transfer, renderer swap, withdraw, and the site's token page. Sepolia KLab: `0xb557e1d3b21e77eaa04336335cf158813f8fadb3`; the version with extensions and look operators: `0x0e8ae80b24eb212fc9e7232f53fb726af561dfd9` (deployed before the rename to K1N0, which changed only names). Under mainnet rules a mint costs ~208k gas and a new look ~56k.

## Deploy (from your own wallet)

```bash
npm run build && npm run deploy-page
```

Serve `deploy/` on localhost (the "klab-deploy" entry of `.claude/launch.json`, or `python -m http.server 8546 --directory contracts/deploy`), open http://127.0.0.1:8546 in the browser where your wallet is, choose the network, Connect, then Deploy. On Ethereum mainnet it is two confirmations; where each transaction may create only one contract, the page goes one by one (five). It resumes where it stopped. The account that deploys owns the collection. `node scripts/find-deploy.cjs <owner>` finds the new KLab; put it in `src/lib/lab/chain/config.ts` (`DEPLOYED`). The owner's own tools (mint open/close, renderer switch) are kept outside this public repository.

Verify on Etherscan with `deploy/verify/standard-input.json` (see `deploy/verify/README.txt`).
