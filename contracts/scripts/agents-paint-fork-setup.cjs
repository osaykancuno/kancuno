// The whole Lab after launch, rehearsed on a local copy of mainnet (launch.json "klab-fork", then this with
// --network localhost): update 6 with K PAINT, the pass reveal with agents and wallets, two revealed K1N0, an
// artist with an open skin and an edition, and one of them worn. Prints the NEXT_PUBLIC_ values for the site
// (.env.development.local, never committed). The owner is impersonated on the fork only: nothing reaches mainnet.
const { ethers, network } = require('hardhat')
const { idat } = require('../art3d/png-idat.cjs')
const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f'
const ADAPTER = '0xde152afb7db5373f34876e1499fbd893a82dd336'
const BG = '0x51fb10bb977fd5caba9cbce7fd11580c17acdd5a' // the live KLabArtBg
const ETH = v => ethers.parseEther(v)
async function main() {
  const [holder, artist, buyer] = await ethers.getSigners()
  const dep = async (n, ...a) => { const c = await (await ethers.getContractFactory(n)).deploy(...a); await c.waitForDeployment(); return c }
  const at = async c => (await c.getAddress()).toLowerCase()
  const klab = await ethers.getContractAt('KLab', KLAB)
  const os = await klab.owner()
  await network.provider.request({ method: 'hardhat_impersonateAccount', params: [os] })
  await network.provider.request({ method: 'hardhat_setBalance', params: [os, '0x1000000000000000000'] })
  const owner = await ethers.getSigner(os)
  const block = await ethers.provider.getBlockNumber() + 1
  const pass = await dep('MockPass721')
  const redeem = await dep('KLabPassRedeem', KLAB, await at(pass), false, ADAPTER)
  const art = await dep('KLabPaintArt')
  const art2 = await dep('KLabArt3D2', BG, await at(art))
  const viewer = await dep('KLabViewer3')
  const paint = await dep('KLabPaint', KLAB)
  const now = (await ethers.provider.getBlock('latest')).timestamp
  const r4 = await dep('KLabRenderer4', await at(art2), await at(viewer), KLAB, await at(paint), now + 3600, false)
  const o = klab.connect(owner)
  for (const t of [o.setExtension(await at(redeem), true), o.setExtension(await at(paint), true), o.setRenderer(await at(r4)), paint.connect(owner).setArtist(artist.address, true)]) await (await t).wait()

  const reveal = async (who, passId, colours, id, title, look) => (await (await pass.connect(who)['safeTransferFrom(address,address,uint256,bytes)'](who.address, await at(redeem), passId,
    ethers.AbiCoder.defaultAbiCoder().encode(['bytes4', 'string', 'bytes8', 'uint256'], [colours, title, look, id]))).wait()).gasUsed
  await (await pass.mint(holder.address, 4)).wait()
  await (await pass.mint(artist.address, 1)).wait()
  console.log('# reveal gas', String(await reveal(holder, 1, '0x060d0f02', 4334, 'Night Courier', '0x0601050205004a64')), String(await reveal(artist, 5, '0x04020a0b', 777, 'Painter', '0x0000000001004a64')))

  // stripes of the K1N0's own colours, over every face
  let px = 0
  for (let f = 0; f < 30; f++) { const [w, h] = await paint.faceSize(f, 35); px += Number(w * h) }
  const stripes = (a, b, n) => { const out = []; for (let left = px, k = 0; left > 0; k++) { const r = Math.min(n, left); out.push((k % 2 ? a : b) << 5 | (r - 1)); left -= r } return '0x' + Buffer.from(out).toString('hex') }
  const A = paint.connect(artist)
  const publish = async (name, runs, price, editions) => {
    await (await A.startSkin(name, 35)).wait()
    const id = Number(await paint.skinCount())
    await (await A.addToSkin(id, runs)).wait()
    await (await A.finishSkin(id, idat(await art.imageFor(runs)), price, editions)).wait()
    return id
  }
  await publish('Open Stripes', stripes(0, 3, 29), 0, 0)
  const edition = await publish('Night Garden', stripes(2, 4, 23), ETH('0.01'), 50)
  await (await paint.connect(holder).applySkin(4334, edition, ETH('0.002'), { value: ETH('0.012') })).wait()
  console.log(`# holder ${holder.address} · artist ${artist.address} · buyer ${buyer.address}`)
  console.log(`NEXT_PUBLIC_KLAB_CHAIN_ID=31337\nNEXT_PUBLIC_KLAB_ADDRESS=${KLAB}\nNEXT_PUBLIC_KLAB_PAINT=${await at(paint)}\nNEXT_PUBLIC_KLAB_PASS=${await at(pass)},${await at(redeem)},${block}`)
}
main().catch(e => { console.error(e); process.exit(1) })
