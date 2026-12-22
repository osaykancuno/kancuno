// The visitor's wallets (EIP-6963: every installed wallet announces itself) and WalletConnect.
import { KLAB } from './config'
import type { Eip1193 } from './tx'

export interface WalletInfo { id: string; name: string; icon: string; provider: Eip1193 }

// Wallets the Lab does not list (user choice): Magic Eden
const HIDDEN = /magic\s*eden|magiceden/i
// Rabby first, then MetaMask, then the rest; WalletConnect (any phone wallet, by QR or link) last
const rank = (w: WalletInfo) => (w.id === 'walletconnect' ? 9 : /rabby/i.test(w.id + w.name) ? 0 : /metamask/i.test(w.id + w.name) ? 1 : 5)

/** WalletConnect's project id (Reown Cloud). It is public by design (it ships in every page that uses
 *  it); Reown only accepts it from the domains allowed in the project. An env var can override it. */
const WC_PROJECT_ID = process.env.NEXT_PUBLIC_WC_PROJECT_ID || 'c085bed085b98c624c9a5ef64c33832f'
export const hasWalletConnect = /^[0-9a-f]{32}$/i.test(WC_PROJECT_ID)

// WalletConnect, loaded only when chosen (it is a large library): an EIP-1193 provider like the others
let wcProvider: Promise<Eip1193 & { connect(): Promise<void>; session?: unknown }> | null = null
function walletConnect(): WalletInfo {
  const load = () => (wcProvider ??= import('@walletconnect/ethereum-provider').then(m => m.EthereumProvider.init({
    projectId: WC_PROJECT_ID,
    chains: [KLAB.chainId],
    showQrModal: true,
    rpcMap: { [KLAB.chainId]: KLAB.chain.rpcs[0] },
    metadata: { name: 'THE K.LAB', description: 'K1N0 on Ethereum', url: typeof location === 'undefined' ? 'https://k1n0.art' : location.origin, icons: ['https://k1n0.art/klab/k1n0-mark.png'] },
  }) as unknown as Promise<Eip1193 & { connect(): Promise<void>; session?: unknown }>).catch(e => { wcProvider = null; throw e }))
  return {
    id: 'walletconnect',
    name: 'WalletConnect',
    icon: '',
    provider: {
      async request(a) {
        const p = await load()
        if (a.method === 'eth_requestAccounts' && !p.session) await p.connect() // opens the QR code / wallet list
        return p.request(a)
      },
      on(event, cb) { void load().then(p => p.on?.(event, cb)) },
      removeListener(event, cb) { void wcProvider?.then(p => p.removeListener?.(event, cb)) },
      async disconnect() { const p = await wcProvider?.catch(() => null); if (p?.session) await p.disconnect?.() },
    },
  }
}

export function discoverWallets(onChange: (w: WalletInfo[]) => void): () => void {
  const found = new Map<string, WalletInfo>()
  if (hasWalletConnect) found.set('walletconnect', walletConnect())
  let ready = false
  const emit = () => { ready = true; onChange([...found.values()].sort((a, b) => rank(a) - rank(b))) }
  const onAnnounce = (e: Event) => {
    const d = (e as CustomEvent).detail as { info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 }
    if (!d?.info || !d.provider) return
    if (HIDDEN.test(`${d.info.rdns} ${d.info.name}`)) return
    found.delete('injected') // a late announcement replaces the window.ethereum fallback
    found.set(d.info.rdns || d.info.uuid, { id: d.info.rdns || d.info.uuid, name: d.info.name, icon: d.info.icon, provider: d.provider })
    if (ready) emit()
  }
  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  // older wallets only inject window.ethereum. The list is first shown after the installed wallets
  // have had time to announce, so a quick click never picks WalletConnect over an installed wallet.
  const t = setTimeout(() => {
    const eth = (window as unknown as { ethereum?: Eip1193 & { isMetaMask?: boolean; isRabby?: boolean; isMagicEden?: boolean } }).ethereum
    const injectedOnly = [...found.keys()].every(k => k === 'walletconnect')
    if (injectedOnly && eth && !eth.isMagicEden) {
      found.set('injected', { id: 'injected', name: eth.isRabby ? 'Rabby' : eth.isMetaMask ? 'MetaMask' : 'Browser wallet', icon: '', provider: eth })
    }
    emit()
  }, 350)
  return () => { clearTimeout(t); window.removeEventListener('eip6963:announceProvider', onAnnounce) }
}

export async function connect(w: Eip1193): Promise<string> {
  const accounts = (await w.request({ method: 'eth_requestAccounts' })) as string[]
  if (!accounts?.length) throw new Error('No account was shared.')
  return accounts[0].toLowerCase()
}
