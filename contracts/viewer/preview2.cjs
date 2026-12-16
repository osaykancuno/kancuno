// Writes out/viewer2/*.html: the NFT's 3D piece (with the token id, so with its mark) for sample looks.
// look byte 4 = speed | motion << 2 | finish << 4
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'lib', 'lab', 'k1n0-viewer.ts'), 'utf8')
const HEAD = JSON.parse(src.match(/VIEWER_HEAD = (".*")\n/)[1]), TAIL = JSON.parse(src.match(/VIEWER_TAIL = (".*")\n/)[1])
const h = (...v) => v.map(x => (x & 255).toString(16).padStart(2, '0')).join('')
const sp = (s, m, f) => s | m << 2 | f << 4
const S = {
  logo: [h(0, 3, 2, 2), h(6, 0, 1, 1, sp(1, 0, 0), 0, 74, 100)],
  night: [h(1, 0, 2, 2), h(11, 1, 0, 0, sp(1, 0, 5), 0, 74, 100)],
  neon: [h(14, 13, 6, 6), h(2, 6, 6, 6, sp(2, 0, 1), 0, 74, 100)],
  cyber: [h(14, 13, 7, 6), h(12, 8, 1, 1, sp(2, 0, 6), 10, 70, 100)],
  coffee: [h(12, 4, 11, 11), h(4, 0, 0, 0, sp(1, 3, 4), 0, 74, 100)],
  bit: [h(4, 4, 1, 4), h(10, 0, 0, 0, sp(1, 0, 2), 0, 74, 100)],
  sunset: [h(10, 0, 13, 13), h(9, 4, 1, 1, sp(1, 2, 3), 0, 74, 100)],
  bounce: [h(3, 15, 0, 0), h(1, 2, 5, 5, sp(3, 1, 0), 0, 74, 100)],
  pixel: [h(3, 0, 15, 15), h(5, 0, 0, 0, sp(1, 0, 7), 0, 74, 100)],
  flat: [h(4, 0, 9, 7), h(0, 0, 0, 0, sp(1, 0, 8), 0, 74, 100)],
  pop: [h(9, 4, 0, 0), h(0, 0, 0, 0, sp(1, 0, 10), 0, 74, 100)],
  sketch: [h(4, 2, 7, 7), h(0, 0, 0, 0, sp(1, 0, 11), 0, 74, 100)],
  riso: [h(4, 13, 7, 7), h(0, 0, 0, 0, sp(1, 0, 12), 0, 74, 100)],
  glass: [h(1, 0, 9, 7), h(11, 1, 1, 1, sp(1, 0, 13), 0, 74, 100)],
  mosaic: [h(6, 0, 13, 13), h(0, 0, 0, 0, sp(1, 0, 14), 0, 74, 100)],
  engrave: [h(12, 9, 4, 4), h(0, 0, 0, 0, sp(1, 0, 15), 0, 74, 100)],
  toon: [h(0, 2, 7, 7), h(6, 0, 4, 4, sp(1, 2, 9), 0, 74, 100)],
}
const out = path.join(__dirname, '..', 'out', 'viewer2'); fs.mkdirSync(out, { recursive: true })
let id = 1
for (const [n, [c, l]] of Object.entries(S)) fs.writeFileSync(path.join(out, `${n}.html`), HEAD + c + l + '0001' + '00' + h(0, id++) + TAIL)
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:6px;height:100vh;box-sizing:border-box">${Object.keys(S).map(n => `<iframe sandbox="allow-scripts" src="${n}.html" style="border:0;width:100%;height:100%"></iframe>`).join('')}`)
console.log(path.join(out, 'index.html'))
