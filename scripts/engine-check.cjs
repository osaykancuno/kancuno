// The two 3D engines must show the same K1N0: the contract's own viewer (contracts/viewer/viewer3.js,
// what the NFT is) and the tools' KRenderer (src/lib/lab/k3d.ts, what people design with). This renders
// both with the same colours, look, camera and moment, and compares the colour of every kind of block:
// each block effect, each finish, and the light effects on all 16 colours.
// KULTURA's pen (src/lib/kultura/pen.ts), which draws the K1N0 of its walls, follows the same viewer: there the
// whole picture is compared, point by point, for every background, effect and finish, also painted.
// Run: node scripts/engine-check.cjs [--all: every row, not only the failures] [--pen: only the pen]
// Needs Chrome, Chromium or Edge (CHROME_PATH to name one). No other dependency, no network.
const fs = require('fs'), path = require('path'), http = require('http')
const { spawn } = require('child_process')
const { tempProfile, closeWith } = require('./temp-profile.cjs')
const ts = require('typescript')
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src')

const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p))
if (!chrome) { console.error('No Chrome found: set CHROME_PATH'); process.exit(2) }

// runs in the page
async function check(onlyPen) {
  const { KRenderer } = await import('/src/lib/lab/k3d')
  const { designFromColours, dataHex, HEAD_FX, FINISHES } = await import('/src/lib/lab/onchain')
  const { defaultDesign, periodOf } = await import('/src/lib/lab/design')
  const { viewerHtml } = await import('/src/lib/lab/k1n0-viewer3')
  const { encodePaint, paintB64, PAINT_FACES } = await import('/src/lib/lab/paint/onchain')
  const { Pen } = await import('/src/lib/kultura/pen')
  const { CHANGES } = await import('/src/lib/lab/viewer-now'), { VIEWER_TAIL } = await import('/src/lib/lab/k1n0-viewer')
  for (const [was] of CHANGES) if (VIEWER_TAIL.split(was).length !== 2) throw new Error('viewer-now.ts: not in the page of update 5 (or more than once): ' + was)
  const PX = 240, PHASE = 0.3
  const kr = new KRenderer(); kr.setSize(PX)

  // the viewer on a clock of ours: one frame, at PHASE of its loop, kept to be read
  const frame = document.createElement('iframe'); frame.style.cssText = `width:${PX}px;height:${PX}px;border:0`; document.body.append(frame)
  const HOOK = `<script>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,o){return window.GL=g.call(this,t,{...o,preserveDrawingBuffer:true})};performance.now=()=>0;window.requestAnimationFrame=f=>{window.F=f;return 0};Object.defineProperty(window,'devicePixelRatio',{value:1})}</script>`
  const viewer = async (colours, look, seconds, paint = '') => {
    frame.contentWindow.GL?.getExtension('WEBGL_lose_context')?.loseContext()
    await new Promise(r => { frame.onload = r; frame.srcdoc = viewerHtml(dataHex(colours, look, 1, '') + 'ffff', paint).replace('<head>', '<head>' + HOOK) })
    frame.contentWindow.F(seconds * 1000)
    return pixels(frame.contentDocument.querySelector('canvas'))
  }
  const pixels = c => { const k = document.createElement('canvas'); k.width = k.height = PX; const x = k.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, PX, PX); return x.getImageData(0, 0, PX, PX).data }

  // ── the pen: the same K1N0 at the start of its loop, drawn by both ──
  const pens = [], pen = new Pen(), hexLook = l => dataHex([4, 2, 15, 7], l).replace('0x', '').slice(8, 24)
  const slots = new Uint8Array(PAINT_FACES.reduce((n, f) => n + f.w * f.h, 0)); for (let i = 0, p = 0; i < PAINT_FACES.length; i++) for (let y = 0; y < PAINT_FACES[i].h; y++) for (let x = 0; x < PAINT_FACES[i].w; x++) slots[p++] = ((x >> 3) + (y >> 3) + i) % 4
  const runs = encodePaint(slots), paint = Uint8Array.from([0, 70, ...runs])
  const same = async (name, colours, over, painted) => {
    const look = { fx: [0, 0, 0, 0], speed: 1, yaw: -14, pitch: 68, zoom: 104, motion: 0, finish: 0, ...over }
    const a = await viewer(colours, look, 0, painted ? paintB64(70, runs) : ''), g = Object.assign(document.createElement('canvas'), { width: PX, height: PX }).getContext('2d', { willReadFrequently: true })
    pen.draw(g, PX, { c: colours, look: hexLook(look), paint: painted ? paint : null })
    const b = g.getImageData(0, 0, PX, PX).data
    let far = 0, off = 0
    for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); far = Math.max(far, d); if (d > 6) off++ }
    pens.push({ name, far, off: +((off / (PX * PX)) * 100).toFixed(2) })
  }
  for (let b = 0; b < 13; b++) await same('background ' + b, [b % 2 ? 14 : 0, 2, 15, 6], { fx: [b, 0, 0, 0] })
  for (let e = 1; e < HEAD_FX.length; e++) await same('effect ' + HEAD_FX[e], [4, 2, 15, 7], { fx: [0, e, e, e] })
  for (let f = 0; f < FINISHES.length; f++) for (const p of f % 3 ? [false] : [false, true]) await same(`finish ${FINISHES[f]}${p ? ', painted' : ''}`, [9, 0, 4, 6], { finish: f, motion: f % 4 }, p)
  if (onlyPen) return { rows: [], pens }

  // where a point of the world falls on the picture (the viewer's camera, straight on: yaw 0)
  const at = (x, y, z, pitch) => {
    const r = 12.92, a = pitch * Math.PI / 180, d = [x, y, z - 0.1], cos = Math.cos(a), sin = Math.sin(a)
    const f = 1 / Math.tan(17 * Math.PI / 180), depth = r - (d[1] * sin + d[2] * cos)
    return [(0.5 + d[0] * f / depth / 2) * PX, (0.5 - (d[1] * cos - d[2] * sin) * f / depth / 2) * PX]
  }
  // the top of a block of each kind [x, y, z]
  const SPOTS = { centre: [0, 0.9, -1.48], left: [-0.62, 1.02, -0.66], right: [0.62, 1.02, -0.66], block: [-1.24, 0.9, -1.48], X: [1.0, 0.66, 1.65] }
  const mean = (d, [cx, cy], n = 7) => { const s = [0, 0, 0]; let c = 0; for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const i = ((Math.round(cy) + y) * PX + Math.round(cx) + x) * 4; for (let k = 0; k < 3; k++) s[k] += d[i + k]; c++ } return s.map(v => v / c) }
  const lab = rgb => {
    const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
  }
  const rows = []
  const T0 = Date.now()
  const compare = async (name, colours, fx, finish, spots) => {
    const look = { fx: [0, fx, fx, fx], speed: 1, yaw: 0, pitch: 74, zoom: 100, motion: 0, finish }
    const d = designFromColours(colours, defaultDesign(), look, ''), P = periodOf(d)
    const a = await viewer(colours, look, PHASE * P)
    kr.render(d, PHASE * P)
    const b = pixels(kr.canvas)
    for (const s of spots) {
      const p = at(...SPOTS[s], 74), ra = mean(a, p), rb = mean(b, p), A = lab(ra), B = lab(rb)
      const ca = Math.hypot(A[1], A[2]), cb = Math.hypot(B[1], B[2])
      let hue = Math.abs(Math.atan2(A[2], A[1]) - Math.atan2(B[2], B[1])) * 180 / Math.PI; if (hue > 180) hue = 360 - hue
      rows.push({ name, spot: s, colour: { centre: colours[1], left: colours[2], right: colours[3] }[s] ?? 1, viewer: ra.map(Math.round).join(), tools: rb.map(Math.round).join(), light: +(B[0] - A[0]).toFixed(3), chroma: +(cb - ca).toFixed(3), hue: Math.min(ca, cb) > 0.05 ? Math.round(hue) : 0 })
    }
    fetch('/log', { method: 'POST', body: `${((Date.now() - T0) / 1000).toFixed(1)} s ${name}` })
  }
  const C = [4, 2, 15, 7], ALL = Object.keys(SPOTS)
  // Float (4) only moves the blocks: their colour is the plain one
  for (let fx = 0; fx < HEAD_FX.length; fx++) if (fx !== 4) await compare('effect ' + HEAD_FX[fx], C, fx, 0, ['centre', 'left', 'right'])
  for (let f = 0; f < FINISHES.length; f++) await compare('finish ' + FINISHES[f], C, 0, f, ALL)
  // three colours at a time, one a block
  for (let c = 0; c < 16; c += 3) for (const [n, fx, fi] of [['Glow', 1, 0], ['Pulse', 2, 0], ['Neon finish', 0, 1], ['Stained glass', 0, 13]]) {
    const k = [c, (c + 1) % 16, (c + 2) % 16]
    await compare(n, [k.includes(5) ? 4 : 5, ...k], fx, fi, ['centre', 'left', 'right'])
  }
  return { rows, pens }
}

