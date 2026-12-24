# kancuno.com · k1n0.art

Two sites, one Next.js app:

- **[www.kancuno.com](https://www.kancuno.com)**: Osay Kancuno (K4NCUN0), artist and builder on-chain. A 3D journey through THE K.LAB, the side quests and the communities.
- **[k1n0.art](https://k1n0.art)**: THE K.LAB, an open lab around K1N0, an open CC0 character with no owner: ten tools that run in the browser, and the K1N0 collection, fully on-chain on Ethereum.

## Stack

- **Next.js 15** (App Router, TypeScript), React 19, **three.js** for everything in 3D, Tailwind CSS and plain CSS
- No backend and no accounts: the Lab reads Ethereum through public nodes, and login is the visitor's own wallet (EIP-6963 or WalletConnect). No web3 library for the contract calls (`src/lib/lab/chain/`)
- The K1N0 contracts, their tests and their viewer are in [`contracts/`](contracts/README.md)

## Where things are

| Path | What |
|---|---|
| `src/components/experience`, `src/lib/world` | kancuno.com |
| `src/app/klab`, `src/components/lab`, `src/lib/lab` | THE K.LAB (k1n0.art serves it at its root, see `next.config.mjs`) |
| `src/app/llms.txt` | the key facts, for AI assistants |
| `src/lib/lab/chain/` | reading and writing the contracts: `config.ts` holds every address |
| `opensea-kit/` | images and texts of the OpenSea collection |

## Run it

```bash
npm install
npm run dev                  # http://localhost:3000, THE K.LAB at /klab
npm run build
node scripts/tx-check.cjs    # the Lab's transactions against the live contract, read only: nothing is sent
node scripts/og-cards.cjs     # makes the picture each page of the Lab shows when its link is shared (needs Chrome)
node scripts/engine-check.cjs # the contract's 3D piece and the tools' 3D show the same colours (needs Chrome)
node scripts/kultura-check.mjs # what KULTURA lets in: links, addresses, pictures (--live reads real works, --api tries the running site)
```

GitHub Actions runs all of it, and the contract tests, on every push (`.github/workflows/ci.yml`). Deployed on Vercel on every push to `master`.

## License

K1N0 and its base files are public domain, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
