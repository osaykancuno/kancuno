// KLabRenderer4 (update 6): the same art as update 5, plus permanent rarity traits (Head, Number, Revealed).
const { expect } = require('chai')
const { ethers } = require('hardhat')

const PRICE = ethers.parseEther('0.0024')
const LOGO = '0x00030202'
const LOOK0 = '0x0000000001004a64'
const C = (...i) => '0x' + i.map(v => v.toString(16).padStart(2, '0')).join('')
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
const trait = (m, n) => m.attributes.find(a => a.trait_type === n)?.value
const DAY = 86400

describe('KLabRenderer4 · permanent rarity', function () {
  this.timeout(180000)
  let klab, r3, r4, r4look, launch, owner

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
    const R4 = await f('KLabRenderer4')
    r4 = await R4.deploy(await art.getAddress(), await r3.viewer(), await klab.getAddress(), launch, false)
    r4look = await R4.deploy(await art.getAddress(), await r3.viewer(), await klab.getAddress(), launch, true)
    // the reveals, at different times after the launch
    await travelTo(launch + 3600); await mintAt(100, C(4, 2, 2, 2))           // Genesis · Monochrome · Launch day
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
    const cases = { 0: 'Origin', 1: 'Genesis', 11: 'Genesis', 100: 'Genesis', 101: 'Palindrome', 111: 'Repdigit', 121: 'Palindrome',
      1000: 'Round', 7777: 'Repdigit', 8000: 'Round', 8338: 'Palindrome', 8362: 'Signature', 4334: 'Palindrome', 2345: '', 102: '', 8361: '' }
    for (const [n, k] of Object.entries(cases)) expect(await r4.numberKind(n), `#${n}`).to.equal(k)
    // how many of each exist among #1-#8362
    const count = {}
    for (let n = 1; n <= 8362; n++) { const k = await r4.numberKind(n); if (k) count[k] = (count[k] || 0) + 1 }
    expect(count).to.deep.equal({ Genesis: 100, Repdigit: 16, Round: 8, Palindrome: 148, Signature: 1 })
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
    expect([trait(m, 'Head'), trait(m, 'Number'), trait(m, 'Revealed')]).to.deep.equal(['Monochrome', 'Genesis', 'Launch day'])
    expect(trait(m, 'Finish')).to.equal(undefined)
    expect(trait(m, 'Centre effect')).to.equal(undefined)
    expect([trait(m, 'Background'), trait(m, 'Centre')]).to.deep.equal(['Cream', 'Pink'])
    expect(m.description).to.include('Monochrome head: one of at most 225')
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

  it('draws exactly the same art and 3D piece as update 5', async () => {
    const now = json(await klab.tokenURI(4334))
    await (await klab.setRenderer(await r3.getAddress())).wait()
    const before = json(await klab.tokenURI(4334))
    await (await klab.setRenderer(await r4.getAddress())).wait()
    expect(now.image).to.equal(before.image)
    expect(now.animation_url).to.equal(before.animation_url)
    expect(now.external_url).to.equal(before.external_url)
    for (const l of ['0x0c080808ff004a64', '0x0d000000f2004a64', '0x0000000001005aaa']) expect(await r4.validLook(l)).to.equal(await r3.validLook(l))
  })

  it('refuses a launch in the past or in milliseconds', async () => {
    const R4 = await ethers.getContractFactory('KLabRenderer4')
    const now = (await ethers.provider.getBlock('latest')).timestamp
    await expect(R4.deploy(await r3.art(), await r3.viewer(), await klab.getAddress(), now - 10, false)).to.be.revertedWithCustomError(R4, 'BadLaunch')
    await expect(R4.deploy(await r3.art(), await r3.viewer(), await klab.getAddress(), (now + 100) * 1000, false)).to.be.revertedWithCustomError(R4, 'BadLaunch')
  })

  it('keeps rarity when the look changes, and stays valid JSON with every combination', async () => {
    const before = json(await klab.tokenURI(111))
    await (await klab.setLook(111, '0x0c0606066a004a64')).wait()
    const after = json(await klab.tokenURI(111))
    for (const k of ['Head', 'Number', 'Revealed', 'Background', 'Centre']) expect(trait(after, k)).to.equal(trait(before, k))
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
    const r = await R4.deploy(await r3.art(), await r3.viewer(), await klab.getAddress(), t0, false)
    const edges = [[t0 - 1, 'Origin'], [t0, 'Launch day'], [t0 + DAY - 1, 'Launch day'], [t0 + DAY, 'Launch week'], [t0 + 7 * DAY, 'Launch month'],
      [t0 + 30 * DAY, 'Year one'], [t0 + 365 * DAY - 1, 'Year one'], [t0 + 365 * DAY, 'Later']]
    let id = 3000, bgc = 0
    for (const [t, era] of edges) {
      await travelTo(t)
      await mintAt(++id, C(2 + (bgc % 2) * 2, 5 + (bgc++ >> 1), 7, 9))
      expect(await r.revealed(id), `${era} at ${t - t0}s`).to.equal(era)
    }
  })

  it('describes the collection with the pass and its rarity', async () => {
    const c = json(await klab.contractURI())
    expect(c.description).to.include('a K1N0 Pass turns your design into a K1N0')
    expect(c.description).to.include('at most 225 Monochrome')
    expect(c.description).to.not.include('mint it only if you want')
  })
})