const page = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/":"/node_modules/three/","@/":"/src/"}}</script><body><script type="module">
window.onerror = m => { send({ error: 'page: ' + m }) }
const send = o => fetch('/result', { method: 'POST', body: JSON.stringify(o) })
;(${String(check).replaceAll('</script', '<\\/script')})(${process.argv.includes('--pen')}).then(send, e => send({ error: String(e?.stack ?? e) }))
</script>`
const server = http.createServer((req, res) => {
  if (req.method === 'POST') { let b = ''; req.on('data', c => (b += c)); req.on('end', () => { res.end(); if (req.url === '/log') { last = b; if (process.env.VERBOSE) console.log(b) } else done(JSON.parse(b)) }); return }
  const url = decodeURIComponent(req.url.split('?')[0])
  if (process.env.VERBOSE) console.log('GET', url)
  if (url === '/') { res.setHeader('content-type', 'text/html'); res.end(page); return }
  // the site's TypeScript, stripped of its types; three as it is
  const file = path.join(ROOT, url), tsf = file + '.ts'
  if (file.startsWith(SRC) && fs.existsSync(tsf)) {
    res.setHeader('content-type', 'text/javascript')
    res.end(ts.transpileModule(fs.readFileSync(tsf, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText)
  } else if (file.startsWith(path.join(ROOT, 'node_modules', 'three')) && fs.existsSync(file)) {
    res.setHeader('content-type', 'text/javascript'); res.end(fs.readFileSync(file))
  } else { res.statusCode = 404; res.end() }
})
const profile = tempProfile('engine-check-')
let browser, over = false, last = 'the page never started'
const timer = setTimeout(() => done({ error: `no answer from the page in 4 minutes (last: ${last})` }), 240000)
function done(out) {
  if (over) return
  over = true
  clearTimeout(timer)
  report(out) // it ends the script: Chrome and its profile go with it
}
// How far apart the two may be. They light the clay differently (one flat light in the contract's few
// kilobytes, a studio in the tools), so lightness has room; the hue is the promise: Pink stays pink.
const MAX = { hue: 25, light: 0.22, chroma: 0.08 } // the widest today: Metal's white shine on Pink (22), the Neon halo on ink (0.21)
function report({ rows, pens, error }) {
  if (error) { console.error(error); process.exit(1) }
  const apart = pens.filter(p => p.off > 0.3) // a few points on an edge may round the other way
  for (const p of process.argv.includes('--all') ? pens : apart) console.log(apart.includes(p) ? 'FAIL' : 'ok  ', 'pen', p.name.padEnd(30), 'points that differ', p.off + '%', 'at most', p.far)
  console.log(`${pens.length - apart.length} of ${pens.length} pictures of the pen are the viewer's`)
  const bad = rows.filter(r => r.hue > MAX.hue || Math.abs(r.light) > MAX.light || Math.abs(r.chroma) > MAX.chroma)
  for (const r of process.argv.includes('--all') ? rows : bad) console.log(bad.includes(r) ? 'FAIL' : 'ok  ', r.name.padEnd(22), r.spot.padEnd(7), 'colour', String(r.colour).padEnd(2), 'viewer', r.viewer.padEnd(12), 'tools', r.tools.padEnd(12), 'hue', r.hue, 'light', r.light, 'chroma', r.chroma)
  console.log(`${rows.length - bad.length} of ${rows.length} colours agree`)
  process.exit(bad.length || apart.length ? 1 : 0)
}
server.listen(0, '127.0.0.1', () => {
  browser = closeWith(profile, spawn(chrome, ['--headless=new', '--no-sandbox', '--no-first-run', '--disable-extensions', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--user-data-dir=' + profile, `http://127.0.0.1:${server.address().port}/`], { stdio: process.env.VERBOSE ? 'inherit' : 'ignore' }))
  browser.on('error', e => done({ error: String(e) }))
})
