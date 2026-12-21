// KLabPaint (K PAINT): holders paint their K1N0 or apply an artist's skin; data kept as contract code.
const { expect } = require('chai')
const { ethers } = require('hardhat')

const PRICE = ethers.parseEther('0.0024')
const LOGO = '0x00030202'
const LOOK0 = '0x0000000001004a64'
const C = (...i) => '0x' + i.map(v => v.toString(16).padStart(2, '0')).join('')
const run = (slot, n) => { // n = 31 then the rest in 1-3 bytes of 7 bits
  if (n <= 31) return [slot << 5 | (n - 1)]
  const out = [slot << 5 | 31]
  let v = n - 32
  for (let i = 0; i < 2 && v >= 128; i++, v >>>= 7) out.push((v & 127) | 128)
  return [...out, v]
}
const enc = runs => '0x' + Buffer.from(runs.flatMap(([s, n]) => run(s, n))).toString('hex')
// an image (the pixels of a BMP in RLE8, made by the painting tool): here any rows, then the end (0 1)
const { chunkOfSize: img } = require('../art3d/png-idat.cjs')
const IMG = img(40) // a PNG IDAT chunk (here its size only matters)

describe('KLabPaint · K PAINT', function () {
  this.timeout(180000)
  let klab, paint, owner, alice, bob, artist

  before(async () => {
    ;[owner, alice, bob, artist] = await ethers.getSigners()
    const f = n => ethers.getContractFactory(n)
    const bg = await (await f('KLabArtBg')).deploy()
    const art = await (await f('KLabArt3D')).deploy(await bg.getAddress())
    const r3 = await (await f('KLabRenderer3')).deploy(await art.getAddress())
    klab = await (await f('KLab')).deploy(await r3.getAddress(), owner.address, LOGO, 'K4NCUN0')
    await (await klab.setMintOpen(true)).wait()
    await (await klab.connect(alice).mint(C(4, 2, 15, 15), '', LOOK0, 7, { value: PRICE })).wait()
    paint = await (await f('KLabPaint')).deploy(await klab.getAddress())
    await (await klab.setExtension(await paint.getAddress(), true)).wait()
  })

  it('sizes the 30 faces like the Lab (integer maths)', async () => {
    expect((await paint.faceSize(0, 35)).map(Number)).to.deep.equal([127, 35])   // bar top 3.62 x 1.0
    expect((await paint.faceSize(1, 35)).map(Number)).to.deep.equal([127, 22])   // bar front 3.62 x 0.62
    expect((await paint.faceSize(3, 35)).map(Number)).to.deep.equal([35, 22])    // bar right 1.0 x 0.62
    expect((await paint.faceSize(10, 35)).map(Number)).to.deep.equal([35, 35])   // block top
    expect((await paint.faceSize(11, 35)).map(Number)).to.deep.equal([35, 28])   // block front 1.0 x 0.8
    expect((await paint.faceSize(29, 300)).map(Number)).to.deep.equal([300, 240])
    expect(await paint.maxBytes(35)).to.equal(BigInt(2 * (127 * 35 + 2 * 127 * 22 + 2 * 35 * 22) + 4 * (35 * 35 + 4 * 35 * 28)))
  })

  it('lets the holder paint, and only the holder (or a look operator)', async () => {
    const data = enc([[1, 4000], [2, 300], [0, 1000]])
    await expect(paint.connect(bob).paint(7, data, IMG)).to.be.revertedWithCustomError(paint, 'NotHolder')
    await expect(paint.connect(alice).paint(7, '0x', IMG)).to.be.revertedWithCustomError(paint, 'NoData')
    await expect(paint.connect(alice).paint(7, data, IMG))
      .to.emit(paint, 'Painted').withArgs(7, alice.address, 0, 70, (data.length - 2) / 2)
      .and.to.emit(klab, 'MetadataUpdate').withArgs(7)
    const p = await paint.paintOf(7)
    expect([p.density, p.data, p.skin, p.by]).to.deep.equal([70n, data, 0n, alice.address])
    expect(await paint.imageOf(7)).to.equal(IMG)
    await expect(paint.connect(alice).paint(7, data, '0x0301')).to.be.revertedWithCustomError(paint, 'BadImage')
    await expect(paint.connect(alice).paint(7, data, '0x')).to.be.revertedWithCustomError(paint, 'BadImage')
    await expect(paint.connect(alice).paint(7, data, img(20002))).to.be.revertedWithCustomError(paint, 'TooBig')
    await (await klab.connect(alice).setLookOperator(bob.address, true)).wait()
    await expect(paint.connect(bob).paint(7, enc([[3, 10]]), IMG)).to.emit(paint, 'Painted')
    await (await klab.connect(alice).setLookOperator(bob.address, false)).wait()
  })

  it('keeps a paint up to its limit and reads it back whole, refuses more', async () => {
    const runs = []
    for (let i = 0; i < 16000; i++) runs.push([i % 5, 1]) // 16,000 one-pixel runs: the most a holder's paint weighs
    const data = enc(runs)
    await (await paint.connect(alice).paint(7, data, IMG)).wait()
    expect((await paint.paintOf(7)).data).to.equal(data)
    await expect(paint.connect(alice).paint(7, data + '20', IMG)).to.be.revertedWithCustomError(paint, 'TooBig')
    await (await paint.connect(alice).paint(7, data, img(16000))).wait() // 16,000 + 16,000: the most there is
    await expect(paint.connect(alice).paint(7, data, img(16002))).to.be.revertedWithCustomError(paint, 'TooBig')
  })

  it('keeps a skin within its limit', async () => {
    await (await paint.setArtist(owner.address, true)).wait()
    await (await paint.startSkin('Limit', 300)).wait()
    const id = Number(await paint.skinCount())
    await (await paint.addToSkin(id, '0x' + '1e'.repeat(24000))).wait()
    await expect(paint.addToSkin(id, '0x1e')).to.be.revertedWithCustomError(paint, 'TooBig')
    // its 70 px version, for the image: needed, and no bigger than a holder's paint
    // its image: a whole bitmap (ending 0 1), and light
    await expect(paint.finishSkin(id, '0x', 0, 0)).to.be.revertedWithCustomError(paint, 'BadImage')
    await expect(paint.finishSkin(id, '0x' + '00'.repeat(11), 0, 0)).to.be.revertedWithCustomError(paint, 'BadImage') // shorter than a chunk
    await expect(paint.finishSkin(id, img(40).replace('49444154', '49454e44'), 0, 0)).to.be.revertedWithCustomError(paint, 'BadImage') // not IDAT
    await expect(paint.finishSkin(id, img(40) + '00', 0, 0)).to.be.revertedWithCustomError(paint, 'BadImage') // its length is wrong
    await expect(paint.finishSkin(id, img(8002), 0, 0)).to.be.revertedWithCustomError(paint, 'TooBig') // 24,000 + 8,002 > 32,000
    await (await paint.finishSkin(id, img(8000), 0, 0)).wait()
    await (await paint.setArtist(owner.address, false)).wait()
  })

  it('keeps a later format (first byte 0xFF, reserved for merged K1N0) like any other paint', async () => {
    const later = '0xff' + '21'.repeat(40)
    await (await paint.connect(alice).paint(7, later, IMG)).wait()
    expect((await paint.paintOf(7)).data).to.equal(later)
  })

  it('clears back to the clay', async () => {
    await expect(paint.connect(bob).clear(7)).to.be.revertedWithCustomError(paint, 'NotHolder')
    await expect(paint.connect(alice).clear(7)).to.emit(paint, 'Cleared').withArgs(7, alice.address).and.to.emit(klab, 'MetadataUpdate')
    const p = await paint.paintOf(7)
    expect([p.density, p.data]).to.deep.equal([0n, '0x'])
    expect(await paint.imageOf(7)).to.equal('0x')
  })

  it('lets only approved artists publish skins, in parts, then never changes them', async () => {
    await expect(paint.connect(artist).startSkin('Skin', 150)).to.be.revertedWithCustomError(paint, 'NotArtist')
    await expect(paint.connect(alice).setArtist(artist.address, true)).to.be.revertedWithCustomError(paint, 'NotOwner')
    await expect(paint.setArtist(artist.address, true)).to.emit(paint, 'ArtistSet').withArgs(artist.address, true)
    await expect(paint.connect(artist).startSkin('Skin', 20)).to.be.revertedWithCustomError(paint, 'BadDensity')
    await expect(paint.connect(artist).startSkin('Skin', 301)).to.be.revertedWithCustomError(paint, 'BadDensity')
    await expect(paint.connect(artist).startSkin('Bad "name"', 150)).to.be.revertedWithCustomError(paint, 'BadName')
    for (const bad of ['<img src=x>', '[x](http://a)', 'a & b', 'Ünïcode', '`code`']) await expect(paint.connect(artist).startSkin(bad, 150)).to.be.revertedWithCustomError(paint, 'BadName')
    await expect(paint.connect(artist).startSkin('Night Garden', 150)).to.emit(paint, 'SkinStarted').withArgs(2, artist.address, 'Night Garden', 150)
    const a = enc([[1, 20000]]), b = enc([[2, 5000], [4, 99]]), skinImg = img(40)
    await (await paint.connect(artist).addToSkin(2, a)).wait()
    await expect(paint.connect(alice).addToSkin(2, b)).to.be.revertedWithCustomError(paint, 'NotArtist')
    await (await paint.connect(artist).addToSkin(2, b)).wait()
    await expect(paint.connect(alice).applySkin(7, 2, 0)).to.be.revertedWithCustomError(paint, 'SkinNotFinished')
    expect(await paint.skinImage(2)).to.equal('0x')
    await expect(paint.connect(alice).finishSkin(2, skinImg, 0, 0)).to.be.revertedWithCustomError(paint, 'NotArtist')
    await expect(paint.connect(artist).finishSkin(2, skinImg, 0, 0)).to.emit(paint, 'SkinFinished')
    await expect(paint.connect(artist).finishSkin(2, skinImg, 0, 0)).to.be.revertedWithCustomError(paint, 'SkinFinishedAlready')
    expect(await paint.skinImage(2)).to.equal(skinImg)
    await expect(paint.connect(artist).addToSkin(2, b)).to.be.revertedWithCustomError(paint, 'SkinFinishedAlready')
    expect(await paint.skinData(2)).to.equal(a + b.slice(2))
    const info = await paint.skinInfo(2)
    expect([info.artist, info.name, info.density, info.finished]).to.deep.equal([artist.address, 'Night Garden', 150n, true])
    // names: the K1N0 title characters; an artist removed before finishing finishes nothing
    await (await paint.connect(artist).startSkin("It's K1N0 #1 - a_b.c!", 150)).wait()
    const late = Number(await paint.skinCount())
    await (await paint.connect(artist).addToSkin(late, enc([[1, 10]]))).wait()
    await (await paint.setArtist(artist.address, false)).wait()
    await expect(paint.connect(artist).finishSkin(late, img(40), 0, 0)).to.be.revertedWithCustomError(paint, 'NotArtist')
    await (await paint.setArtist(artist.address, true)).wait()
  })

  it('lets any holder apply a finished skin for free, and keeps the paint when the K1N0 changes hands', async () => {
    await expect(paint.connect(alice).applySkin(7, 99, 0)).to.be.revertedWithCustomError(paint, 'NoSkin')
    await expect(paint.connect(alice).applySkin(7, 2, 0)).to.emit(paint, 'Painted').withArgs(7, alice.address, 2, 150, 0)
    const p = await paint.paintOf(7)
    expect([p.density, p.skin]).to.deep.equal([150n, 2n])
    expect(p.data).to.equal(await paint.skinData(2))
    expect(await paint.imageOf(7)).to.equal(await paint.skinImage(2)) // the image is the skin's
    await (await klab.connect(alice).transferFrom(alice.address, bob.address, 7)).wait()
    expect((await paint.paintOf(7)).skin).to.equal(2n)
    await expect(paint.connect(alice).clear(7)).to.be.revertedWithCustomError(paint, 'NotHolder')
    // an artist removed later: their finished skins stay
    await (await paint.setArtist(artist.address, false)).wait()
    expect((await paint.paintOf(7)).skin).to.equal(2n)
  })

  it('still paints if it is not (or no longer) an extension: no refresh, no failure', async () => {
    await (await klab.setExtension(await paint.getAddress(), false)).wait()
    await expect(paint.connect(bob).paint(7, enc([[2, 50]]), IMG)).to.emit(paint, 'Painted').and.not.to.emit(klab, 'MetadataUpdate')
  })
})
