// Hand-written ABI encoding and decoding: only what the Lab needs, so it ships no web3 library.
import { coloursHex, encodeLook, type Colours, type Look } from '../onchain'

export const SEL = {
  mint: 'c65f1d85', coloursTaken: '77040ad5', usedMap: '12ac3626', tokenURI: 'c87b56dd', dataOf: '871caa98',
  looksCount: '2832dfd0', lookAt: '3593cd58', setLook: 'c4f6a629', totalSupply: '18160ddd', price: 'a035b1fe',
  mintOpen: '24bbd049', ownerOf: '6352211e', isLookOperator: '39c9b1bf', balanceOf: '70a08231',
}
export const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
export const word = (n: bigint | number) => BigInt(n).toString(16).padStart(64, '0')
export const left = (hex: string) => hex.replace(/^0x/, '').padEnd(64, '0') // bytesN, left-aligned
export const encUint = (sel: string, n: number | bigint) => '0x' + sel + word(n)
export const utf = (t: string) => Array.from(new TextEncoder().encode(t), v => v.toString(16).padStart(2, '0')).join('')
// mint(bytes4 colours, string title, bytes8 look, uint256 id)
export function encMint(c: Colours, title: string, look: Look, id: number): string {
  const t = utf(title)
  return '0x' + SEL.mint + left(coloursHex(c)) + word(128) + left(encodeLook(look)) + word(id) +
    word(t.length / 2) + t.padEnd(Math.ceil(t.length / 64) * 64, '0')
}
export const decUint = (h: string, i = 0) => BigInt('0x' + (h.slice(2 + i * 64, 66 + i * 64) || '0'))
export function decBytes(h: string): Uint8Array {
  const s = h.slice(2)
  const off = Number(BigInt('0x' + s.slice(0, 64))) * 2
  const len = Number(BigInt('0x' + s.slice(off, off + 64)))
  const data = s.slice(off + 64, off + 64 + len * 2)
  return Uint8Array.from(data.match(/.{2}/g) ?? [], x => parseInt(x, 16))
}
export const decString = (h: string) => new TextDecoder().decode(decBytes(h))

// abi.encode(bytes4 colours, string title, bytes8 look, uint256 id): the design a pass becomes
export function encDesign(c: Colours, title: string, look: Look, id: number): string {
  const t = utf(title)
  return left(coloursHex(c)) + word(128) + left(encodeLook(look)) + word(id) + word(t.length / 2) + t.padEnd(Math.ceil(t.length / 64) * 64, '0')
}

const hexOf = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
export const encBytes = (b: Uint8Array) => word(b.length) + hexOf(b).padEnd(Math.ceil(b.length / 32) * 64, '0')
