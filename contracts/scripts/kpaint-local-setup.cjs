// K PAINT, rehearsed on a local Hardhat node (launch.json "klab-local"): THE K.LAB with update 6 (KLabPaint
// as an extension, KLabRenderer4 drawing it), K1N0 #7, #100 and #4334 held by test account 1, who is also an
// approved artist. Then run the site with the printed NEXT_PUBLIC_ values (.env.development.local, never
// committed) and an injected test wallet for account 1.
//   npx hardhat run scripts/kpaint-local-setup.cjs --network localhost
const { ethers } = require('hardhat')
;(async () => {
  const [owner, holder] = await ethers.getSigners()
  const f = n => ethers.getContractFactory(n)
  const bg = await (await f('KLabArtBg')).deploy()
  const art = await (await f('src/KLabArt3D.sol:KLabArt3D')).deploy(await bg.getAddress())
  const r3 = await (await f('KLabRenderer3')).deploy(await art.getAddress())
  const klab = await (await f('KLab')).deploy(await r3.getAddress(), owner.address, '0x00030202', 'K4NCUN0')
  await (await klab.setMintOpen(true)).wait()
  const price = await klab.price()
  for (const [id, c, look] of [[7, '0x04020f0f', '0x0000000001004a64'], [100, '0x0b06010e', '0x0600010101004a64'], [4334, '0x05060708', '0x0b06010295004a64']])
    await (await klab.connect(holder).mint(c, '', look, id, { value: price })).wait()
  const pa = await (await f('KLabPaintArt')).deploy()
  const art2 = await (await f('KLabArt3D2')).deploy(await bg.getAddress(), await pa.getAddress())
  const v3 = await (await f('KLabViewer3')).deploy()
  const kp = await (await f('KLabPaint')).deploy(await klab.getAddress())
  await (await klab.setExtension(await kp.getAddress(), true)).wait()
  const now = (await ethers.provider.getBlock('latest')).timestamp
  const r4 = await (await f('KLabRenderer4')).deploy(await art2.getAddress(), await v3.getAddress(), await klab.getAddress(), await kp.getAddress(), now + 3600, false)
  await (await klab.setRenderer(await r4.getAddress())).wait()
  await (await kp.setArtist(holder.address, true)).wait()
  console.log(`NEXT_PUBLIC_KLAB_CHAIN_ID=31337\nNEXT_PUBLIC_KLAB_ADDRESS=${(await klab.getAddress()).toLowerCase()}\nNEXT_PUBLIC_KLAB_PAINT=${(await kp.getAddress()).toLowerCase()}\n# holder and artist: ${holder.address}`)
})().catch(e => { console.error(e); process.exit(1) })
