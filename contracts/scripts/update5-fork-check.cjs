// Rehearsal of update 5 (random look mark, new backgrounds, motions, finishes) on a local copy of
// Ethereum mainnet (nothing reaches mainnet):
//   FORK_URL=https://ethereum-rpc.publicnode.com npx hardhat run scripts/update5-fork-check.cjs
// Deploys KLabArtBg, KLabArt3D with it and KLabRenderer3 with that (and its own KLabViewer2), switches the
// live K1N0 contract to it as its owner (impersonated on the fork) and checks every minted token: same
// name, links, colours and look, traits + Motion and Finish, new image and 3D piece; then a holder sets
// an update 5 look, which the old renderer refused.
const { ethers, network } = require('hardhat')
const fs = require('fs'), path = require('path')

const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
const media = u => Buffer.from(u.split(',')[1], 'base64').toString('utf8')

;(async () => {
  if (!network.config.forking?.url) throw new Error('Set FORK_URL to a mainnet RPC.')
  const klab = await ethers.getContractAt('KLab', KLAB)
  const owner = await klab.owner()
  const NEWLOOK = '0x0c010607' + (1 | 2 << 2 | 13 << 4).toString(16) + '004a64' // scan beam, sway, stained glass
  const oldOk = await klab.validLook(NEWLOOK)
  const ids = []
  for (const id of [0, 1, 2, 3]) { try { await klab.ownerOf(id); ids.push(id) } catch {} }
  const before = {}
  for (const id of ids) before[id] = json(await klab.tokenURI(id))

  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [owner] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [owner, '0x56BC75E2D63100000'] })
  const signer = await ethers.getSigner(owner)
  const gas = {}
  const deploy = async (name, ...args) => {
    const f = await ethers.getContractFactory(name)
    gas[name] = (await ethers.provider.estimateGas({ ...(await f.getDeployTransaction(...args)), from: owner })).toString()
    return (await f.connect(signer).deploy(...args)).waitForDeployment()
  }
  const bg = await deploy('KLabArtBg')
  const art = await deploy('KLabArt3D', await bg.getAddress())
  const r5 = await deploy('KLabRenderer3', await art.getAddress())
  gas.switch = (await ethers.provider.estimateGas({ from: owner, to: KLAB, data: klab.interface.encodeFunctionData('setRenderer', [await r5.getAddress()]) })).toString()
  await (await klab.connect(signer).setRenderer(await r5.getAddress())).wait()

  let ok = !oldOk && await klab.validLook(NEWLOOK)
  console.log(`update 5 look refused by update 4: ${!oldOk}, accepted now: ${await klab.validLook(NEWLOOK)}`)
  const out = path.join(__dirname, '..', 'out', 'update5-fork'); fs.mkdirSync(out, { recursive: true })
  for (const id of ids) {
    const m = json(await klab.tokenURI(id)), b = before[id]
    const at = [...b.attributes]; at.splice(9, 0, { trait_type: 'Motion', value: 'Still' }, { trait_type: 'Finish', value: 'Clay' })
    const same = m.name === b.name && m.external_url === b.external_url && JSON.stringify(m.attributes) === JSON.stringify(at)
    const svg = media(m.image), page = media(m.animation_url)
    const fresh = svg.endsWith('</svg>') && page.includes('<canvas id="c"') && page.includes('Keep ↗') && !page.includes('Keep this look') && m.animation_url !== b.animation_url
    console.log(`#${id}: name/links/traits ${same ? 'as expected' : 'CHANGED'}, 3D piece ${fresh ? 'new' : 'NOT NEW'}, image ${m.image === b.image ? 'same' : 'redrawn'}`)
    ok = ok && same && fresh
    fs.writeFileSync(path.join(out, `${id}.svg`), svg); fs.writeFileSync(path.join(out, `${id}.html`), page)
  }
  // the holder of #0 sets an update 5 look
  const h0 = await klab.ownerOf(0)
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [h0] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [h0, '0x56BC75E2D63100000'] })
  await (await klab.connect(await ethers.getSigner(h0)).setLook(0, NEWLOOK)).wait()
  const t = Object.fromEntries(json(await klab.tokenURI(0)).attributes.map(a => [a.trait_type, a.value]))
  const set = t['Background effect'] === 'Scan beam' && t.Motion === 'Sway' && t.Finish === 'Stained glass'
  console.log(`#0 with an update 5 look: ${t['Background effect']} · ${t.Motion} · ${t.Finish}`)
  fs.writeFileSync(path.join(out, '0-new-look.svg'), media(json(await klab.tokenURI(0)).image))
  ok = ok && set
  console.log('gas:', gas)
  console.log(ok ? 'UPDATE 5 OK' : 'UPDATE 5 FAILED')
  if (!ok) process.exitCode = 1
})()
