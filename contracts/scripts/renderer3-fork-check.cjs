// Rehearsal of the switch to KLabRenderer3 on a local copy of Ethereum mainnet (nothing reaches mainnet):
//   FORK_URL=https://ethereum-rpc.publicnode.com npx hardhat run scripts/renderer3-fork-check.cjs
// Deploys KLabRenderer3 (it deploys its own KLabViewer2) with the live KLabArt3D, switches the live K1N0
// contract to it as its owner (impersonated on the fork), and checks the metadata of every minted token.
const { ethers, network } = require('hardhat')
const fs = require('fs'), path = require('path')

const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
const SITE = 'https://k1n0.art' // THE K.LAB's own domain: the owner sets it with setSite before the switch
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))

;(async () => {
  if (!network.config.forking?.url) throw new Error('Set FORK_URL to a mainnet RPC.')
  const klab = await ethers.getContractAt('KLab', KLAB)
  const owner = await klab.owner()
  const live = await ethers.getContractAt('KLabRenderer3', await klab.renderer())
  const art = await live.art()
  const ids = []
  for (const id of [0, 1, 2, 3]) { try { await klab.ownerOf(id); ids.push(id) } catch {} }
  const before = {}
  for (const id of ids) before[id] = json(await klab.tokenURI(id))
  const cBefore = json(await klab.contractURI())

  const f = await ethers.getContractFactory('KLabRenderer3')
  const deployTx = await f.getDeployTransaction(art)
  const deployGas = await ethers.provider.estimateGas({ ...deployTx, from: owner })
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [owner] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [owner, '0x56BC75E2D63100000'] })
  const signer = await ethers.getSigner(owner)
  const r3 = await (await f.connect(signer).deploy(art)).waitForDeployment()
  const siteGas = await ethers.provider.estimateGas({ from: owner, to: KLAB, data: klab.interface.encodeFunctionData('setSite', [SITE]) })
  await (await klab.connect(signer).setSite(SITE)).wait()
  const setGas = await ethers.provider.estimateGas({ from: owner, to: KLAB, data: klab.interface.encodeFunctionData('setRenderer', [await r3.getAddress()]) })
  await (await klab.connect(signer).setRenderer(await r3.getAddress())).wait()

  const cAfter = json(await klab.contractURI())
  let ok = cAfter.external_link === SITE && cAfter.image === cBefore.image && cAfter.description === cBefore.description
  console.log('collection link:', cBefore.external_link, '→', cAfter.external_link)
  const out = path.join(__dirname, '..', 'out', 'renderer3-fork'); fs.mkdirSync(out, { recursive: true })
  for (const id of ids) {
    const a = before[id], b = json(await klab.tokenURI(id))
    const page = Buffer.from(b.animation_url.split(',')[1], 'base64').toString('utf8')
    const same = a.name === b.name && a.image === b.image && b.external_url === `${SITE}/token?id=${id}` && JSON.stringify(a.attributes) === JSON.stringify(b.attributes)
    const hasId = page.includes(`const D="${(await klab.dataOf(id)).slice(2)}${id.toString(16).padStart(4, '0')}"`)
    console.log(`#${id}`, { sameImageNameTraits_k1n0Link: same, pageCarriesId: hasId, description: b.description.slice(-90) })
    fs.writeFileSync(path.join(out, `k1n0-${id}.html`), page)
    ok = ok && same && hasId
  }
  const fee = BigInt(await ethers.provider.send('eth_gasPrice', []))
  console.log({
    owner, liveRenderer: await live.getAddress(), art, newRenderer: await r3.getAddress(), newViewer: await r3.viewer(),
    gas: { deploy: String(deployGas), setSite: String(siteGas), setRenderer: String(setGas), gasPriceGwei: Number(fee) / 1e9 },
    estimatedEth: Number((deployGas + siteGas + setGas) * fee) / 1e18, ok,
  })
  if (!ok) process.exit(1)
})().catch(e => { console.error(e); process.exit(1) })
