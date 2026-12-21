// KLabPaint (K PAINT): artists earn from their skins. Open skins: worn for the gas only, tips go whole to
// the artist. Edition skins: at most N K1N0 wear them, each paying once; the right stays with the K1N0.
const { expect } = require('chai')
const { ethers } = require('hardhat')

const PRICE = ethers.parseEther('0.0024')
const LOOK0 = '0x0000000001004a64'
const IMG = require('../art3d/png-idat.cjs').chunkOfSize(40)
const RUNS = '0x3f8f01' // one long run of slot 1
const ETH = v => ethers.parseEther(v)

describe('KLabPaint · artists earn from skins', function () {
  this.timeout(180000)
  let klab, paint, owner, alice, bob, artist, open, edition

  before(async () => {
    ;[owner, alice, bob, artist] = await ethers.getSigners()
    const f = n => ethers.getContractFactory(n)
    const bg = await (await f('KLabArtBg')).deploy()
    const art = await (await f('KLabArt3D')).deploy(await bg.getAddress())
    const r3 = await (await f('KLabRenderer3')).deploy(await art.getAddress())
    klab = await (await f('KLab')).deploy(await r3.getAddress(), owner.address, '0x00030202', 'K4NCUN0')
    await (await klab.setMintOpen(true)).wait()
    await (await klab.connect(alice).mint('0x04020f0f', '', LOOK0, 7, { value: PRICE })).wait()
    await (await klab.connect(alice).mint('0x05060708', '', LOOK0, 8, { value: PRICE })).wait()
    await (await klab.connect(bob).mint('0x0b06010e', '', LOOK0, 9, { value: PRICE })).wait()
    paint = await (await f('KLabPaint')).deploy(await klab.getAddress())
    await (await klab.setExtension(await paint.getAddress(), true)).wait()
    await (await paint.setArtist(artist.address, true)).wait()
    const make = async (name, price, editions) => {
      await (await paint.connect(artist).startSkin(name, 150)).wait()
      const id = Number(await paint.skinCount())
      await (await paint.connect(artist).addToSkin(id, RUNS)).wait()
      await (await paint.connect(artist).finishSkin(id, IMG, price, editions)).wait()
      return id
    }
    open = await make('Open Sky', 0, 0)
    edition = await make('Night Garden', ETH('0.01'), 2)
  })

  it('refuses a price on an open skin', async () => {
    await (await paint.connect(artist).startSkin('Priced Open', 150)).wait()
    const id = Number(await paint.skinCount())
    await (await paint.connect(artist).addToSkin(id, RUNS)).wait()
    await expect(paint.connect(artist).finishSkin(id, IMG, ETH('0.01'), 0)).to.be.revertedWithCustomError(paint, 'BadEdition')
  })

  it('takes a skin in at most MAX_SKIN_PARTS parts, so many tiny parts can never price tokenURI out of the gas cap', async () => {
    await (await paint.connect(artist).startSkin('Tiny Parts', 150)).wait()
    const id = Number(await paint.skinCount())
    for (let i = 0; i < 4; i++) await (await paint.connect(artist).addToSkin(id, '0x01')).wait()
    await expect(paint.connect(artist).addToSkin(id, '0x01')).to.be.revertedWithCustomError(paint, 'TooBig')
  })

  it('keeps open skins at the gas only, and gives every tip whole to the artist', async () => {
    await expect(paint.connect(alice).applySkin(7, open, 0)).to.emit(paint, 'Painted').and.not.to.emit(paint, 'Tipped')
    expect(await paint.earnings(artist.address)).to.equal(0n)
    await expect(paint.connect(alice).applySkin(7, open, ETH('0.003'), { value: ETH('0.003') }))
      .to.emit(paint, 'Tipped').withArgs(7, open, artist.address, ETH('0.003'))
    expect(await paint.earnings(artist.address)).to.equal(ETH('0.003'))
    expect(await paint.houseEarnings()).to.equal(0n)
  })

  it('sells an edition once per K1N0, at its price, with THE K.LAB keeping its fee only on the price', async () => {
    expect(await paint.skinSale(edition)).to.deep.equal([ETH('0.01'), 2n, 0n])
    await expect(paint.connect(alice).applySkin(7, edition, 0, { value: ETH('0.009') })).to.be.revertedWithCustomError(paint, 'WrongPrice')
    await expect(paint.connect(alice).applySkin(7, edition, 0, { value: ETH('0.011') })).to.be.revertedWithCustomError(paint, 'WrongPrice') // exactly the price + the tip
    const before = await paint.earnings(artist.address)
    await expect(paint.connect(alice).applySkin(7, edition, ETH('0.002'), { value: ETH('0.012') })) // the price and a tip
      .to.emit(paint, 'EditionBought').withArgs(7, edition, 1, ETH('0.01'))
      .and.to.emit(paint, 'Tipped').withArgs(7, edition, artist.address, ETH('0.002'))
    expect(await paint.editionOf(7, edition)).to.equal(1n)
    expect(await paint.houseEarnings()).to.equal(ETH('0.001')) // 10% of the price
    expect((await paint.earnings(artist.address)) - before).to.equal(ETH('0.011')) // 90% of the price + the whole tip
  })

  it('lets that K1N0 wear it again for the gas only, also after going back to the clay', async () => {
    await (await paint.connect(alice).applySkin(7, open, 0)).wait()
    await (await paint.connect(alice).clear(7)).wait()
    await expect(paint.connect(alice).applySkin(7, edition, 0)).to.emit(paint, 'Painted').and.not.to.emit(paint, 'EditionBought')
    expect((await paint.skinSale(edition))[2]).to.equal(1n)
  })

  it('gives the right to the K1N0, not the wallet: its next holder keeps it, another K1N0 of the same wallet does not', async () => {
    await (await klab.connect(alice).transferFrom(alice.address, bob.address, 7)).wait()
    await (await paint.connect(bob).clear(7)).wait()
    await expect(paint.connect(bob).applySkin(7, edition, 0)).not.to.emit(paint, 'EditionBought')
    await expect(paint.connect(alice).applySkin(8, edition, 0)).to.be.revertedWithCustomError(paint, 'WrongPrice')
  })

  it('has no market for skins: nothing in the contract can move, sell or hand one over; only the K1N0 is an NFT', async () => {
    const { abi } = await require('hardhat').artifacts.readArtifact('KLabPaint')
    const names = abi.filter(x => x.type === 'function').map(x => x.name)
    for (const n of names) expect(n, n).not.to.match(/transfer|approve|approval|move|gift|resell|list|ownerOf|balanceOf|supportsInterface|uri/i)
    // everything that writes, by name: a new one must be looked at with this rule in mind
    expect(abi.filter(x => x.type === 'function' && !/view|pure/.test(x.stateMutability)).map(x => x.name).sort()).to.deep.equal(
      ['addToSkin', 'applySkin', 'clear', 'finishSkin', 'lowerPrice', 'paint', 'setArtist', 'setFee', 'startSkin', 'withdraw', 'withdrawHouse'])
    expect(abi.some(x => x.type === 'event' && /^(Transfer|Approval)/.test(x.name))).to.equal(false)
    // the holder it was bought by, once the K1N0 is gone, has nothing left: not to wear, not to take off
    await expect(paint.connect(alice).applySkin(7, edition, 0)).to.be.revertedWithCustomError(paint, 'NotHolder')
    await expect(paint.connect(alice).clear(7)).to.be.revertedWithCustomError(paint, 'NotHolder')
  })

  it('stays on the K1N0 when it goes through the reveal contract to become an agent', async () => {
    const f = n => ethers.getContractFactory(n)
    const pass = await (await f('MockPass721')).deploy()
    const adapter = await (await f('MockAdapter')).deploy()
    const redeem = await (await f('KLabPassRedeem')).deploy(await klab.getAddress(), await pass.getAddress(), false, await adapter.getAddress())
    const before = [await paint.paintOf(7), await paint.imageOf(7), await paint.editionOf(7, edition)]
    await (await klab.connect(bob)['safeTransferFrom(address,address,uint256)'](bob.address, await redeem.getAddress(), 7)).wait()
    expect(await klab.ownerOf(7)).to.equal(bob.address)
    expect((await redeem.agentOf(7))[0]).to.equal(true)
    expect([await paint.paintOf(7), await paint.imageOf(7), await paint.editionOf(7, edition)]).to.deep.equal(before)
    expect(before[2]).to.equal(1n)
  })

  it('stops at its number of editions', async () => {
    await expect(paint.connect(alice).applySkin(8, edition, 0, { value: ETH('0.01') })).to.emit(paint, 'EditionBought').withArgs(8, edition, 2, ETH('0.01'))
    await expect(paint.connect(bob).applySkin(9, edition, 0, { value: ETH('0.01') })).to.be.revertedWithCustomError(paint, 'SoldOut')
    await expect(paint.connect(bob).applySkin(7, edition, 0)).to.emit(paint, 'Painted') // holders of an edition still wear it
  })

  it('lets only the artist lower a price, never raise it', async () => {
    await expect(paint.connect(bob).lowerPrice(edition, ETH('0.005'))).to.be.revertedWithCustomError(paint, 'NotArtist')
    await expect(paint.connect(artist).lowerPrice(edition, ETH('0.02'))).to.be.revertedWithCustomError(paint, 'WrongPrice')
    await expect(paint.connect(artist).lowerPrice(open, 0)).to.be.revertedWithCustomError(paint, 'WrongPrice')
    await expect(paint.connect(artist).lowerPrice(edition, ETH('0.005'))).to.emit(paint, 'PriceLowered').withArgs(edition, ETH('0.005'))
    // a buyer who saw the old price pays nothing more than they saw: the transaction fails
    await (await paint.connect(artist).startSkin('Lowered', 150)).wait()
    const lo = Number(await paint.skinCount())
    await (await paint.connect(artist).addToSkin(lo, RUNS)).wait()
    await (await paint.connect(artist).finishSkin(lo, IMG, ETH('0.02'), 3)).wait()
    await (await paint.connect(artist).lowerPrice(lo, ETH('0.01'))).wait()
    await expect(paint.connect(bob).applySkin(9, lo, 0, { value: ETH('0.02') })).to.be.revertedWithCustomError(paint, 'WrongPrice')
  })

  it('caps THE K.LAB fee at 10% for ever, set by THE K.LAB owner only', async () => {
    await expect(paint.connect(alice).setFee(500)).to.be.revertedWithCustomError(paint, 'NotOwner')
    await expect(paint.setFee(1001)).to.be.revertedWithCustomError(paint, 'BadFee')
    await expect(paint.setFee(500)).to.emit(paint, 'FeeSet').withArgs(500)
    expect(await paint.skinFee(edition)).to.equal(1000n) // a published skin keeps the fee it was finished with
    await (await paint.connect(artist).startSkin('Half Fee', 150)).wait()
    const id = Number(await paint.skinCount())
    await (await paint.connect(artist).addToSkin(id, RUNS)).wait()
    await (await paint.connect(artist).finishSkin(id, IMG, ETH('0.01'), 5)).wait()
    const h = await paint.houseEarnings()
    await (await paint.connect(bob).applySkin(9, id, 0, { value: ETH('0.01') })).wait()
    expect((await paint.houseEarnings()) - h).to.equal(ETH('0.0005'))
    await (await paint.setFee(1000)).wait()
  })

  it('pays out by withdrawal: artists (also once removed), and THE K.LAB to its owner', async () => {
    await (await paint.setArtist(artist.address, false)).wait()
    const owed = await paint.earnings(artist.address)
    expect(owed).to.be.greaterThan(0n)
    await expect(paint.connect(artist).withdraw(ethers.ZeroAddress)).to.be.revertedWithCustomError(paint, 'SendFailed') // never burnt by mistake
    await expect(paint.connect(artist).withdraw(bob.address)).to.changeEtherBalances([bob, paint], [owed, -owed]) // to any address of theirs
    expect(await paint.earnings(artist.address)).to.equal(0n)
    await expect(paint.connect(artist).withdraw(artist.address)).to.be.revertedWithCustomError(paint, 'NothingToWithdraw')
    const house = await paint.houseEarnings()
    await expect(paint.connect(alice).withdrawHouse()).to.be.revertedWithCustomError(paint, 'NotOwner')
    await expect(paint.withdrawHouse()).to.changeEtherBalances([owner, paint], [house, -house])
    expect(await ethers.provider.getBalance(await paint.getAddress())).to.equal(0n)
  })
})
