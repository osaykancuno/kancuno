// Update 6 (KLabRenderer4, rarity traits) rehearsed on a LOCAL mainnet fork (npx hardhat node --fork …,
// then --network localhost): deploys it with the live art and viewer, switches the renderer as the
// owner ON THE FORK ONLY, and reads #0 and #1. Nothing reaches mainnet.
const { ethers, network } = require('hardhat')
const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
const R3 = '0x6b1a187d848b9794f5be5b8b99ac40d2c8654d56'
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
;(async () => {
  const klab = await ethers.getContractAt('KLab', KLAB)
  const r3 = await ethers.getContractAt('KLabRenderer3', R3)
  const before = { 0: json(await klab.tokenURI(0)), 1: json(await klab.tokenURI(1)) }
  const launch = (await ethers.provider.getBlock('latest')).timestamp + 3600 // a stand-in: the real one is the reveal opening
  const R4 = await ethers.getContractFactory('KLabRenderer4')
  const fee = { maxFeePerGas: 50_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n } // the fork's base fee moves: be generous
  const r4 = await R4.deploy(await r3.art(), await r3.viewer(), KLAB, launch, false, fee)
  const rc = await r4.deploymentTransaction().wait()
  console.log('deploy gas', rc.gasUsed.toString(), 'runtime bytes', ((await ethers.provider.getCode(await r4.getAddress())).length - 2) / 2)
  const owner = await klab.owner()
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [owner] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [owner, '0x1000000000000000000'] })
  const g = await klab.connect(await ethers.getSigner(owner)).setRenderer.estimateGas(await r4.getAddress())
  await (await klab.connect(await ethers.getSigner(owner)).setRenderer(await r4.getAddress(), fee)).wait()
  console.log('setRenderer gas', g.toString())
  for (const id of [0, 1]) {
    const m = json(await klab.tokenURI(id))
    const gas = await ethers.provider.estimateGas({ to: KLAB, data: klab.interface.encodeFunctionData('tokenURI', [id]) })
    console.log(`#${id}`, 'tokenURI gas', gas.toString(), 'same image', m.image === before[id].image, 'same 3D', m.animation_url === before[id].animation_url)
    console.log('  traits', JSON.stringify(m.attributes))
    console.log('  description', m.description.slice(0, 160))
  }
  console.log('collection', json(await klab.contractURI()).description.slice(0, 120))
})().catch(e => { console.error(e); process.exit(1) })
