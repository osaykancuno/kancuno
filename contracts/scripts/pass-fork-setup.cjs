// K1N0 Pass rehearsal on a LOCAL mainnet fork (npx hardhat node --fork …; then --network localhost):
// a drop like those of OpenSea Studio, three passes bought by the test account, the redeem contract approved as an extension (the owner impersonated on the fork only).
// Nothing reaches mainnet.
const { ethers, network } = require('hardhat')
const { makeDrop, buy } = require('./seadrop.cjs')
const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
async function main() {
  const [tester] = await ethers.getSigners()
  const klab = await ethers.getContractAt(['function owner() view returns (address)', 'function setExtension(address,bool)', 'function isExtension(address) view returns (bool)', 'function mintOpen() view returns (bool)', 'function totalSupply() view returns (uint256)'], KLAB)
  const owner = await klab.owner()
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [owner] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [owner, '0x1000000000000000000'] })
  const os = await ethers.getSigner(owner)
  const pass = await makeDrop(os)
  await buy(pass, tester, 3)
  const redeem = await (await ethers.getContractFactory('KLabPassRedeem')).deploy(KLAB, await pass.getAddress(), false, '0xde152afb7db5373f34876e1499fbd893a82dd336' /* the ERC-8217 adapter: every K1N0 is born an agent */)
  await redeem.waitForDeployment()
  // SALE=1: the passes are out and the reveal is not open yet
  if (!process.env.SALE) await (await klab.connect(os).setExtension(await redeem.getAddress(), true)).wait()
  console.log(JSON.stringify({ pass: (await pass.getAddress()).toLowerCase(), redeem: (await redeem.getAddress()).toLowerCase(), tester: tester.address, ext: await klab.isExtension(await redeem.getAddress()), mintOpen: await klab.mintOpen(), supply: String(await klab.totalSupply()) }))
}
main().catch(e => { console.error(e); process.exit(1) })
