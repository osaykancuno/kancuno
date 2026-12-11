// Rehearsal of update 4 (clay blocks) on a local copy of Ethereum mainnet (nothing reaches mainnet):
//   FORK_URL=https://ethereum-rpc.publicnode.com npx hardhat run scripts/update4-fork-check.cjs
// Deploys the new KLabArt3D with the live art's background contract, then KLabRenderer3 with it (and its
// own rounded KLabViewer2), switches the live K1N0 contract to it as its owner (impersonated on the fork)
// and checks every minted token: same name, traits, links and look; new image and 3D piece. (Read gas
// of a whole tokenURI is past what a fork can estimate; test/klab.test.cjs measures the image's part.)
const { ethers, network } = require('hardhat')
const fs = require('fs'), path = require('path')

const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
const media = u => Buffer.from(u.split(',')[1], 'base64').toString('utf8')

;(async () => {
  if (!network.config.forking?.url) throw new Error('Set FORK_URL to a mainnet RPC.')
  const klab = await ethers.getContractAt('KLab', KLAB)
  const owner = await klab.owner()
  const live = await ethers.getContractAt('KLabRenderer3', await klab.renderer())
  const liveArt = await ethers.getContractAt('KLabArt3D', await live.art())
  const bg = await liveArt.bg()
  const ids = []
  for (const id of [0, 1, 2, 3]) { try { await klab.ownerOf(id); ids.push(id) } catch {} }
  // read gas of tokenURI (eth_estimateGas is capped at 16,777,216 by the per-transaction limit: past it, report that)
  const before = {}
  for (const id of ids) before[id] = json(await klab.tokenURI(id))

  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [owner] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [owner, '0x56BC75E2D63100000'] })
  const signer = await ethers.getSigner(owner)
  const fa = await ethers.getContractFactory('KLabArt3D')
  const artGas = await ethers.provider.estimateGas({ ...(await fa.getDeployTransaction(bg)), from: owner })
  const art4 = await (await fa.connect(signer).deploy(bg)).waitForDeployment()
  const fr = await ethers.getContractFactory('KLabRenderer3')
  const rGas = await ethers.provider.estimateGas({ ...(await fr.getDeployTransaction(await art4.getAddress())), from: owner })
  const r4 = await (await fr.connect(signer).deploy(await art4.getAddress())).waitForDeployment()
  const setGas = await ethers.provider.estimateGas({ from: owner, to: KLAB, data: klab.interface.encodeFunctionData('setRenderer', [await r4.getAddress()]) })
  await (await klab.connect(signer).setRenderer(await r4.getAddress())).wait()

  let ok = true
  const out = path.join(__dirname, '..', 'out', 'update4-fork'); fs.mkdirSync(out, { recursive: true })
  for (const id of ids) {
    const m = json(await klab.tokenURI(id)), b = before[id]
    const same = m.name === b.name && m.description === b.description && m.external_url === b.external_url && JSON.stringify(m.attributes) === JSON.stringify(b.attributes)
    const svg = media(m.image), page = media(m.animation_url)
    const fresh = m.image !== b.image && m.animation_url !== b.animation_url && svg.endsWith('</svg>') && svg.includes('stroke-width="1.6"') && page.includes('<canvas id="c"')
    console.log(`#${id}: words/traits/links ${same ? 'same' : 'CHANGED'}, image + 3D ${fresh ? 'new' : 'NOT NEW'}`)
    ok = ok && same && fresh
    fs.writeFileSync(path.join(out, `${id}.svg`), svg); fs.writeFileSync(path.join(out, `${id}.html`), page)
  }
  console.log('gas: art', artGas.toString(), '· renderer', rGas.toString(), '· switch', setGas.toString())
  console.log(ok ? 'UPDATE 4 OK' : 'UPDATE 4 FAILED')
  if (!ok) process.exitCode = 1
})()
