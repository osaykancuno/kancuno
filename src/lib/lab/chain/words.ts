// Human words for wallet and contract errors, addresses and amounts.

const ERRORS: Record<string, string> = {
  '0x589ed34b': 'The mint is not open yet.',
  '0xf7760f25': 'The price changed. Try again.',
  '0x1f5439a9': 'K1N0 numbers go from 1 to 8,362.',
  '0x9ada7a4c': 'That number was just taken. Pick another one, or press Random.',
  '0xe26a2851': 'These colours were just minted by someone else. Change one colour to make your own.',
  '0xf9103a88': 'These colours do not make a K1N0: the background cannot be black, and the head needs colours apart from it.',
  '0x32f207a2': 'This look is not valid.',
  '0xd4f81c0a': 'The title can use letters, digits, spaces and - _ . \' ! # (32 at most); some names are reserved.',
  '0x79d93f49': 'This K1N0 does not exist.',
  '0xea8e4eb5': 'Only the holder of this K1N0 (or an app they chose) can change its look.',
}

// Human words for wallet and contract errors
export function explain(e: unknown): string {
  const err = e as { code?: number; message?: string; explained?: boolean; data?: string | { data?: string; originalError?: { data?: string } } }
  if (err?.explained && err.message) return err.message // already in plain words
  if (err?.code === 4001) return 'You cancelled in your wallet. Nothing changed.'
  const data = typeof err?.data === 'string' ? err.data : err?.data?.data ?? err?.data?.originalError?.data
  if (data && ERRORS[data.slice(0, 10)]) {
    if (data.startsWith('0xe26a2851')) return `These colours are already K1N0 #${Number(BigInt('0x' + data.slice(10, 74)))}. Change one colour to make your own.`
    return ERRORS[data.slice(0, 10)]
  }
  const m = err?.message ?? ''
  if (/insufficient funds/i.test(m)) return 'Not enough ETH in this wallet for the price and the gas.'
  if (/user rejected|denied/i.test(m)) return 'You cancelled in your wallet. Nothing changed.'
  if (/request reset|modal closed|proposal expired/i.test(m)) return 'The connection was closed before a wallet joined. Nothing changed: try again when you are ready.'
  return m ? m.replace(/^.*?:\s*/, '').slice(0, 160) : 'Something went wrong. Nothing changed.'
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
export const eth = (wei: bigint) => {
  const s = (Number(wei) / 1e18).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')
  return `${s} ETH`
}
