// The agent of a K1N0 (ERC-8004) and its wallet (ERC-6551).
import { decString, decUint, encUint, SEL, word } from './codec'
import { AGENT, KLAB } from './config'
import { callAt, rpc } from './rpc'
import { send, type Eip1193 } from './tx'

/** The ERC-8004 agent of K1N0 #id, or null when it has none */
export async function agentOf(id: number): Promise<number | null> {
  const h = await callAt(AGENT.contract, '0x6cb75a1e' + word(id))
  return decUint(h, 0) === BigInt(1) ? Number(decUint(h, 1)) : null
}
/** The wallet (ERC-6551 account) of K1N0 #id: its address never changes, open or not yet */
export async function walletOf(id: number): Promise<string> {
  return '0x' + (await callAt(AGENT.contract, '0x8f4e4321' + word(id))).slice(26)
}
/** Who revealed K1N0 #id, so who made its first look ('' when it was not revealed with a pass) */
export async function revealedBy(id: number): Promise<string> {
  const a = '0x' + (await callAt(AGENT.contract, '0x8702530b' + word(id))).slice(26)
  return BigInt(a) === BigInt(0) ? '' : a
}
export interface AgentInfo { agentId: number | null; wallet: string; open: boolean; balance: bigint; file: string }
/** Everything the Agent tab shows: the agent, the file it points to now, the wallet and the ETH in it */
export async function readAgent(id: number): Promise<AgentInfo> {
  const [agentId, wallet] = await Promise.all([agentOf(id), walletOf(id)])
  const [code, balance, file] = await Promise.all([
    rpc('eth_getCode', [wallet, 'latest']), rpc('eth_getBalance', [wallet, 'latest']),
    agentId === null ? '' : callAt(AGENT.registry, encUint(SEL.tokenURI, agentId)).then(decString),
  ])
  return { agentId, wallet, open: code.length > 2, balance: BigInt(balance), file }
}
/** Give its agent to a K1N0 that has none (#0, #1, or a reveal the registry did not answer): its holder sends it to the contract, which registers it, opens its
 *  wallet and sends it back in the same transaction (or nothing happens) */
export const sendWake = (w: Eip1193, from: string, id: number) =>
  send(w, { from, to: KLAB.address, data: '0x42842e0e' + word(BigInt(from)) + word(BigInt(AGENT.contract)) + word(id) }, {
    '0xe7105b21': 'This K1N0 is already an agent.',
    '0xf5f81109': 'The agent registry is not answering right now. Nothing changed: try again later.',
    '0xea8e4eb5': 'Only the holder of this K1N0 can do this.',
    '0xc6de3f25': 'Only the holder of this K1N0 can do this.',
  })
