// KLabPassRedeem: every K1N0 is born an agent NFT with its own wallet, and nothing about it can stop a reveal.
const { expect } = require('chai')
const { ethers, network } = require('hardhat')

const LOOK0 = '0x0000000001004a64'
const C = (...i) => '0x' + i.map(v => v.toString(16).padStart(2, '0')).join('')
const design = (colours, id, title = '') => ethers.AbiCoder.defaultAbiCoder().encode(['bytes4', 'string', 'bytes8', 'uint256'], [colours, title, LOOK0, id])
const SAFE = 'safeTransferFrom(address,address,uint256,bytes)'
const SAFE3 = 'safeTransferFrom(address,address,uint256)'
const MODE = { works: 0, reverts: 1, noAnswer: 2, burnsGas: 3, hugeNumber: 4 }

describe('KLabPassRedeem · agents', function () {
  this.timeout(180000)
  let klab, pass, adapter, redeem, r, owner, alice, bob
  const reveal = (passId, colours, id, opt = {}) => pass.connect(alice)[SAFE](alice.address, r, passId, design(colours, id), opt)

  before(async () => {
    ;[owner, alice, bob] = await ethers.getSigners()
    const f = n => ethers.getContractFactory(n)
    const bg = await (await f('KLabArtBg')).deploy()
    const art = await (await f('KLabArt3D')).deploy(await bg.getAddress())
    const viewer = await (await f('KLabViewer')).deploy()
    const renderer = await (await f('KLabRenderer')).deploy(await art.getAddress(), await viewer.getAddress())
    klab = await (await f('KLab')).deploy(await renderer.getAddress(), owner.address, '0x00030202', 'K4NCUN0')
    pass = await (await f('MockPass721')).deploy()
    adapter = await (await f('MockAdapter')).deploy()
    redeem = await (await f('KLabPassRedeem')).deploy(await klab.getAddress(), await pass.getAddress(), false, await adapter.getAddress())
    r = await redeem.getAddress()
    await (await klab.setExtension(r, true)).wait()
    await pass.mint(alice.address, 12)
  })

  it('reveals and registers in one transaction: the holder gets the K1N0 and controls its agent', async () => {
    await expect(reveal(1, C(4, 2, 15, 15), 4334)).to.emit(redeem, 'Redeemed').withArgs(1, 4334, alice.address).and.to.emit(redeem, 'Awake').withArgs(4334, 0)
    expect(await klab.ownerOf(4334)).to.equal(alice.address)
    expect(await klab.balanceOf(r)).to.equal(0n)
    expect(await redeem.agentOf(4334)).to.deep.equal([true, 0n]) // agent #0 is an agent
    expect(await redeem.revealedBy(4334)).to.equal(alice.address)
    expect(await adapter.uriOf(0)).to.equal('https://k1n0.art/agent/4334')
    expect(await adapter.isController(0, alice.address)).to.equal(true)
    await (await klab.connect(alice).transferFrom(alice.address, bob.address, 4334)).wait()
    expect(await adapter.isController(0, bob.address)).to.equal(true)
    expect(await adapter.isController(0, alice.address)).to.equal(false)
    expect(await redeem.revealedBy(4334)).to.equal(alice.address) // who made it never changes
  })

  it('whatever the adapter does, the K1N0 is revealed', async () => {
    let passId = 2
    for (const [name, mode] of Object.entries(MODE).slice(1)) {
      await (await adapter.setMode(mode)).wait()
      const id = 20 + passId
      await expect(reveal(passId, C(4, 2, 15, 5 + passId), id), name).to.emit(redeem, 'NotAwake').withArgs(id)
      expect(await klab.ownerOf(id), name).to.equal(alice.address)
      expect(await redeem.agentOf(id), name).to.deep.equal([false, 0n])
      expect(await redeem.revealedBy(id), name).to.equal(alice.address)
      passId++
    }
    await (await adapter.setMode(MODE.works)).wait()
  })

  it('never leaves the agent out for lack of gas: the lowest gas that works registers it', async () => {
    const data = [alice.address, r, 6, design(C(4, 3, 15, 2), 60)]
    const gas = await pass.connect(alice)[SAFE].estimateGas(...data)
    await (await pass.connect(alice)[SAFE](...data, { gasLimit: gas })).wait()
    expect((await redeem.agentOf(60))[0]).to.equal(true)
    // well below it: nothing happens, the pass stays
    await expect(reveal(7, C(4, 3, 15, 3), 61, { gasLimit: 450_000 })).to.be.reverted
    expect(await pass.ownerOf(7)).to.equal(alice.address)
  })

  it('wakes a K1N0 that has no agent: sent here, it comes straight back', async () => {
    const before = await klab.looksCount(22)
    await expect(klab.connect(alice)[SAFE3](alice.address, r, 22)).to.emit(redeem, 'Awake')
    expect(await klab.ownerOf(22)).to.equal(alice.address)
    expect((await redeem.agentOf(22))[0]).to.equal(true)
    expect(await redeem.revealedBy(22)).to.equal(alice.address)
    expect(await klab.looksCount(22)).to.equal(before)
    // once only, and all or nothing
    await expect(klab.connect(alice)[SAFE3](alice.address, r, 22)).to.be.revertedWithCustomError(redeem, 'AlreadyAwake')
    await (await adapter.setMode(MODE.reverts)).wait()
    await expect(klab.connect(alice)[SAFE3](alice.address, r, 23)).to.be.revertedWithCustomError(redeem, 'CannotWake')
    expect(await klab.ownerOf(23)).to.equal(alice.address)
    await (await adapter.setMode(MODE.works)).wait()
    // #0 (not revealed here) can have one too
    await (await klab[SAFE3](owner.address, r, 0)).wait()
    expect(await klab.ownerOf(0)).to.equal(owner.address)
    expect((await redeem.agentOf(0))[0]).to.equal(true)
    expect(await redeem.revealedBy(0)).to.equal(ethers.ZeroAddress)
  })

  it('an approved app that sends a K1N0 here never gets it: it goes back to its holder', async () => {
    await (await klab.connect(alice).setApprovalForAll(bob.address, true)).wait()
    await (await klab.connect(bob)[SAFE3](alice.address, r, 24)).wait()
    expect(await klab.ownerOf(24)).to.equal(alice.address)
    await (await klab.connect(alice).setApprovalForAll(bob.address, false)).wait()
  })

  it('a stranger cannot fake a wake or a reveal', async () => {
    await expect(redeem.connect(bob).onERC721Received(bob.address, bob.address, 25, '0x')).to.be.revertedWithCustomError(redeem, 'NotThePass')
  })

  it('a K1N0 sent with a plain transferFrom can be given back by the owner only', async () => {
    await (await klab.connect(alice).transferFrom(alice.address, r, 25)).wait()
    await expect(redeem.connect(alice).returnK1N0(25, alice.address)).to.be.revertedWithCustomError(redeem, 'NotOwner')
    await expect(redeem.returnK1N0(24, owner.address)).to.be.revertedWithCustomError(klab, 'WrongFrom') // alice's, not here
    await expect(redeem.returnK1N0(25, alice.address)).to.emit(redeem, 'K1N0Returned').withArgs(25, alice.address)
    expect(await klab.ownerOf(25)).to.equal(alice.address)
  })

  it('refuses a wrong setup', async () => {
    const f = await ethers.getContractFactory('KLabPassRedeem')
    const k = await klab.getAddress()
    await expect(f.deploy(k, await pass.getAddress(), false, bob.address)).to.be.revertedWithCustomError(redeem, 'CannotWake')
    await expect(f.deploy(k, k, false, ethers.ZeroAddress)).to.be.revertedWithCustomError(redeem, 'NotThePass')
  })
})
