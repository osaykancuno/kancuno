// Measures every frequency of Focus (src/lib/lab/focus/frequencies.ts): plays each one through the same guard as
// the player, faster than real time, and says how loud it is to the ear (LUFS), its highest peak and how much of
// one processor it takes. Fails when one is far from the others, clips, falls silent or grows heavier with time.
// The processor's share doubles when the computer is busy: run it alone to compare.
// Run: node scripts/focus-check.cjs [id ...] [--wav <folder>]   Needs Chrome, Chromium or Edge (CHROME_PATH).
const fs = require('fs'), path = require('path'), http = require('http'), { spawn } = require('child_process')
const { tempProfile, closeWith } = require('./temp-profile.cjs')
const ts = require('typescript')
const args = process.argv.slice(2), w = args.indexOf('--wav'), WAV = w >= 0 ? path.resolve(args.splice(w, 2)[1]) : null
const SECONDS = 45, MIDDLE = -19.5, SPREAD = 2.5
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p))
if (!chrome) { console.error('No Chrome found: set CHROME_PATH'); process.exit(2) }

async function measure(only, seconds, wav) {
  const { FREQUENCIES, makeHall } = await import('/frequencies.js')
  const send = (url, body) => fetch(url, { method: 'POST', body })
  const queue = FREQUENCIES.filter(f => !only.length || only.includes(f.id))
  const lane = async () => {
    for (let f; (f = queue.shift());) {
      const rate = 44100, c = new OfflineAudioContext(2, rate * seconds, rate)
      const guard = c.createDynamicsCompressor(), hall = makeHall(c), bus = c.createGain()
      guard.threshold.value = -12; guard.ratio.value = 6; guard.attack.value = 0.01; guard.release.value = 0.3
      bus.gain.value = f.level; bus.connect(guard); hall.connect(guard); guard.connect(c.destination)
      const voice = f.make(c, bus, hall, 0.08), marks = []
      voice.tick(4)
      for (let t = 1; t < seconds; t++) void c.suspend(t).then(() => { voice.tick(t + 3); marks.push(performance.now()); void c.resume() })
      const t0 = performance.now(), b = await c.startRendering(), took = performance.now() - t0
      // loudness as broadcasters measure it (BS.1770: two filters, blocks of 400 ms, the quiet ones left out)
      const k = new OfflineAudioContext(2, b.length, rate), src = k.createBufferSource(); src.buffer = b
      const shelf = k.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4
      const cut = k.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 38; cut.Q.value = -6
      src.connect(shelf).connect(cut).connect(k.destination); src.start()
      const h = await k.startRendering(), n = rate * 0.4, blocks = []
      for (let i = rate * 3; i + n <= h.length; i += n) { let s = 0; for (let ch = 0; ch < 2; ch++) { const d = h.getChannelData(ch); for (let j = i; j < i + n; j++) s += d[j] * d[j] } blocks.push(s / n) }
      const mean = a => a.reduce((x, y) => x + y, 0) / a.length, db = p => -0.691 + 10 * Math.log10(p)
      const gate = mean(blocks) / 10, lufs = db(mean(blocks.filter(p => p > gate)))
      let peak = 0, clipped = 0
      for (let ch = 0; ch < 2; ch++) for (const v of b.getChannelData(ch)) { peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) >= 1) clipped++ }
      const span = (a, z) => (marks[z] - marks[a]) / (z - a), q = Math.floor(marks.length / 3)
      const s = blocks.map(db).sort((x, y) => x - y)
      await send('/result', JSON.stringify({ id: f.id, lufs, peak: 20 * Math.log10(peak), clipped, quiet: s[Math.floor(s.length * 0.05)], loud: s[Math.floor(s.length * 0.95)], cpu: took / seconds / 10, early: span(4, q), late: span(marks.length - q, marks.length - 1) }))
      if (wav) { const out = new Int16Array(b.length * 2); for (let ch = 0; ch < 2; ch++) b.getChannelData(ch).forEach((v, i) => { out[i * 2 + ch] = Math.max(-1, Math.min(1, v)) * 32767 }); await send('/wav?' + f.id, out.buffer) }
    }
  }
  try {
    await Promise.all([lane(), lane()])
    await send('/done')
  } catch (e) { await send('/done', String(e.stack || e)) }
}

const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/lib/lab/focus/frequencies.ts'), 'utf8'), { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText
let bad = 0
const server = http.createServer((q, a) => {
  const parts = []
  q.on('data', d => parts.push(d)).on('end', () => {
    const body = Buffer.concat(parts)
    if (q.url === '/frequencies.js') return a.setHeader('content-type', 'text/javascript').end(js)
    if (q.method === 'GET') return a.setHeader('content-type', 'text/html').end(`<!doctype html><script type="module">(${measure})(${JSON.stringify(args)},${SECONDS},${!!WAV})</script>`)
    a.end()
    if (q.url === '/result') {
      const r = JSON.parse(body), why = []
      if (!(Math.abs(r.lufs - MIDDLE) <= SPREAD)) why.push('loudness')
      if (r.clipped) why.push(`${r.clipped} samples clip`)
      if (!(r.quiet > -60)) why.push('falls silent')
      if (r.late > r.early * 1.8 && r.late > 60) why.push('grows heavier')
      if (r.cpu > 60) why.push('too heavy')
      if (why.length) bad++
      console.log(`${why.length ? 'x' : 'ok'}  ${r.id.padEnd(14)} ${r.lufs.toFixed(1).padStart(6)} LUFS (${r.quiet.toFixed(0)} to ${r.loud.toFixed(0)})  peak ${r.peak.toFixed(1).padStart(5)} dB  cpu ${r.cpu.toFixed(1)}%  ${r.early.toFixed(0)} -> ${r.late.toFixed(0)} ms/s  ${why.join(', ')}`)
    }
    if (q.url.startsWith('/wav?')) { fs.mkdirSync(WAV, { recursive: true }); const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + body.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(body.length, 40); fs.writeFileSync(path.join(WAV, q.url.slice(5).replace(/[^a-z0-9-]/g, '') + '.wav'), Buffer.concat([h, body])) }
    if (q.url === '/done') { if (body.length) { console.error(String(body)); bad++ } process.exit(bad ? 1 : 0) }
  })
}).listen(0, '127.0.0.1', () => {
  const prof = tempProfile('k1n0-focus-')
  closeWith(prof, spawn(chrome, ['--headless=new', '--no-first-run', '--mute-audio', `--user-data-dir=${prof}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }))
  setTimeout(() => { console.error('Too slow'); process.exit(2) }, 300_000).unref()
})
