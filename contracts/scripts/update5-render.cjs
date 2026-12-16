// Draws sample looks of update 5 with the new KLabArt3D on a local chain and puts each SVG image next
// to the 3D piece of the same look: npx hardhat run scripts/update5-render.cjs → out/update5/index.html
const { ethers } = require('hardhat')
const fs = require('fs'), path = require('path')
const h = (...v) => v.map(x => (x & 255).toString(16).padStart(2, '0')).join('')
const sp = (s, m, f) => s | m << 2 | f << 4
const FIN = ['Clay', 'Neon', 'Outline', 'Deep', 'Grain', 'Dyed', 'Tinted', 'Pixel', 'Flat', 'Toon', 'Pop art', 'Sketch', 'Riso', 'Stained glass', 'Mosaic', 'Engraving']
const BGS = [[0, 3, 2, 2], [14, 13, 6, 6], [4, 2, 7, 7], [9, 4, 15, 15], [6, 0, 13, 13], [12, 9, 4, 4], [3, 0, 15, 15], [1, 0, 2, 9]]
const S = {}
FIN.forEach((n, f) => { const c = BGS[f % BGS.length]; S[n] = [h(...c), h([0, 9, 10, 11, 12][f % 5], f % 3 ? 1 : 0, 0, 0, sp(1, f % 4, f), 0, 74, 100)] })
S['Motion sway'] = [h(10, 0, 13, 13), h(9, 4, 1, 1, sp(1, 2, 3), 0, 74, 100)]
S['Night (spotlight, dyed)'] = [h(1, 0, 2, 2), h(11, 1, 0, 0, sp(1, 0, 5), 0, 74, 100)]
;(async () => {
  const bg = await (await ethers.getContractFactory('KLabArtBg')).deploy()
  const art = await (await ethers.getContractFactory('KLabArt3D')).deploy(await bg.getAddress())
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'lib', 'lab', 'k1n0-viewer.ts'), 'utf8')
  const HEAD = JSON.parse(src.match(/VIEWER_HEAD = (".*")\n/)[1]), TAIL = JSON.parse(src.match(/VIEWER_TAIL = (".*")\n/)[1])
  const out = path.join(__dirname, '..', 'out', 'update5'); fs.mkdirSync(out, { recursive: true })
  let html = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222;color:#eee;font:13px system-ui">'
  let i = 0
  for (const [n, [c, l]] of Object.entries(S)) {
    const data = '0x' + c + l + '0001' + '00'
    const gas = await art.render.estimateGas(data)
    const svg = await art.render(data)
    const f = `s${i}`, svgText = Buffer.from(svg.slice(2), 'hex').toString('utf8')
    fs.writeFileSync(path.join(out, f + '.svg'), svgText)
    fs.writeFileSync(path.join(out, f + '.html'), HEAD + c + l + '0001' + '00' + h(0, ++i) + TAIL)
    html += `<div style="display:inline-block;margin:4px;vertical-align:top"><p style="margin:2px">${n} · image gas ${gas}</p><img src="${f}.svg" width="260" height="260"> <iframe src="${f}.html" width="260" height="260" style="border:0"></iframe></div>`
    console.log(n.padEnd(24), String(gas).padStart(9), 'gas', svgText.length, 'bytes')
  }
  fs.writeFileSync(path.join(out, 'index.html'), html)
  console.log(path.join(out, 'index.html'))
})()
