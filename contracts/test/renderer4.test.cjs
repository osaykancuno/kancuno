// KLabRenderer4 (update 6): the same art as update 5, plus permanent rarity traits (Head, Number, Revealed).
const { expect } = require('chai')
const { ethers } = require('hardhat')

const PRICE = ethers.parseEther('0.0024')
const LOGO = '0x00030202'
const LOOK0 = '0x0000000001004a64'
const C = (...i) => '0x' + i.map(v => v.toString(16).padStart(2, '0')).join('')
const { idat, chunkOfSize } = require('../art3d/png-idat.cjs')
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
const trait = (m, n) => m.attributes.find(a => a.trait_type === n)?.value
const DAY = 86400

describe('KLabRenderer4 · permanent rarity', function () {
  this.timeout(600000) // the gas cap test draws the heaviest paints there can be
  let klab, r3, r4, r4look, launch, owner, kpaint, art2, viewer3, pa

  const mintAt = async (id, colours, look = LOOK0) => (await klab.mint(colours, '', look, id, { value: PRICE })).wait()
  const travelTo = async t => { await ethers.provider.send('evm_setNextBlockTimestamp', [t]); }

  before(async () => {
    ;[owner] = await ethers.getSigners()
    const f = n => ethers.getContractFactory(n)
    const bg = await (await f('KLabArtBg')).deploy()
    const art = await (await f('KLabArt3D')).deploy(await bg.getAddress())
    r3 = await (await f('KLabRenderer3')).deploy(await art.getAddress())
    klab = await (await f('KLab')).deploy(await r3.getAddress(), owner.address, LOGO, 'K4NCUN0') // #0 before the launch
    await (await klab.setMintOpen(true)).wait()
    const now = (await ethers.provider.getBlock('latest')).timestamp
    launch = now + 1000
    // update 6: the image and 3D piece that draw K PAINT, and the paint itself
    pa = await (await f('KLabPaintArt')).deploy()
    art2 = await (await f('KLabArt3D2')).deploy(await bg.getAddress(), await pa.getAddress())
    viewer3 = await (await f('KLabViewer3')).deploy()
    kpaint = await (await f('KLabPaint')).deploy(await klab.getAddress())
    await (await klab.setExtension(await kpaint.getAddress(), true)).wait()
    const R4 = await f('KLabRenderer4')
    r4 = await R4.deploy(await art2.getAddress(), await viewer3.getAddress(), await klab.getAddress(), await kpaint.getAddress(), launch, false)
    r4look = await R4.deploy(await art2.getAddress(), await viewer3.getAddress(), await klab.getAddress(), await kpaint.getAddress(), launch, true)
    // the reveals, at different times after the launch
    await travelTo(launch + 3600); await mintAt(100, C(4, 2, 2, 2))           // First light · Monochrome · Launch day
    await travelTo(launch + 3 * DAY); await mintAt(111, C(4, 3, 15, 15))     // Repdigit · Twin fronts · Launch week
    await travelTo(launch + 20 * DAY); await mintAt(1000, C(4, 15, 15, 2))   // Round · Echo centre · Launch month
    await travelTo(launch + 100 * DAY); await mintAt(4334, C(4, 2, 15, 6))   // Palindrome · Tri-colour · Year one
    await travelTo(launch + 400 * DAY); await mintAt(8362, C(0, 9, 2, 2))    // Signature · Twin fronts · Later
    await mintAt(2345, C(5, 6, 7, 8), '0x0b06010202004a64')                    // no Number trait
    await (await klab.setRenderer(await r4.getAddress())).wait()
  })

  it('reads the head of the three coloured blocks', async () => {
    expect(await r4.head(C(4, 2, 2, 2))).to.equal('Monochrome')
    expect(await r4.head(C(4, 3, 15, 15))).to.equal('Twin fronts')
    expect(await r4.head(C(4, 15, 15, 2))).to.equal('Echo centre')
    expect(await r4.head(C(4, 15, 2, 15))).to.equal('Echo centre')
    expect(await r4.head(C(4, 2, 15, 6))).to.equal('Tri-colour')
  })

  it('names the special numbers, and only them', async () => {
    const cases = { 0: 'Origin', 1: 'First light', 11: 'First light', 100: 'First light', 101: 'Palindrome', 111: 'Repdigit', 121: 'Palindrome',
      1000: 'Round', 7777: 'Repdigit', 8000: 'Round', 8338: 'Palindrome', 8362: 'Signature', 4334: 'Palindrome', 2345: '', 102: '', 8361: '' }
    for (const [n, k] of Object.entries(cases)) expect(await r4.numberKind(n), `#${n}`).to.equal(k)
    // how many of each exist among #1-#8362
    const count = {}
    for (let n = 1; n <= 8362; n++) { const k = await r4.numberKind(n); if (k) count[k] = (count[k] || 0) + 1 }
    expect(count).to.deep.equal({ 'First light': 100, Repdigit: 16, Round: 8, Palindrome: 148, Signature: 1 })
  })

  it('gives every K1N0 its era, from its first look', async () => {
    expect(await r4.revealed(0)).to.equal('Origin')
    expect(await r4.revealed(100)).to.equal('Launch day')
    expect(await r4.revealed(111)).to.equal('Launch week')
    expect(await r4.revealed(1000)).to.equal('Launch month')
    expect(await r4.revealed(4334)).to.equal('Year one')
    expect(await r4.revealed(8362)).to.equal('Later')
  })

  it('lists the permanent traits and keeps the living look out of the attributes', async () => {
    const m = json(await klab.tokenURI(100))
    expect([trait(m, 'Head'), trait(m, 'Number'), trait(m, 'Revealed')]).to.deep.equal(['Monochrome', 'First light', 'Launch day'])
    expect(trait(m, 'Finish')).to.equal(undefined)
    expect(trait(m, 'Centre effect')).to.equal(undefined)
    expect([trait(m, 'Background'), trait(m, 'Centre')]).to.deep.equal(['Cream', 'Pink'])
    expect(m.description).to.include('Monochrome head: one of at most 225')
    expect(m.description).to.include('K1N0 #100 from THE K.LAB.')
    expect(m.description).to.include('Its look now: Plain background, None centre')
    const plain = json(await klab.tokenURI(2345))
    expect(trait(plain, 'Number')).to.equal(undefined)
    expect(trait(plain, 'Head')).to.equal('Tri-colour')
    expect(plain.description).to.include('Its look now: Spotlight background, Neon centre, Glow and Pulse fronts')
  })

  it('can list the look as before (lookTraits true)', async () => {
    await (await klab.setRenderer(await r4look.getAddress())).wait()
    const m = json(await klab.tokenURI(2345))
    expect([trait(m, 'Background effect'), trait(m, 'Centre effect'), trait(m, 'Finish')]).to.deep.equal(['Spotlight', 'Neon', 'Clay'])
    expect(m.description).to.not.include('Its look now')
    expect(trait(m, 'Head')).to.equal('Tri-colour')
    await (await klab.setRenderer(await r4.getAddress())).wait()
  })

  it('draws exactly the same image as update 5 when unpainted (the 3D piece is the new viewer)', async () => {
    const now = json(await klab.tokenURI(4334))
    await (await klab.setRenderer(await r3.getAddress())).wait()
    const before = json(await klab.tokenURI(4334))
    await (await klab.setRenderer(await r4.getAddress())).wait()
    expect(now.image).to.equal(before.image)
    expect(now.external_url).to.equal(before.external_url)
    expect(Buffer.from(now.animation_url.split(',')[1], 'base64').toString()).to.include('sampler2D pt')
    // the page's script reads D and P from its first line: nothing else may declare them (a later
    // const P in the same scope stops the whole piece before it draws)
    const script = Buffer.from(now.animation_url.split(',')[1], 'base64').toString().split('<script>')[1]
    for (const v of ['D', 'P']) {
      expect(script.match(new RegExp(`(?<![\\w$.])${v}\\s*=(?![=>])`, 'g')), v + ' declared once').to.have.length(1)
      expect(new RegExp(`(?<![\\w$.])${v}\\s*=>|[(,]\\s*${v}\\s*[,)]\\s*=>|function[^(]*\\([^)]*(?<![\\w$])${v}(?![\\w$])`).test(script), v + ' as a parameter').to.equal(false)
    }
    for (const l of ['0x0c080808ff004a64', '0x0d000000f2004a64', '0x0000000001005aaa']) expect(await r4.validLook(l)).to.equal(await r3.validLook(l))
  })

  it('refuses a launch in the past or in milliseconds', async () => {
    const R4 = await ethers.getContractFactory('KLabRenderer4')
    const now = (await ethers.provider.getBlock('latest')).timestamp
    await expect(R4.deploy(await r3.art(), await r3.viewer(), await klab.getAddress(), await kpaint.getAddress(), now - 10, false)).to.be.revertedWithCustomError(R4, 'BadLaunch')
    await expect(R4.deploy(await r3.art(), await r3.viewer(), await klab.getAddress(), await kpaint.getAddress(), (now + 100) * 1000, false)).to.be.revertedWithCustomError(R4, 'BadLaunch')
  })

  it('draws K PAINT in the image and the 3D piece, tells who painted it, never as a trait', async () => {
    const plain = json(await klab.tokenURI(2345))
    const runs = [], add = (slot, n) => { runs.push(slot << 5 | 31); let v = n - 32; for (let i = 0; i < 2 && v >= 128; i++, v >>>= 7) runs.push((v & 127) | 128); runs.push(v) } // runs of 32+ px
    add(1, 6000); add(2, 3000); add(3, 1000)
    const data = '0x' + Buffer.from(runs).toString('hex')
    const holder = await ethers.getSigner(await klab.ownerOf(2345))
    const image = idat(await pa.imageFor(data)) // what the painting tool makes from these rows, and KLabPaint keeps
    await (await kpaint.connect(holder).paint(2345, data, image)).wait()
    const m = json(await klab.tokenURI(2345))
    expect(Buffer.from(m.image.split(',')[1], 'base64').toString()).to.include('data:image/png;base64,')
    expect(Buffer.from(m.animation_url.split(',')[1], 'base64').toString()).to.include('",P="' + Buffer.from('0046' + data.slice(2), 'hex').toString('base64') + '"')
    expect(m.description).to.include('K PAINT: painted on-chain by ' + holder.address.toLowerCase())
    expect(m.attributes).to.deep.equal(plain.attributes) // paint is never a trait
    // an artist's skin, then back to the clay
    await (await kpaint.setArtist(owner.address, true)).wait()
    await (await kpaint.startSkin('Night Garden', 150)).wait()
    const skinRuns = []; for (let n = 0; n < 1200; n++) skinRuns.push(((n % 5) << 5) | 30)
    await (await kpaint.addToSkin(1, '0x' + Buffer.from(skinRuns).toString('hex'))).wait()
    await (await kpaint.finishSkin(1, image, 0, 0)).wait() // its image: here the holder's above
    await (await kpaint.connect(holder).applySkin(2345, 1, 0)).wait()
    const sk = json(await klab.tokenURI(2345))
    expect(sk.image).to.equal(m.image) // the image shows the skin's image
    expect(Buffer.from(sk.animation_url.split(',')[1], 'base64').toString()).to.include('",P="' + Buffer.from('0096' + skinRuns.map(b => b.toString(16).padStart(2, '0')).join(''), 'hex').toString('base64') + '"')
    expect(sk.description).to.include('K PAINT: “Night Garden”, a skin by ' + owner.address.toLowerCase())
    expect(sk.description).not.to.include('edition') // an open skin has no edition
    // an edition skin: the K1N0 says which edition it holds (never as a trait)
    await (await kpaint.startSkin('Night Edition', 150)).wait()
    const ed = Number(await kpaint.skinCount())
    await (await kpaint.addToSkin(ed, '0x' + Buffer.from(skinRuns).toString('hex'))).wait()
    await (await kpaint.finishSkin(ed, image, ethers.parseEther('0.01'), 3)).wait()
    await (await kpaint.connect(holder).applySkin(2345, ed, 0, { value: ethers.parseEther('0.01') })).wait()
    const e = json(await klab.tokenURI(2345))
    expect(e.description).to.include('K PAINT: “Night Edition”, a skin by ' + owner.address.toLowerCase() + ', edition 1 of 3, in its own colours.')
    expect(e.attributes).to.deep.equal(plain.attributes)
    await (await kpaint.connect(holder).applySkin(2345, 1, 0)).wait()
    expect(Buffer.from(sk.image.split(',')[1], 'base64').toString()).to.include('data:image/png;base64,')
    await (await kpaint.connect(holder).clear(2345)).wait()
    expect(json(await klab.tokenURI(2345))).to.deep.equal(plain)
  })

  it('keeps rarity when the look changes, and stays valid JSON with every combination', async () => {
    const before = json(await klab.tokenURI(111))
    await (await klab.setLook(111, '0x0c0606066a004a64')).wait()
    const after = json(await klab.tokenURI(111))
    for (const k of ['Head', 'Number', 'Revealed', 'Background', 'Centre']) expect(trait(after, k)).to.equal(trait(before, k))
    expect(after.attributes.length).to.equal(before.attributes.length)
    expect(after.description).to.include('(this K1N0 has had 2 looks)')
    expect(after.description).to.include('Its look now: Scan beam background, Neon centre')
    await (await klab.setRenderer(await r4look.getAddress())).wait()
    const listed = json(await klab.tokenURI(111)) // Number present and the look listed
    expect([trait(listed, 'Number'), trait(listed, 'Finish'), trait(listed, 'Motion')]).to.deep.equal(['Repdigit', 'Tinted', 'Sway'])
    await (await klab.setRenderer(await r4.getAddress())).wait()
  })

  it('puts a title with every allowed character in valid JSON', async () => {
    const title = "Hey #1 it's K1N0! a-b_c.d xyz"
    await (await klab.mint(C(12, 13, 14, 13), title, LOOK0, 7000, { value: PRICE })).wait()
    const m = json(await klab.tokenURI(7000))
    expect(m.description).to.include(`“${title}”`)
    expect([trait(m, 'Head'), trait(m, 'Number')]).to.deep.equal(['Echo centre', 'Round'])
  })

  it('cuts the eras exactly at their edges', async () => {
    const R4 = await ethers.getContractFactory('KLabRenderer4')
    const t0 = (await ethers.provider.getBlock('latest')).timestamp + 100
    const r = await R4.deploy(await r3.art(), await r3.viewer(), await klab.getAddress(), await kpaint.getAddress(), t0, false)
    const edges = [[t0 - 1, 'Origin'], [t0, 'Launch day'], [t0 + DAY - 1, 'Launch day'], [t0 + DAY, 'Launch week'], [t0 + 7 * DAY, 'Launch month'],
      [t0 + 30 * DAY, 'Year one'], [t0 + 365 * DAY - 1, 'Year one'], [t0 + 365 * DAY, 'Later']]
    let id = 3000, bgc = 0
    for (const [t, era] of edges) {
      await travelTo(t)
      await mintAt(++id, C(2 + (bgc % 2) * 2, 5 + (bgc++ >> 1), 7, 9))
      expect(await r.revealed(id), `${era} at ${t - t0}s`).to.equal(era)
    }
  })

  it('keeps the worst paints under the call gas cap (EIP-7825: 16,777,216) with room to spare', async () => {
    const holder = await ethers.getSigner(await klab.ownerOf(2345))
    const to = await klab.getAddress(), data = klab.interface.encodeFunctionData('tokenURI', [2345])
    const ok = async g => { try { await ethers.provider.call({ to, data, gasLimit: g }); return true } catch { return false } }
    const tu = async label => {
      // it must run with 14.95M: tried with that much and no more (estimates are not reliable this high, and looking
      // for the exact least takes forty of these calls: memory for them is what stopped the CI)
      const room = await ok(14_950_000), { gasUsed } = await (await holder.sendTransaction({ to, data, gasLimit: 16_777_216 })).wait()
      const m = json(await klab.tokenURI(2345))
      console.log('      ' + label, (Number(gasUsed) / 1e6).toFixed(2) + 'M gas,', Math.round(m.image.length / 1024), 'KB image,', Math.round(m.animation_url.length / 1024), 'KB 3D piece')
      expect(room, `${label} ${gasUsed}`).to.equal(true)
    }
    // the metadata reads the paint and its image as they are kept: what it costs depends on their sizes only
    const img = chunkOfSize
    const rnd = i => Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1)
    const noise = n => '0x' + Buffer.from(Array.from({ length: n }, (_, i) => Math.floor(rnd(i) * 5) << 5)).toString('hex')
    const max = n => Number(n)
    const hMax = max(await kpaint.MAX_HOLDER_BYTES())
    await (await kpaint.connect(holder).paint(2345, noise(hMax), img(Math.min(max(await kpaint.MAX_IMAGE_BYTES()), max(await kpaint.MAX_TOTAL_BYTES()) - hMax)))).wait()
    await tu('holder paint and image at their limits:')
    // and a lighter paint with the biggest image a holder may keep
    await (await kpaint.connect(holder).paint(2345, noise(max(await kpaint.MAX_TOTAL_BYTES()) - max(await kpaint.MAX_IMAGE_BYTES())), img(max(await kpaint.MAX_IMAGE_BYTES())))).wait()
    await tu('holder paint with the biggest image:')
    // an artist's skin at its limit: 24 KB at 300 px, in parts, and its image at its limit
    await (await kpaint.setArtist(owner.address, true)).wait()
    await (await kpaint.startSkin('Heavy', 300)).wait()
    const id = Number(await kpaint.skinCount())
    const skinMax = max(await kpaint.MAX_SKIN_BYTES()), both = max(await kpaint.MAX_TOTAL_BYTES())
    await (await kpaint.addToSkin(id, noise(skinMax))).wait()
    await expect(kpaint.finishSkin(id, img(both - skinMax + 2), 0, 0)).to.be.revertedWithCustomError(kpaint, 'TooBig')
    await (await kpaint.finishSkin(id, img(both - skinMax), 0, 0)).wait()
    await (await kpaint.connect(holder).applySkin(2345, id, 0)).wait()
    await tu('skin at its limit, with its image:')
    // and the other way round: the biggest image, with the skin the rest
    await (await kpaint.startSkin('Heavy image', 300)).wait()
    await (await kpaint.addToSkin(id + 1, noise(both - max(await kpaint.MAX_IMAGE_BYTES())))).wait()
    await (await kpaint.finishSkin(id + 1, img(max(await kpaint.MAX_IMAGE_BYTES())), 0, 0)).wait()
    await (await kpaint.connect(holder).applySkin(2345, id + 1, 0)).wait()
    await tu('image at its limit, with its skin:')
    await (await kpaint.connect(holder).clear(2345)).wait()
  })

  it('describes the collection with the pass and its rarity', async () => {
    const c = json(await klab.contractURI())
    expect(c.description).to.include('a K1N0 Pass turns your design into a K1N0')
    expect(c.description).to.include('at most 225 Monochrome')
    expect(c.description).to.include('8,363 K1N0: #0 and #1 are the genesis, minted by the artist, and 8,361 are revealed from passes')
    expect(c.description).to.include('the Number (First light, Repdigit')
    const genesis = json(await klab.tokenURI(0)).description
    expect(genesis).to.include('K1N0 #0, the first K1N0, minted with the collection: with #1, the genesis of K1N0.')
    expect(c.description).to.not.include('mint it only if you want')
  })
})
