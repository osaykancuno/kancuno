// KLabRenderer3: the art and words of KLabRenderer2, plus (update 5) more backgrounds and a motion and a
// finish for the whole K1N0, with their traits; the 3D piece is KLabViewer2 (deployed by the renderer's
// constructor) and gets the token id, which turns on THE K.LAB mark for a random look.
const { expect } = require('chai')
const { ethers } = require('hardhat')
const fs = require('fs')
const path = require('path')

const PRICE = ethers.parseEther('0.0024')
const OUT = path.join(__dirname, '..', 'out', 'renderer3')
const LOGO = '0x00030202'
const C = (...i) => '0x' + i.map(v => v.toString(16).padStart(2, '0')).join('')
const look = (bg, c, l, r, speed = 1, yaw = 0, pitch = 74, zoom = 100) => C(bg, c, l, r, speed, (yaw + 256) % 256, pitch, zoom)
const json = uri => JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'))
const html = u => Buffer.from(u.split(',')[1], 'base64').toString('utf8')

describe('KLabRenderer3 · the 3D piece with its random look', function () {
  this.timeout(180000)
  let klab, r2, r3, owner, alice

  before(async () => {
    ;[owner, alice] = await ethers.getSigners()
    const f = n => ethers.getContractFactory(n)
    const bg = await (await f('KLabArtBg')).deploy()
    const art = await (await f('KLabArt3D')).deploy(await bg.getAddress())
    const viewer = await (await f('KLabViewer')).deploy()
    const r1 = await (await f('KLabRenderer')).deploy(await art.getAddress(), await viewer.getAddress())
    r2 = await (await f('KLabRenderer2')).deploy(await r1.art(), await r1.viewer())
    klab = await (await f('KLab')).deploy(await r1.getAddress(), owner.address, LOGO, 'K4NCUN0')
    await (await klab.setRenderer(await r2.getAddress())).wait()
    await (await klab.setMintOpen(true)).wait()
    await (await klab.connect(alice).mint(C(6, 13, 0, 0), 'Neon friend', look(0, 0, 0, 0), 1, { value: PRICE })).wait()
    await (await klab.connect(alice).mint(C(14, 0, 2, 4), '', look(5, 1, 6, 7, 2, -40, 60, 120), 8362, { value: PRICE })).wait()
    const f3 = await f('KLabRenderer3')
    const tx = await f3.getDeployTransaction(await r2.art())
    console.log('      deploy (one tx, renderer + viewer):', (tx.data.length - 2) / 2, 'bytes of initcode, gas', String(await ethers.provider.estimateGas(tx)))
    r3 = await (await f3.deploy(await r2.art())).waitForDeployment()
    fs.mkdirSync(OUT, { recursive: true })
  })

  it('deploys its own viewer, reuses the art, accepts every old look and the update 5 ones', async () => {
    expect(await r3.art()).to.equal(await r2.art())
    const v = await r3.viewer()
    expect((await ethers.provider.getCode(v)).length).to.be.greaterThan(1000)
    expect((await ethers.provider.getCode(await r3.getAddress())).length / 2 - 1).to.be.lessThan(24576)
    for (const l of ['0x0000000001004a64', '0x0508080803c4508c', '0x0808080800004a64']) expect(await r2.validLook(l)).to.equal(true), expect(await r3.validLook(l)).to.equal(true)
    // view limits as before
    for (const l of ['0x0000000001001364', '0x000000000100bfbf']) expect(await r3.validLook(l)).to.equal(false)
    // backgrounds 9-12, every motion and finish (speed byte), never a head effect past 8 or a background past 12
    for (const l of ['0x0900000001004a64', '0x0c000000ff004a64', '0x0b080808f1c4508c', '0x0000000004004a64']) expect(await r3.validLook(l)).to.equal(true)
    for (const l of ['0x0d00000001004a64', '0x0009000001004a64', '0x0000000901004a64']) expect(await r3.validLook(l)).to.equal(false)
  })

  it('changes the 3D piece, two sentences and adds the Motion and Finish traits; image, name, links stay', async () => {
    const before = {}
    for (const id of [0, 1, 8362]) before[id] = json(await klab.tokenURI(id))
    const cBefore = json(await klab.contractURI())
    await (await klab.setSite('https://k1n0.art')).wait()
    await expect(klab.setRenderer(await r3.getAddress())).to.emit(klab, 'BatchMetadataUpdate')
    const c = json(await klab.contractURI())
    expect(c.external_link).to.equal('https://k1n0.art')
    expect({ ...c, external_link: '' }).to.deep.equal({ ...cBefore, external_link: '' })
    for (const id of [0, 1, 8362]) {
      const a = before[id], b = json(await klab.tokenURI(id))
      expect(b.name).to.equal(a.name)
      expect(b.image).to.equal(a.image)
      const at = [...a.attributes]; at.splice(9, 0, { trait_type: 'Motion', value: 'Still' }, { trait_type: 'Finish', value: 'Clay' })
      expect(b.attributes).to.deep.equal(at)
      expect(b.external_url).to.equal(`https://k1n0.art/token?id=${id}`)
      expect(b.description).to.equal(a.description.replace('Drag it to turn it.', 'Drag it to turn it; tap the mark in the corner for a random look of its own colours.')
        .replace('give each colour an effect and turn', 'give each colour an effect, the whole K1N0 a motion and a finish made of its own colours, and turn'))
      expect(b.animation_url).to.not.equal(a.animation_url)
      // the page carries dataOf(id) followed by the id as two bytes
      const page = html(b.animation_url)
      const data = (await klab.dataOf(id)).slice(2) + id.toString(16).padStart(4, '0')
      expect(page).to.contain(`const D="${data}"`)
      expect(page).to.contain('Keep ↗')
      fs.writeFileSync(path.join(OUT, `k1n0-${id}.html`), page)
    }
  })

  it('follows a new look of the holder', async () => {
    await (await klab.connect(alice).setLook(1, look(3, 2, 4, 6, 3, 30, 80, 90))).wait()
    const page = html(json(await klab.tokenURI(1)).animation_url)
    expect(page).to.contain(`const D="${(await klab.dataOf(1)).slice(2)}0001"`)
  })

  it('names and draws the update 5 looks: traits, image and 3D piece', async () => {
    // Spotlight, sway, riso
    await (await klab.connect(alice).setLook(1, look(11, 1, 0, 0, 1 | 2 << 2 | 12 << 4))).wait()
    const m = json(await klab.tokenURI(1)), t = Object.fromEntries(m.attributes.map(a => [a.trait_type, a.value]))
    expect([t['Background effect'], t.Speed, t.Motion, t.Finish]).to.deep.equal(['Spotlight', 'Calm', 'Sway', 'Riso'])
    const svg = Buffer.from(m.image.split(',')[1], 'base64').toString('utf8')
    expect(svg).to.contain('id="kv"').and.to.contain('type="rotate"').and.to.contain('<feOffset dx="1.2" dy="0.8"/>')
    const names = ['Clay', 'Neon', 'Outline', 'Deep', 'Grain', 'Dyed', 'Tinted', 'Pixel', 'Flat', 'Toon', 'Pop art', 'Sketch', 'Riso', 'Stained glass', 'Mosaic', 'Engraving']
    for (let f = 0; f < 16; f++) {
      await (await klab.connect(alice).setLook(1, look(f % 13, 0, 0, 0, 1 | (f & 3) << 2 | f << 4))).wait()
      const j = json(await klab.tokenURI(1)), img = Buffer.from(j.image.split(',')[1], 'base64').toString('utf8')
      expect(j.attributes.find(a => a.trait_type === 'Finish').value).to.equal(names[f])
      expect(img.endsWith('</svg>')).to.equal(true)
      fs.writeFileSync(path.join(OUT, `finish-${f}.svg`), img)
    }
  })

  it('serves the same page as the site module without the id (site previews have no menu)', async () => {
    const v2 = await ethers.getContractAt('KLabViewer2', await r3.viewer())
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'lib', 'lab', 'k1n0-viewer.ts'), 'utf8')
    const head = JSON.parse(src.match(/VIEWER_HEAD = (".*")\r?\n/)[1]), tail = JSON.parse(src.match(/VIEWER_TAIL = (".*")\r?\n/)[1])
    const d = await klab.dataOf(8362)
    expect(Buffer.from((await v2.html(d)).slice(2), 'hex').toString('utf8')).to.equal(head + d.slice(2) + tail)
  })
})
