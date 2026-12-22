// K1N0 Pass GIF frames: the real on-chain 3D piece (src/lib/lab/k1n0-viewer.ts = KLabViewer2, update 5)
// on a frozen clock, twelve variations (colours, effects, motion, finish), no text: only K1N0.
//   node scripts/pass-gif.cjs . <framesDir> 900 12 1.25      (needs Chrome or Edge; ~10 min)
// then join the frames into opensea-kit/pass.gif (900x900, 83 ms a frame, loops) with Pillow:
//   frames → .quantize(255, MEDIANCUT, no dither) → save(save_all, duration=83, loop=0, optimize, disposal=1)
const fs = require('fs'), path = require('path'), { spawn } = require('child_process')
const { tempProfile, closeWith } = require('./temp-profile.cjs')
const [, , repo, outDir, SIZE, FPS, SEC] = process.argv
const ts = fs.readFileSync(path.join(repo, 'src/lib/lab/k1n0-viewer.ts'), 'utf8')
const lit = name => JSON.parse(ts.match(new RegExp(`export const ${name} = ("(?:[^"\\\\]|\\\\.)*")`))[1])
const HEAD = lit('VIEWER_HEAD'), TAIL = lit('VIEWER_TAIL')
const h2 = v => v.toString(16).padStart(2, '0')
// [bg, centre, frontL, frontR], [bgFx, cFx, lFx, rFx], speed, motion, finish, yaw
const V = [
  [[4, 3, 10, 10], [6, 0, 1, 1], 2, 0, 0, 0],
  [[14, 6, 13, 13], [1, 6, 6, 6], 2, 1, 1, -20],
  [[0, 9, 7, 7], [8, 0, 0, 0], 2, 0, 10, 20],
  [[8, 0, 2, 2], [7, 1, 0, 0], 2, 2, 9, 0],
  [[5, 15, 6, 6], [3, 0, 5, 5], 2, 0, 7, -24],
  [[2, 14, 0, 0], [9, 0, 0, 0], 2, 3, 12, 16],
  [[7, 10, 4, 4], [11, 7, 7, 7], 2, 0, 3, 0],
  [[12, 11, 8, 8], [4, 0, 0, 0], 2, 0, 11, -16],
  [[3, 0, 15, 15], [10, 0, 0, 0], 2, 0, 13, 22],
  [[9, 4, 14, 14], [0, 4, 4, 4], 2, 0, 14, 0],
  [[13, 6, 0, 0], [12, 5, 5, 5], 2, 0, 2, -20],
  [[6, 2, 3, 3], [2, 2, 2, 2], 2, 1, 8, 18],
]
const sleep = ms => new Promise(r => setTimeout(r, ms))
const CLOCK = `window.__t = 0; const __raf = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = cb => __raf(() => cb(window.__t)); performance.now = () => window.__t;`
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync)
;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const prof = tempProfile('k1n0-pass-')
  const PORT = 9341
  const chrome = closeWith(prof, spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, `--window-size=${SIZE},${SIZE}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' }))
  let list
  for (let i = 0; i < 60 && !list; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json() } catch { await sleep(250) } }
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.addEventListener('open', r))
  let id = 0; const pend = new Map()
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, m => m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)); ws.send(JSON.stringify({ id: i, method, params })) })
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: +SIZE, height: +SIZE, deviceScaleFactor: 1, mobile: false })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK })
  const per = Math.round(+FPS * +SEC)
  let n = 0
  for (const [vi, [c, fx, speed, motion, finish, yaw]] of V.entries()) {
    const look = [...fx, speed | motion << 2 | finish << 4, (Math.round(yaw / 2) + 256) % 256, 74, 100]
    const data = [...c, ...look].map(h2).join('') + '0001' + '00'
    const html = path.join(prof, `v${vi}.html`)
    fs.writeFileSync(html, HEAD + data + TAIL)
    await send('Page.navigate', { url: 'file:///' + html.replace(/\\/g, '/') })
    await sleep(900)
    for (let f = 0; f < per; f++) {
      const t = 800 + f * 1000 / +FPS
      await send('Runtime.evaluate', { expression: `window.__t = ${t}; new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`, awaitPromise: true })
      const shot = await send('Page.captureScreenshot', { format: 'png' })
      fs.writeFileSync(path.join(outDir, `f${String(n++).padStart(4, '0')}.png`), Buffer.from(shot.data, 'base64'))
    }
    console.log('variation', vi, data)
  }
  ws.close(); chrome.kill()
})().catch(e => { console.error(e); process.exit(1) })
