// KLabPassRedeem: a K1N0 Pass (OpenSea drop) becomes a K1N0 of its holder's design, in one transaction.
const { expect } = require('chai')
const { ethers } = require('hardhat')

const LOGO = '0x00030202'
const LOOK0 = '0x0000000001004a64'
const C = (...i) => '0x' + i.map(v => v.toString(16).padStart(2, '0')).join('')
const coder = ethers.AbiCoder.defaultAbiCoder()
const design = (colours, id, title = '', look = LOOK0) => coder.encode(['bytes4', 'string', 'bytes8', 'uint256'], [colours, title, look, id])
const SAFE721 = 'safeTransferFrom(address,address,uint256,bytes)'

describe('KLabPassRedeem · pass → K1N0', function () {
  this.timeout(180000)
  let klab, pass, redeem, pass1155, redeem1155, owner, alice, bob

  before(async () => {
    ;[owner, alice, bob] = await ethers.getSigners()
    const f = n => ethers.getContractFactory(n)
    const bg = await (await f('KLabArtBg')).deploy()
    const art = await (await f('KLabArt3D')).deploy(await bg.getAddress())
    const viewer = await (await f('KLabViewer')).deploy()
    const renderer = await (await f('KLabRenderer')).deploy(await art.getAddress(), await viewer.getAddress())
    klab = await (await f('KLab')).deploy(await renderer.getAddress(), owner.address, LOGO, 'K4NCUN0')
    pass = await (await f('MockPass721')).deploy()
    redeem = await (await f('KLabPassRedeem')).deploy(await klab.getAddress(), await pass.getAddress(), false, ethers.ZeroAddress)
    pass1155 = await (await f('MockPass1155')).deploy()
    redeem1155 = await (await f('KLabPassRedeem')).deploy(await klab.getAddress(), await pass1155.getAddress(), true, ethers.ZeroAddress)
    await pass.mint(alice.address, 5) // passes #1-#5
    await pass1155.mint(alice.address, 1, 3)
  })

  it('needs THE K.LAB to approve it as an extension: before that the pass stays put', async () => {
    const r = await redeem.getAddress()
    await expect(pass.connect(alice)[SAFE721](alice.address, r, 1, design(C(4, 2, 15, 15), 7))).to.be.revertedWithCustomError(klab, 'NotAuthorized')
    expect(await pass.ownerOf(1)).to.equal(alice.address)
    await (await klab.setExtension(r, true)).wait()
    await (await klab.setExtension(await redeem1155.getAddress(), true)).wait()
  })

  it('reveals: the pass stays in the contract, the holder gets the K1N0 they designed (mint closed)', async () => {
    expect(await klab.mintOpen()).to.equal(false)
    await expect(klab.connect(alice).mint(C(4, 2, 15, 15), '', LOOK0, 7, { value: ethers.parseEther('0.0024') })).to.be.revertedWithCustomError(klab, 'MintClosed')
    const r = await redeem.getAddress()
    const look = '0x0601010102004a64'
    await expect(pass.connect(alice)[SAFE721](alice.address, r, 1, design(C(4, 2, 15, 15), 7, 'First reveal', look)))
      .to.emit(redeem, 'Redeemed').withArgs(1, 7, alice.address)
    expect(await klab.ownerOf(7)).to.equal(alice.address)
    expect(await klab.coloursOf(7)).to.equal(C(4, 2, 15, 15))
    expect(await klab.titleOf(7)).to.equal('First reveal')
    expect(await klab.lookOf(7)).to.equal(look)
    expect(await pass.ownerOf(1)).to.equal(r)
    expect(await redeem.k1n0Of(1)).to.deep.equal([true, 7n])
    expect(await redeem.k1n0Of(2)).to.deep.equal([false, 0n])
    expect(await redeem.redeemed()).to.equal(1n)
  })

  it('undoes everything when the design cannot be minted: the pass stays with its holder', async () => {
    const r = await redeem.getAddress()
    const send = d => pass.connect(alice)[SAFE721](alice.address, r, 2, d)
    await expect(send(design(C(4, 2, 15, 15), 8))).to.be.revertedWithCustomError(klab, 'ColoursTaken') // colours of #7
    await expect(send(design(C(4, 3, 15, 15), 7))).to.be.revertedWithCustomError(klab, 'NumberTaken')
    await expect(send(design(C(4, 3, 15, 15), 0))).to.be.revertedWithCustomError(klab, 'BadNumber') // #0 is the logo
    await expect(send(design(C(4, 3, 15, 15), 8363))).to.be.revertedWithCustomError(klab, 'BadNumber')
    await expect(send(design(C(1, 3, 15, 15), 8))).to.be.revertedWithCustomError(klab, 'BadColours') // ink background
    await expect(send(design(C(4, 3, 15, 15), 8, 'K4NCUN0'))).to.be.revertedWithCustomError(klab, 'BadTitle')
    await expect(send('0x1234')).to.be.reverted // no design
    await expect(send('0x')).to.be.reverted
    expect(await pass.ownerOf(2)).to.equal(alice.address)
    expect(await redeem.redeemed()).to.equal(1n)
  })

  it('gives the K1N0 to the holder even when an approved app sends the pass', async () => {
    await (await pass.connect(alice).setApprovalForAll(bob.address, true)).wait()
    await (await pass.connect(bob)[SAFE721](alice.address, await redeem.getAddress(), 2, design(C(4, 3, 15, 15), 8))).wait()
    expect(await klab.ownerOf(8)).to.equal(alice.address)
  })

  it('takes only the real pass, sent through the pass contract', async () => {
    await expect(redeem.connect(alice).onERC721Received(alice.address, alice.address, 3, design(C(4, 5, 15, 15), 9))).to.be.revertedWithCustomError(redeem, 'NotThePass')
    const fake = await (await ethers.getContractFactory('MockPass721')).deploy()
    await fake.mint(alice.address, 1)
    await expect(fake.connect(alice)[SAFE721](alice.address, await redeem.getAddress(), 1, design(C(4, 5, 15, 15), 9))).to.be.revertedWithCustomError(redeem, 'NotThePass')
    await expect(redeem1155.connect(alice).onERC1155Received(alice.address, alice.address, 1, 1, design(C(4, 5, 15, 15), 9))).to.be.revertedWithCustomError(redeem1155, 'NotThePass')
    expect(await klab.isAvailable(9)).to.equal(true)
  })

  it('a pass sent without a design can be given back by the owner only; a redeemed one never', async () => {
    const r = await redeem.getAddress()
    await (await pass.connect(alice).transferFrom(alice.address, r, 3)).wait() // by mistake: no K1N0
    await expect(redeem.connect(alice).returnPass(3, alice.address)).to.be.revertedWithCustomError(redeem, 'NotOwner')
    await expect(redeem.returnPass(1, owner.address)).to.be.revertedWithCustomError(redeem, 'AlreadyRedeemed')
    await expect(redeem.returnPass(4, alice.address)).to.be.revertedWithCustomError(redeem, 'NotHere') // still alice's
    await expect(redeem.returnPass(3, alice.address)).to.emit(redeem, 'PassReturned').withArgs(3, alice.address)
    expect(await pass.ownerOf(3)).to.equal(alice.address)
  })

  it('works with an ERC-1155 pass, one at a time', async () => {
    const r = await redeem1155.getAddress()
    await expect(pass1155.connect(alice).safeTransferFrom(alice.address, r, 1, 2, design(C(4, 6, 15, 15), 10))).to.be.revertedWithCustomError(redeem1155, 'OnePassAtATime')
    await expect(pass1155.connect(alice).safeBatchTransferFrom(alice.address, r, [1], [1], design(C(4, 6, 15, 15), 10))).to.be.revertedWithCustomError(redeem1155, 'OnePassAtATime')
    await expect(pass1155.connect(alice).safeTransferFrom(alice.address, r, 1, 1, design(C(4, 6, 15, 15), 10)))
      .to.emit(redeem1155, 'Redeemed').withArgs(1, 10, alice.address)
    expect(await klab.ownerOf(10)).to.equal(alice.address)
    expect(await pass1155.balanceOf(1, alice.address)).to.equal(2n)
    expect(await pass1155.balanceOf(1, r)).to.equal(1n)
    await expect(redeem1155.returnPass(1, alice.address)).to.be.revertedWithCustomError(redeem1155, 'NotHere')
  })

  it('stops when the owner removes the extension', async () => {
    await (await klab.setExtension(await redeem.getAddress(), false)).wait()
    await expect(pass.connect(alice)[SAFE721](alice.address, await redeem.getAddress(), 4, design(C(4, 7, 15, 15), 11))).to.be.revertedWithCustomError(klab, 'NotAuthorized')
    expect(await pass.ownerOf(4)).to.equal(alice.address)
  })

  it('says which receivers it is (ERC-165)', async () => {
    expect(await redeem.supportsInterface('0x150b7a02')).to.equal(true)
    expect(await redeem.supportsInterface('0x4e2312e0')).to.equal(true)
    expect(await redeem.supportsInterface('0xffffffff')).to.equal(false)
  })
})
