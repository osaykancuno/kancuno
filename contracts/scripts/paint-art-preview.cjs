// K PAINT in the image, rehearsed on Hardhat's in-process network: renders test/fixtures/paint-sample.json
// (a K Canvas paint: density then runs) with KLabArt3D2, through its image (the rows of KLabPaintArt.imageFor
// compressed into the PNG IDAT chunk KLabPaint keeps), plus a fine-detail paint (one-pixel stripes: the BMP's absolute mode), and checks that
// without paint the image is KLabArt3D's, byte for byte.
//   npx hardhat run scripts/paint-art-preview.cjs   → out/paint/*.svg, out/paint/index.html
const { ethers } = require('hardhat')
const fs = require('fs'), path = require('path')
;(async () => {
  const s = JSON.parse(fs.readFileSync(path.join(__dirname, '../test/fixtures/paint-sample.json'), 'utf8'))
  const f = n => ethers.getContractFactory(n)
  const bg = await (await f('KLabArtBg')).deploy()
  const art = await (await f('src/KLabArt3D.sol:KLabArt3D')).deploy(await bg.getAddress())
  const pa = await (await f('KLabPaintArt')).deploy()
  const art2 = await (await f('KLabArt3D2')).deploy(await bg.getAddress(), await pa.getAddress())
  const out = path.join(__dirname, '../out/paint'); fs.mkdirSync(out, { recursive: true })
  const { idat } = require('../art3d/png-idat.cjs')
  const image = idat(await pa.imageFor('0x' + s.paint.slice(4))).slice(2)
  const fine = Buffer.from(Array.from({ length: 12000 }, (_, i) => ((1 + (i % 4)) << 5))) // 1, 2, 3, 4, 1, ... one pixel each
  const fineImage = idat(await pa.imageFor(fine)).slice(2)
  console.log('image', image.length / 2, 'bytes for', s.paint.length / 2 - 2, 'bytes of paint · fine detail', fineImage.length / 2, 'bytes')
  const svg = b => Buffer.from(b.slice(2), 'hex').toString('utf8')
  const looks = ['0600010101004a64', '0000000001004a64', '00000000a1004a64', '0b06010295004a64'] // grid · plain · pop art · neon+bounce
  let html = '<body style="margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#222">'
  for (const [i, lk] of looks.entries()) {
    const data = '0x' + s.data.slice(0, 8) + lk + s.data.slice(24)
    const a = await art.render(data), b = await art2.render(data)
    if (a !== b) throw new Error('without paint the image changed (look ' + lk + ')')
    const p = await art2.render(data + (i === 3 ? fineImage : image))
    const gas = await ethers.provider.estimateGas({ to: await art2.getAddress(), data: art2.interface.encodeFunctionData('render', [data + image]) })
    fs.writeFileSync(path.join(out, `plain-${i}.svg`), svg(a))
    fs.writeFileSync(path.join(out, `painted-${i}.svg`), svg(p))
    html += `<img src="plain-${i}.svg" style="width:100%"><img src="painted-${i}.svg" style="width:100%">`
    console.log('look', lk, 'same without paint: yes · painted svg', svg(p).length, 'bytes · gas', gas.toString())
  }
  fs.writeFileSync(path.join(out, 'index.html'), html + '</body>')
})().catch(e => { console.error(e); process.exit(1) })
