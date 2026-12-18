// The reveal with its agent and wallet, rehearsed on a local copy of mainnet with the REAL KLab, ERC-8217
// adapter, ERC-8004 registry and ERC-6551 account. The owner is impersonated on the fork only: nothing
// reaches mainnet. Run: FORK_URL=https://cloudflare-eth.com npx hardhat run scripts/agents-fork-check.cjs
const { ethers, network } = require('hardhat')
const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
const ADAPTER = '0xde152afb7db5373f34876e1499fbd893a82dd336' // docs.opensea.io/docs/agent-nfts
const LOOK0 = '0x0000000001004a64'
let failed = 0
const ok = (c, name, extra = '') => { console.log(c ? '  ok  ' : '  FAIL', name, extra); if (!c) failed++ }
async function main() {
  const [me, buyer] = await ethers.getSigners()
  const klab = await ethers.getContractAt('KLab', KLAB)
  const adapter = await ethers.getContractAt([
    'function isController(uint256,address) view returns (bool)', 'function bindingOf(uint256) view returns (tuple(uint8 standard, address boundAddress, uint256 tokenId))',
    'function tokenURI(uint256) view returns (string)', 'function setAgentURI(uint256,string)', 'function owner() view returns (address)',
  ], ADAPTER)
  const os = await klab.owner()
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [os] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [os, '0x1000000000000000000'] })
  const owner = await ethers.getSigner(os)
  const pass = await (await ethers.getContractFactory('MockPass721')).deploy()
  await (await pass.mint(me.address, 3)).wait()
  const redeem = await (await ethers.getContractFactory('KLabPassRedeem')).deploy(KLAB, await pass.getAddress(), false, ADAPTER)
  const dep = await redeem.deploymentTransaction().wait()
  const r = await redeem.getAddress()
  await (await klab.connect(owner).setExtension(r, true)).wait()
  console.log('deploy gas', dep.gasUsed.toString())

  const colours = []
  for (let a = 2; colours.length < 2 && a < 16; a++) { const c = '0x00' + [a, 4, 5].map(v => v.toString(16).padStart(2, '0')).join(''); if (!(await klab.coloursTaken(c))[0]) colours.push(c) }
  const design = (c, id) => ethers.AbiCoder.defaultAbiCoder().encode(['bytes4', 'string', 'bytes8', 'uint256'], [c, 'Agent test', LOOK0, id])
  const send = pass.connect(me)['safeTransferFrom(address,address,uint256,bytes)']
  const id = 4334
  const args = [me.address, r, 1, design(colours[0], id)]
  const estimate = await send.estimateGas(...args)
  const rc = await (await send(...args, { gasLimit: estimate })).wait()
  console.log('reveal gas used', rc.gasUsed.toString(), '· gas limit a wallet proposes', estimate.toString())
  ok((await klab.ownerOf(id)) === me.address, 'the holder has the K1N0')
  const [awake, agent] = await redeem.agentOf(id)
  ok(awake, 'it is an agent', '#' + agent)
  const b = await adapter.bindingOf(agent)
  ok(b.standard === 0n && b.boundAddress.toLowerCase() === KLAB && b.tokenId === BigInt(id), 'bound to this K1N0')
  ok((await adapter.tokenURI(agent)) === `https://k1n0.art/agent/${id}`, 'its file', await adapter.tokenURI(agent))
  ok(await adapter.isController(agent, me.address), 'the holder controls it')
  ok(!(await adapter.isController(agent, r)), 'the redeem contract does not')
  const wallet = await redeem.accountOf(id)
  const acc = await ethers.getContractAt(['function owner() view returns (address)', 'function execute(address,uint256,bytes,uint8) payable returns (bytes)'], wallet)
  ok((await ethers.provider.getCode(wallet)).length > 2, 'its wallet is open', wallet)
  ok((await acc.owner()) === me.address, 'the holder controls the wallet')
  await (await me.sendTransaction({ to: wallet, value: 1000n })).wait()
  await (await klab.connect(me).transferFrom(me.address, buyer.address, id)).wait()
  ok((await acc.owner()) === buyer.address && await adapter.isController(agent, buyer.address), 'after a sale the buyer controls both')
  ok(!(await adapter.isController(agent, me.address)), 'the seller controls no agent')
  await (await acc.connect(buyer).execute(me.address, 400n, '0x', 0)).wait()
  ok((await ethers.provider.getBalance(wallet)) === 600n, 'the buyer can spend from the wallet')
  let refused = false
  try { await (await acc.connect(me).execute(me.address, 1n, '0x', 0)).wait() } catch { refused = true }
  ok(refused, 'the seller cannot')
  await (await adapter.connect(buyer).setAgentURI(agent, 'https://example.com/mine.json')).wait()
  ok((await adapter.tokenURI(agent)) === 'https://example.com/mine.json', 'the holder can point it to a file of their own')

  // somebody opens the wallet of a K1N0 that does not exist yet: the reveal goes on, the wallet is the holder's
  const id2 = 4335
  const reg = await ethers.getContractAt(['function createAccount(address,bytes32,uint256,address,uint256) returns (address)'], await redeem.ACCOUNT_REGISTRY())
  await (await reg.connect(buyer).createAccount(await redeem.ACCOUNT_PROXY(), ethers.ZeroHash, (await ethers.provider.getNetwork()).chainId, KLAB, id2)).wait()
  const w2 = await redeem.accountOf(id2)
  await (await (await ethers.getContractAt(['function initialize(address)'], w2)).connect(buyer).initialize(await redeem.ACCOUNT_IMPLEMENTATION())).wait()
  await (await send(me.address, r, 2, design(colours[1], id2))).wait()
  ok((await redeem.agentOf(id2))[0] && (await (await ethers.getContractAt(['function owner() view returns (address)'], w2)).owner()) === me.address, 'a wallet opened by a stranger beforehand is still the holder\'s')

  // a K1N0 from before (#1) wakes when its holder sends it here
  const holder1 = await klab.ownerOf(1)
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [holder1] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [holder1, '0x1000000000000000000'] })
  const w = await (await klab.connect(await ethers.getSigner(holder1))['safeTransferFrom(address,address,uint256)'](holder1, r, 1)).wait()
  ok((await klab.ownerOf(1)) === holder1 && (await redeem.agentOf(1))[0], '#1 wakes and goes straight back', 'gas ' + w.gasUsed)
  console.log(failed ? `${failed} FAILED` : 'AGENTS OK')
  if (failed) process.exit(1)
}
main().catch(e => { console.error(e); process.exit(1) })
