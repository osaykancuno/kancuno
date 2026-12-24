// The questions about the K1N0 Pass, once for all: the pass page (PassFaq.tsx), what search engines read there,
// and llms.txt. Plain words; what a K1N0 can do is said, not how; never "free": a pass has its price.
import { PASS } from './chain/config'
import { revealWhen, saleWhen } from './launch'
import { RARITY_LIVE } from './rarity'
import { FIRST_REVEAL, MAX_SUPPLY, MINT_PRICE_ETH } from './onchain'

const LAST = MAX_SUPPLY.toLocaleString('en')
const REVEAL_GAS = 650_000 // measured on a copy of mainnet with the contracts of OpenSea's drops: 635 to 700 thousand

export const faq = (): [question: string, answer: string][] => [
  ['What is a K1N0 Pass for?', `For one thing: to reveal a K1N0. You get the pass on OpenSea for ${MINT_PRICE_ETH} ETH, you design your K1N0 here, and the pass becomes it. Then the pass is used up.`],
  ['What is the difference between a pass and a K1N0?', 'A pass works once, and opens only the reveal. A K1N0 is yours to keep, on Ethereum: it opens the rest of this side of the Lab, and a place for your own art in KULTURA.'],
  ['Does the number of my pass matter?', `No. Every pass is the same. You choose the number of your K1N0 when you reveal it, from ${FIRST_REVEAL} to ${LAST}.`],
  ['When can I get a pass?', saleWhen()],
  ['When can I reveal?', `${revealWhen()} The pass comes first, then the reveal opens for everyone at the same moment: number and colours are your choice, so nobody starts before the others.`],
  ['How do I reveal my K1N0?', 'Log in here with the wallet that holds the pass, design your K1N0 in any tool of the Lab, choose its number and press Reveal. It is one transaction: a few moments later, the light is on.'],
  ['What stays forever, and what can change?', 'The number, the title and the four colours stay forever, and no other K1N0 can have the same four colours. The look changes whenever you like: an effect for each colour, a motion, a finish, the speed and the view.'],
  // only once the rarity is in the contract (update 6): nothing is promised that a K1N0 does not show
  ...(RARITY_LIVE ? [['Is there a rarity, and is it random?', 'There is, and nothing of it is random: it comes from what you choose. The number (the first hundred, repeated digits, round numbers, palindromes), the three blocks of the head (all alike, two alike, all different) and the moment you reveal, from the launch day on.'] as [string, string]] : []),
  ['How much gas does it take?', `The reveal costs only gas: about ${REVEAL_GAS.toLocaleString('en')} units, which is ${REVEAL_GAS / 1e9} ETH when gas is at 1 gwei. Before you confirm, your wallet shows the most it can cost.`],
  ['Is there a deadline to reveal?', 'No. A pass never expires. But numbers and colours go to whoever reveals first.'],
  ['What if somebody takes my number or my colours first?', 'Then the reveal does not go through and the pass stays yours: at most, the gas is spent. Change the number, or one colour, and try again.'],
  ['Can I give away or sell a pass?', 'Yes, like any NFT. Whoever holds it can reveal it. On a sale, 5% goes to the artist.'],
  ['Which wallets work?', 'Rabby, MetaMask, Coinbase Wallet and the other wallets of your browser. On a phone, open this page inside your wallet app, or connect with WalletConnect. Logging in only reads your address.'],
  ['Do I need any of this to create?', 'No. The tools of the Lab are open to everyone, with no wallet, and K1N0 is CC0: use it, remix it, sell what you make with it.'],
  ['How do I stay safe?', `${PASS.dropUrl ? 'Get the pass only from the OpenSea link on this page.' : 'The only link to the pass will be on this page.'} Read what your wallet shows before you confirm. Nobody from THE K.LAB will ever ask for your recovery phrase.`],
]
