// What a wallet opens in the Lab's on-chain side (user, 2026-12-23 and 24): a K1N0 opens all of it; a K1N0 Pass
// only the reveal, what it is for. It is a door, not a safe: everything behind it is public on Ethereum, and
// nothing there can be done without the wallet that holds the K1N0.
import { decUint, SEL, word } from './codec'
import { KPAINT } from './config'
import { isArtist } from './paint'
import { passBalance } from './pass'
import { call } from './rpc'

export type Opens = 'none' | 'pass' | 'holder'
export async function opensWith(who: string): Promise<Opens> {
  if (decUint(await call('0x' + SEL.balanceOf + word(BigInt(who)))) > BigInt(0)) return 'holder'
  if (KPAINT.live && await isArtist(who)) return 'holder' // an approved artist works here too, with or without a K1N0
  return (await passBalance(who)) ? 'pass' : 'none'
}
