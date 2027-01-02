// Transaction-safety check for THE K.LAB: runs the site's real encoders and send paths against the
// live K1N0 contract on Ethereum mainnet with eth_call only (a fake wallet records the transaction
// instead of sending it). Nothing is signed or sent. Run: node scripts/tx-check.cjs
const fs = require('fs')
const path = require('path')
const os = require('os')
const PROJECT = process.argv[2] || path.join(__dirname, '..')
const ts = require(path.join(PROJECT, 'node_modules', 'typescript'))
const OUT = path.join(os.tmpdir(), 'klab-tx-check')
fs.rmSync(OUT, { recursive: true, force: true }) // nothing left from an earlier run
fs.mkdirSync(path.join(OUT, 'chain'), { recursive: true })
fs.writeFileSync(path.join(OUT, 'package.json'), '{"type":"commonjs"}')
const CHAIN = fs.readdirSync(path.join(PROJECT, 'src/lib/lab/chain')).map(f => 'chain/' + f.replace(/\.ts$/, ''))
const files = ['onchain', 'design', ...CHAIN] // and whatever they need, so that a new file of theirs is never forgotten
for (let i = 0; i < files.length; i++) {
  const f = files[i], src = fs.readFileSync(path.join(PROJECT, 'src/lib/lab', f + '.ts'), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  fs.writeFileSync(path.join(OUT, f + '.js'), js)
  for (const [, to] of js.matchAll(/require\("(\.[^"]+)"\)/g)) {
    const need = path.posix.join(path.posix.dirname(f), to)
    if (!files.includes(need) && fs.existsSync(path.join(PROJECT, 'src/lib/lab', need + '.ts'))) files.push(need)
  }
}
// a drop made on OpenSea and sold out, in the place of the K1N0 Pass: how passes are found must work on a real one
const DROP = '0x0ed49f5a196dba3c6cecfe6a451c6a4f4663e4df'
process.env.NEXT_PUBLIC_KLAB_PASS = `${DROP},${DROP}`
const oc = require(path.join(OUT, 'onchain.js'))
const ch = require(path.join(OUT, 'chain'))
const de = require(path.join(OUT, 'design.js'))
const { encDesign } = require(path.join(OUT, 'chain/codec.js'))

let pass = 0, fail = 0
const ok = (cond, name, extra = '') => { if (cond) pass++; else { fail++; console.log('FAIL', name, extra) } }
const OWNER = '0x41b199a5194c58b29559a482e919331e1c8eef85' // holder of K1N0 #0 (public)
const RICH = '0x28c6c06298d514db089934071355e5743bf21d60' // a public address with ETH, so a paid eth_call can run
const NOBODY = '0x000000000000000000000000000000000000dead'

function fakeWallet() {
  const sent = []
  return {
    sent,
    provider: {
      async request({ method, params }) {
        if (method === 'eth_chainId') return '0x1'
        if (method === 'eth_sendTransaction') { sent.push(params[0]); return '0x' + 'ab'.repeat(32) }
        throw new Error('unexpected ' + method)
      },
    },
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  console.log('contract', ch.KLAB.address, 'chain', ch.KLAB.chainId)
  ok(ch.KLAB.chainId === 1 && ch.KLAB.address === '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f', 'mainnet contract address')

  // ── A. pure codec checks ──
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
  for (let i = 0; i < 5000; i++) {
    const l = { fx: [rnd(0, 12), rnd(0, 8), rnd(0, 8), rnd(0, 8)], speed: rnd(0, 3), yaw: rnd(-90, 89) * 2, pitch: rnd(20, 89), zoom: rnd(60, 190), motion: rnd(0, 3), finish: rnd(0, 15) }
    const back = oc.decodeLook(oc.encodeLook(l))
    if (JSON.stringify(back) !== JSON.stringify(l)) { ok(false, 'look roundtrip', JSON.stringify(l) + ' -> ' + JSON.stringify(back)); break }
  }
  pass++
  const edgeCams = [{ yaw: -180, pitch: 74, zoom: 1 }, { yaw: 179.9, pitch: 74, zoom: 1 }, { yaw: 360, pitch: 10, zoom: 0.2 }, { yaw: -721, pitch: 95, zoom: 5 },
    { yaw: NaN, pitch: 74, zoom: 1 }, { yaw: 33.3, pitch: 47.6, zoom: 1.234 }, { yaw: 177, pitch: 20, zoom: 0.6 }]
  const edgeLooks = edgeCams.map(cam => oc.lookFromDesign({ ...de.defaultDesign(), look: null, view: '3d', cam }))
  // K1N0 mode: the design's own look is what it mints with
  ok(JSON.stringify(oc.lookFromDesign(de.defaultDesign())) === JSON.stringify(de.ORIGINAL_LOOK), 'K1N0 mode mints its own look')
  ok(oc.mintCheck(de.defaultDesign()).changes.length === 0 && oc.mintCheck(de.defaultDesign()).problems.length === 0, 'the starting design is mint-ready')
  for (const l of edgeLooks) {
    const valid = l.fx.every(v => v === 0) && l.speed === 1 && l.yaw >= -180 && l.yaw <= 178 && l.yaw % 2 === 0 && l.pitch >= 20 && l.pitch <= 89 && l.zoom >= 60 && l.zoom <= 190
    ok(valid, 'lookFromDesign in range', JSON.stringify(l))
    ok(oc.encodeLook(oc.decodeLook(oc.encodeLook(l))) === oc.encodeLook(l), 'lookFromDesign roundtrip', JSON.stringify(l))
  }
  for (const p of de.PRESETS) {
    const r = oc.mintReady(p)
    const c = oc.mintCheck(r)
    ok(c.changes.length === 0, `mintReady leaves no changes: ${p.name}`, JSON.stringify(c.changes))
    ok(JSON.stringify(oc.mintReady(r)) === JSON.stringify(r), `mintReady idempotent: ${p.name}`)
    ok(JSON.stringify(oc.coloursFromDesign(r).colours) === JSON.stringify(oc.coloursFromDesign(p).colours), `mintReady keeps the mint colours: ${p.name}`)
    // what the panel promises = what the dialog mints
    if (!c.problems.length) ok(oc.validColours(c.colours), `no problems => contract colour rule passes: ${p.name}`)
    else ok(!oc.validColours(c.colours), `problems <=> invalid colours: ${p.name}`)
  }
  for (const t of ['', 'A', "It's #1! a-b_c.d", 'x'.repeat(40), 'K4NCUN0', 'kancuno fan', 'émoji 🚀 ok']) {
    const c = oc.cleanName(t)
    ok(c.length <= 32 && /^[A-Za-z0-9 \-_.'!#]*$/.test(c), 'cleanName output allowed', JSON.stringify(c))
  }
  ok(oc.hasArtistName('K4NCUN0') && oc.hasArtistName('kancuno') && oc.hasArtistName('KANCUN0') && !oc.hasArtistName('K1N0'), 'artist name reserved')

  // ── B. live reads ──
  const supply = await ch.supply()
  console.log('K1N0 so far:', supply)
  ok(supply >= 2, 'the supply is read', String(supply))
  const taken0 = await ch.coloursTaken(oc.LOGO_COLOURS)
  ok(taken0 === 0, '#0 colours reported as taken by #0 (not free)', String(taken0))
  ok(await ch.canSetLook(0, OWNER), 'holder may set the look of #0')
  ok(!(await ch.canSetLook(0, NOBODY)), 'a stranger may not set the look of #0')
  const owned = await ch.ownedBy(OWNER)
  ok(owned.includes(0), 'ownedBy finds #0 for its holder', JSON.stringify(owned))
  const free = await ch.freeNumbers()
  ok(free.length > 0 && !free.includes(0) && free.every(n => n >= 2 && n <= 8362), 'free numbers in 2..8362')
  for (const n of [0, ...owned]) ok(!free.includes(n), `minted #${n} is not offered as free`)

  // a free colour combination
  let colours
  for (let i = 0; i < 40 && !colours; i++) {
    const c = [rnd(0, 15), rnd(0, 15), rnd(0, 15), rnd(0, 15)]
    if (oc.validColours(c) && (await ch.coloursTaken(c)) === false) colours = c
  }
  ok(!!colours, 'found a free colour combination')

  // ── C. what a reveal writes: the design a pass becomes, read back word by word ──
  for (const [i, title] of ['', 'A', 'Neon K1N0', 'x'.repeat(32), "It's #1! a-b_c.d"].entries()) {
    const look = i % 2 ? edgeLooks[i % edgeLooks.length] : oc.LOOK_DEFAULT, id = free[Math.floor(Math.random() * free.length)]
    const d = encDesign(colours, oc.cleanName(title), look, id), at = k => d.slice(k * 64, k * 64 + 64), len = parseInt(at(4), 16)
    ok(d.length % 64 === 0 && at(0) === oc.coloursHex(colours).slice(2).padEnd(64, '0') && parseInt(at(1), 16) === 128 && at(2) === oc.encodeLook(look).slice(2).padEnd(64, '0') && parseInt(at(3), 16) === id
      && Buffer.from(d.slice(5 * 64, 5 * 64 + len * 2), 'hex').toString() === oc.cleanName(title), `the design of a reveal (title ${JSON.stringify(title)})`, d)
  }
  ok(JSON.stringify(oc.coloursFromDesign(de.defaultDesign()).colours) === '[4,2,15,15]', 'the starting design is the mark (cream, pink, lime, lime)')
  { // a pass this wallet does not hold: refused before anything reaches the wallet
    const w = fakeWallet(), why = await ch.sendReveal(w.provider, RICH, 7777, colours, '', oc.LOOK_DEFAULT, free[0]).then(() => '', ch.explain)
    ok(why && !w.sent.length, 'a reveal that cannot work is never sent', why)
  }

  // ── D. setLook dry runs (holder of #0) ──
  // update 5 looks (backgrounds 9-12, motion, finish) only once the live renderer draws them
  const v5 = await ch.rpc('eth_call', [{ to: ch.KLAB.address, data: '0xa2dfe825' + '0c000000f2004a64'.padEnd(64, '0') }, 'latest']).then(r => BigInt(r) === 1n, () => false)
  console.log('live renderer draws update 5 looks:', v5)
  ok(oc.encodeLook({ fx: [12, 8, 8, 8], speed: 3, motion: 3, finish: 15, yaw: 0, pitch: 74, zoom: 100 }) === '0x0c080808ff004a64', 'update 5 look byte')
  ok(oc.encodeLook({ fx: [0, 0, 0, 0], speed: 1, yaw: 0, pitch: 74, zoom: 100 }) === '0x0000000001004a64', 'old looks encode as before')
  const looks = [...edgeLooks, oc.LOOK_DEFAULT]
  if (v5) for (let i = 0; i < 12; i++) looks.push({ fx: [rnd(0, 12), rnd(0, 8), rnd(0, 8), rnd(0, 8)], speed: rnd(0, 3), motion: rnd(0, 3), finish: rnd(0, 15), yaw: rnd(-90, 89) * 2, pitch: rnd(20, 89), zoom: rnd(60, 190) })
  for (let i = 0; i < 24; i++) looks.push({ fx: [rnd(0, 8), rnd(0, 8), rnd(0, 8), rnd(0, 8)], speed: rnd(0, 3), yaw: rnd(-90, 89) * 2, pitch: rnd(20, 89), zoom: rnd(60, 190) })
  looks.push({ fx: [8, 8, 8, 8], speed: 3, yaw: -180, pitch: 20, zoom: 60 }, { fx: [0, 0, 0, 0], speed: 0, yaw: 178, pitch: 89, zoom: 190 })
  for (const l of looks) {
    const w = fakeWallet()
    try {
      await ch.sendLook(w.provider, OWNER, 0, l)
      const tx = w.sent[0]
      ok(tx && tx.to === ch.KLAB.address && !tx.value && tx.data === '0xc4f6a629' + '0'.repeat(64) + oc.encodeLook(l).slice(2).padEnd(64, '0'), 'setLook tx exact', JSON.stringify(l))
    } catch (e) {
      ok(false, 'setLook dry run passes', JSON.stringify(l) + ' ' + ch.explain(e))
    }
    await sleep(200)
  }
  {
    const w = fakeWallet()
    try { await ch.sendLook(w.provider, NOBODY, 0, oc.LOOK_DEFAULT); ok(false, 'stranger setLook must fail') } catch (e) {
      ok(/holder/.test(ch.explain(e)), 'stranger setLook fails with a clear reason', ch.explain(e))
      ok(w.sent.length === 0, 'nothing sent for a stranger')
    }
  }
  // wrong chain: the wallet refuses to switch → nothing is sent
  {
    const sent = []
    const wrong = { async request({ method }) { if (method === 'eth_chainId') return '0xaa36a7'; if (method === 'wallet_switchEthereumChain') throw new Error('no'); if (method === 'eth_sendTransaction') sent.push(1); return null } }
    try { await ch.ensureChain(wrong); ok(false, 'wrong chain must stop') } catch (e) { ok(/Switch your wallet/.test(e.message), 'wrong chain stops with a clear reason'); ok(!sent.length, 'nothing sent on a wrong chain') }
    const liar = { async request({ method }) { if (method === 'eth_chainId') return '0xaa36a7'; return null } } // accepts the switch, stays
    try { await ch.ensureChain(liar); ok(false, 'a wallet that pretends to switch must stop') } catch { pass++ }
  }

  // ── the passes a wallet holds, read as the site does, then from each public node by itself ──
  const holder = '0x' + (await ch.rpc('eth_call', [{ to: DROP, data: '0x6352211e' + (7777).toString(16).padStart(64, '0') }, 'latest'])).slice(26), passes = await ch.passesOf(holder).catch(e => e.message)
  ok(Array.isArray(passes) && passes.includes(7777), 'the holder of pass #7777 of a real drop finds it', String(passes))
  ok((await ch.passesOf(NOBODY.replace('dead', 'beef'))).length === 0, 'a wallet with no pass finds none')
  const { PASS_FINDER } = require(path.join(OUT, 'chain/pass-finder.js')), w64 = x => BigInt(x).toString(16).padStart(64, '0')
  let nodes = 0
  for (const url of ch.KLAB.chain.rpcs) {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ data: PASS_FINDER + w64(DROP) + w64(holder) + w64(4500) + w64(8999) + w64(50) }, 'latest'] }), signal: AbortSignal.timeout(15000) }).then(x => x.json()).catch(() => null)
    if (r?.result?.length > 2) nodes++; else console.log('  a public node did not list the passes:', url)
  }
  ok(nodes >= 2, 'at least two public nodes list the passes of a holder', `${nodes} did`)

  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2) })
