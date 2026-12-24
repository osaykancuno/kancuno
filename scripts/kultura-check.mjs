// The rules of KULTURA, tried one by one.
//   node scripts/kultura-check.mjs            links, addresses, texts, pictures and signatures (no network)
//   node scripts/kultura-check.mjs --live     also reads real works from their blockchains and platforms
//   node scripts/kultura-check.mjs --api URL  the running site, with scripts/kultura-local.mjs beside it
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { secp256k1 } from '@noble/curves/secp256k1'
import { keccak_256 } from '@noble/hashes/sha3'

const SRC = new URL('../src/', import.meta.url)
registerHooks({ // the site's own TypeScript, as it is
  resolve(name, ctx, next) {
    const base = name.startsWith('@/') ? new URL(name.slice(2), SRC) : /^\.\.?\//.test(name) && ctx.parentURL?.startsWith(SRC.href) ? new URL(name, ctx.parentURL) : null
    if (base) for (const end of ['.ts', '/index.ts']) if (existsSync(fileURLToPath(base.href + end))) return { url: base.href + end, format: 'module-typescript', shortCircuit: true }
    return next(name, ctx)
  },
})
let good = 0, bad = 0
const ok = (is, what, more = '') => { if (is) good++; else { bad++; console.log('  FAILED', what, more) } }
const K = 'KT1RJ6PbjHpwc3M5rw5s2Nbmefwbuwbdxton', A = '0xB932a70A57673d89f4acfFBE830E8ed7f75Fb9e0', a = A.toLowerCase()

async function rules() {
  const { parseLink } = await import('@/lib/kultura/platforms')
  const { allowed, isPublic, read } = await import('@/lib/kultura/server/net')
  const { draw, places, plain } = await import('@/lib/kultura/server/art')
  const { checksum } = await import('@/lib/kultura/server/auth')

  for (const [from, to] of [
    [`https://opensea.io/item/ethereum/${A}/40000`, `https://opensea.io/item/ethereum/${a}/40000`],
    [`opensea.io/it/assets/base/${A}/7?tab=x#y`, `https://opensea.io/item/base/${a}/7`],
    [`https://www.opensea.io/assets/${A}/7`, `https://opensea.io/item/ethereum/${a}/7`],
    [`https://superrare.com/${A}/first-supper-40000`, `https://superrare.com/artwork/eth/${a}/40000`],
    [`https://rarible.com/token/${A}:5`, `https://rarible.com/ethereum/items/${a}:5`],
    [`https://rarible.com/base/items/${A}:5`, `https://rarible.com/base/items/${a}:5`],
    [`https://www.artblocks.io/token/1/${A}/78000000`, `https://www.artblocks.io/token/1/${a}/78000000`],
    [`https://gallery.manifold.xyz/${A}/1`, `https://gallery.manifold.xyz/${a}/1`],
    [`https://zora.co/collect/base:${A}/3`, `https://zora.co/collect/base:${a}/3`],
    [`https://www.transient.xyz/nfts/ethereum/${A}/3`, `https://www.transient.xyz/nfts/ethereum/${a}/3`],
    [`https://magiceden.io/item-details/ethereum/${A}/3`, `https://magiceden.io/item-details/ethereum/${a}/3`],
    ['https://objkt.com/tokens/hicetnunc/152', `https://objkt.com/tokens/${K}/152`], ['https://teia.art/objkt/152', 'https://teia.art/objkt/152'],
  ]) { const p = parseLink(from); ok(p.url === to, from, JSON.stringify(p)); ok(parseLink(p.url).url === to, 'again ' + to) }
  for (const x of ['', 'javascript:alert(1)', 'data:text/html,<script>', 'https://opensea.io.evil.com/item/ethereum/' + A + '/1', 'https://evil.com/?https://opensea.io', 'https://opensea.io@evil.com/', 'https://user:pw@opensea.io/item/ethereum/' + A + '/1',
    'https://opensea.io:8443/item/ethereum/' + A + '/1', 'ftp://opensea.io/item/ethereum/' + A + '/1', 'http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'https://constructor/', 'https://оpensea.io/item/ethereum/' + A + '/1', 'x'.repeat(500)]) ok(parseLink(x) === 'platform', 'must refuse ' + x.slice(0, 60))
  for (const x of ['https://opensea.io/collection/k1n0', `https://opensea.io/item/ethereum/${A}/1%22onload=`, `https://opensea.io/item/ethereum/${A}/../../x`, `https://opensea.io/item/constructor/${A}/1`, `https://opensea.io/item/ethereum/0x12/1`, 'https://opensea.io/item/ethereum/%E0%A4%A/1',
    `https://zora.co/collect/__proto__:${A}/1`, 'https://objkt.com/tokens/KT1<script>/1', 'https://teia.art/objkt/-1', `https://opensea.io/item/ethereum/${A}/${'9'.repeat(79)}`]) ok(parseLink(x) === 'work', 'not one work ' + x.slice(0, 70), JSON.stringify(parseLink(x)))

  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:0:1::1', '2001:db8::1', 'x']) ok(!isPublic(ip), 'private ' + ip)
  for (const ip of ['1.1.1.1', '104.18.0.1', '2606:4700::1111', '2a00:1450:4002::200e']) ok(isPublic(ip), 'public ' + ip)
  for (const h of ['evil.com', 'opensea.io.evil.com', 'evilseadn.io', 'xarweave.net', 'localhost', '169.254.169.254', 'metadata.google.internal']) ok(!allowed(h), 'host ' + h)
  for (const u of ['https://evil.com/', 'http://opensea.io/', 'https://opensea.io:444/', 'https://a:b@opensea.io/', 'file:///etc/passwd', 'https://127.0.0.1/']) ok(await read(u, 10, AbortSignal.timeout(3000)).then(() => 0, e => e.message === 'Not on the list'), 'read ' + u)
  const cid = 'QmSxUBJtaDRcFW8sWgGuGNpL8TY8W3HyVRLx97w8nSS3oN'
  ok(places(`ipfs://${cid}/a b.png`)[0] === `https://ipfs.io/ipfs/${cid}/a%20b.png`, 'ipfs'); ok(places(`https://evil.com/ipfs/${cid}`).every(u => !u.includes('evil')), 'someone else\'s gateway is not asked')
  ok(places('https://evil.com/x.png').length === 0, 'unknown host'); ok(places('ar://' + 'a'.repeat(43)).length === 1, 'arweave'); ok(places(`ipfs://${cid}/../../x`).every(u => !u.includes('/../')) || places(`ipfs://${cid}/../../x`).every(u => new URL(u).pathname.startsWith('/')), 'dots')

  ok(plain('  a\u202Eb\u0000\n<b>c</b> \u200B d ', 90) === 'a b <b>c</b> d', 'plain', JSON.stringify(plain('  a\u202Eb\u0000\n<b>c</b> \u200B d ', 90))); ok(plain(5, 9) === '' && plain('x'.repeat(200), 90).length === 90, 'plain length'); ok([...plain('a' + '\u0301'.repeat(50), 90)].length < 5, 'zalgo')
  const { kinOf, paintKey, soldOut } = await import('@/lib/kultura/kin'), row = [12, '04020f07', '0000000001004a64', 'Sunday', 1.79e9, 0, 0]
  ok(kinOf(row).c.join() === '4,2,15,7' && kinOf(row).title === 'Sunday', 'a K1N0'); for (const [i, v] of [[1, '0402'], [1, '04020f0g'], [2, ''], [2, '<img src=x>']]) ok(kinOf(row.with(i, v)) === null, 'not a K1N0 ' + v)
  ok(paintKey(kinOf(row)) === '' && paintKey(kinOf(row.with(5, 3))) === 's3' && paintKey(kinOf(row.with(6, 1.79e9))) === 'k12-1790000000', 'where a paint is'); ok(soldOut({ editions: 3, sold: 3 }) && !soldOut({ editions: 0, sold: 9 }), 'an open skin never ends')
  ok(checksum('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed') === '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', 'checksum')

  const pic = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#ff0000' } }).withMetadata({ exif: { IFD0: { Copyright: 'secret' } } }).jpeg().toBuffer()
  const d = await draw(pic), meta = await sharp(Buffer.from(d.l, 'base64')).metadata()
  ok(meta.format === 'webp' && meta.width === 1280 && meta.height === 640 && !meta.exif, 'redrawn', JSON.stringify(meta)); ok(d.w === 1280 && d.h === 640 && /^#f/.test(d.colour), 'size and colour', d.colour)
  const px = await draw(await sharp({ create: { width: 24, height: 24, channels: 4, background: '#0000ff80' } }).png().toBuffer()); ok(px.w === 1272, 'pixel art grows by whole squares', px.w)
  const svg = t => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24">${t}</svg>`)
  const s = await draw(svg('<rect width="24" height="24" fill="lime"/><script>alert(1)</script><image xlink:href="file:///C:/Windows/win.ini" width="9" height="9"/><image href="http://127.0.0.1:9/x.png" width="9" height="9"/>')); ok(s.w === 1280, 'svg as a flat picture', s.w)
  for (const [t, f] of [['html', Buffer.from('<html><script>1</script>')], ['empty', Buffer.alloc(0)], ['tiny', await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer()], ['strip', await sharp({ create: { width: 2000, height: 20, channels: 3, background: 'red' } }).png().toBuffer()], ['cut', pic.subarray(0, 900)]]) ok(await draw(f).then(() => 0, () => 1), 'not a picture: ' + t)
}

async function live() {
  const { parseLink } = await import('@/lib/kultura/platforms'), { readArt } = await import('@/lib/kultura/server/art')
  await Promise.all([`https://superrare.com/artwork/eth/${A}/40000`, 'https://www.artblocks.io/token/1/0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/78000000', 'https://opensea.io/item/ethereum/0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d/1',
    'https://opensea.io/item/ethereum/0x9c8ff314c9bc7f6e59a9d9225fb22946427edc03/1', 'https://teia.art/objkt/152', 'https://opensea.io/item/ethereum/0x3b3ee1931dc30c1957379fac9aba94d1c48a5405/1000'].map(async u => {
    const t = Date.now(), r = await readArt(parseLink(u).art)
    ok(r, u); console.log(' ', ((Date.now() - t) / 1000).toFixed(1) + ' s', r ? `${r.title} · ${r.drawn.w}x${r.drawn.h} · ${Math.round(r.drawn.l.length * 0.75 / 1024)} KB` : 'nothing', '·', u.slice(8, 60))
  }))
}

async function api(site) {
  const B = site + '/klab/kultura/api', chain = (p, b) => fetch('http://127.0.0.1:8545' + p, { method: 'POST', body: JSON.stringify(b) }).then(r => r.json())
  const hex = b => Buffer.from(b).toString('hex')
  const wallet = () => { const key = secp256k1.utils.randomPrivateKey(); return { key, a: '0x' + hex(keccak_256(secp256k1.getPublicKey(key, false).slice(1))).slice(-40) } }
  const sign = (w, m) => { const b = Buffer.from(m), s = secp256k1.sign(keccak_256(Buffer.concat([Buffer.from(`\x19Ethereum Signed Message:\n${b.length}`), b])), w.key); return '0x' + s.toCompactHex() + (27 + s.recovery).toString(16) }
  const ask = async (method, path, body, cookie = '', head = {}) => { const r = await fetch(B + path, { method, headers: { origin: site, 'content-type': 'application/json', cookie, ...head }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null), r } }
  const enter = async w => { const { j } = await ask('POST', '/session', { address: w.a }); const p = await ask('PUT', '/session', { nonce: j.nonce, signature: sign(w, j.message) }); return { cookie: p.r.headers.get('set-cookie')?.split(';')[0] ?? '', me: p.j.me, s: p.s, set: p.r.headers.get('set-cookie') } }
  const me = wallet(), other = wallet(), third = wallet(), poor = wallet()
  // the same keeper at every run: the site remembers who it is for ten minutes
  const kk = Buffer.alloc(32, 7), keeper = { key: kk, a: '0x' + hex(keccak_256(secp256k1.getPublicKey(kk, false).slice(1))).slice(-40) }
  // other works at every run: twelve Nouns in a row that are all still there (some were burned)
  const there = async id => { const r = await fetch('https://ethereum-rpc.publicnode.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: '0x9c8ff314c9bc7f6e59a9d9225fb22946427edc03', data: '0x6352211e' + id.toString(16).padStart(64, '0') }, 'latest'] }) }).then(r => r.json()); return !!r.result }
  let N = Date.now() % 900 + 10
  for (let i = 0; i < 12 && !(await Promise.all(Array.from({ length: 12 }, (_, k) => there(N + 1 + k)))).every(Boolean); i++) N += 13
  const NAME = 'Test <b>' + N + '</b>'
  await chain('/hold', { [me.a]: 10, [other.a]: 1, [third.a]: 1, [keeper.a]: 1 }); await chain('/owner', keeper.a); await chain('/forget', 1)

  const n = (await ask('POST', '/session', { address: me.a })).j
  ok(n.message.startsWith(new URL(site).host + ' wants you to sign in'), 'the text names this site')
  ok((await ask('PUT', '/session', { nonce: n.nonce, signature: sign(other, n.message) })).s === 401, 'someone else\'s signature')
  ok((await ask('PUT', '/session', { nonce: n.nonce, signature: sign(me, n.message) })).s === 401, 'a text is used once')
  const m = await enter(me); ok(m.s === 200 && m.me.holder && !m.me.keeper, 'a holder enters', JSON.stringify(m.me)); ok(/HttpOnly; Secure; SameSite=Strict/.test(m.set), 'cookie')
  const p = await enter(poor); ok(p.me && !p.me.holder, 'without a K1N0'); const link = i => `https://opensea.io/item/ethereum/0x9c8ff314c9bc7f6e59a9d9225fb22946427edc03/${N + i}` // Nouns: picture and words are all on-chain, so quick to read
  ok((await ask('POST', '/preview', { url: link(1) }, p.cookie)).s === 403, 'no K1N0, no preview'); ok((await ask('POST', '/preview', { url: link(1) })).s === 401, 'no session')
  ok((await ask('POST', '/preview', { url: link(1) }, m.cookie, { origin: 'https://evil.com' })).s === 403, 'another site'); ok((await ask('POST', '/preview', { url: link(1) }, m.cookie, { 'content-type': 'text/plain' })).s === 415, 'a plain form')
  ok((await ask('POST', '/preview', { url: 'https://evil.com/1' }, m.cookie)).s === 400, 'unknown platform'); ok((await ask('POST', '/preview', '[1]', m.cookie)).s === 400 && (await ask('POST', '/preview', 'x'.repeat(9000), m.cookie)).s === 413, 'bad bodies')
  ok((await ask('POST', '/preview', { url: `https://opensea.io/item/ethereum/${process.env.NEXT_PUBLIC_KLAB_ADDRESS ?? '0x' + '0'.repeat(38) + 'b1'}/1` }, m.cookie)).s === 409, 'a K1N0 is not hung here')

  const hang = async (who, i, url = link(i)) => { const name = NAME, d = await ask('POST', '/preview', { url }, who); return d.s !== 200 ? d : ask('POST', '/work', { id: d.j.work.id, name, x: '@test_1', mine: true }, who) }
  const d = await ask('POST', '/preview', { url: link(1) }, m.cookie); ok(d.s === 200, 'preview', JSON.stringify(d.j))
  ok((await ask('POST', '/work', { id: d.j.work.id, name: 'Test', x: '', mine: false }, m.cookie)).s === 400, 'must say it is theirs'); ok((await ask('POST', '/work', { id: d.j.work.id, name: 'Test', x: 'a b', mine: true }, m.cookie)).s === 400, 'bad X name')
  ok((await ask('POST', '/work', { id: 'f'.repeat(32), name: 'Test', x: '', mine: true }, m.cookie)).s === 409, 'not the one prepared')
  const three = []; for (const i of [1, 2, 3]) three.push(await hang(m.cookie, i))
  ok(three.every(x => x.s === 200) && three[2].j.works.length === 3, 'three works', JSON.stringify(three.map(x => x.j.error))); ok((await hang(m.cookie, 4)).s === 409, 'never a fourth, with ten K1N0')
  const o = await enter(other); ok((await hang(o.cookie, 1)).s === 409, 'the same work twice'); const same = await hang(o.cookie, 0, link(1).replace('opensea.io/item/ethereum/', 'rarible.com/ethereum/items/').replace(/\/(\d+)$/, ':$1')); ok(same.s === 409, 'nor through another platform', JSON.stringify(same.j)); const o5 = await hang(o.cookie, 5); ok(o5.s === 200, 'another artist', JSON.stringify(o5.j))
  const wall = async () => { await chain('/forget', 1); return (await ask('GET', '/works')).j.works }
  let w = await wall(); const mine = x => x.filter(y => y.artist.name === NAME); ok(mine(w).length === 4, 'on the wall', mine(w).length); ok(!JSON.stringify(w).includes(me.a.slice(2)), 'no wallet is shown')
  { const w1 = three[2].j.works[1], page = await (await fetch(`${site}/kultura?w=${w1.id}`)).text(); ok(page.includes(`/api/image/${w1.id}/l`) && !page.includes('<b>' + N), 'the link of a work shows it, and its name cannot write into the page'); ok((await (await fetch(site + '/kultura?w=%22%3E%3Cscript%3E')).text()).includes('og/kultura.jpg'), 'any other link shows the room') }
  const id = three[2].j.works[0].id, img = async i => { const r = await fetch(`${B}/image/${i}/l`); return [r.status, r.headers.get('content-type'), r.headers.get('x-content-type-options')].join() }
  ok(await img(id) === '200,image/webp,nosniff', 'picture', await img(id)); ok((await img('../../x')).startsWith('404'), 'no other key')
  ok((await ask('DELETE', '/work', { id }, o.cookie)).s === 409, 'not someone else\'s'); ok((await ask('GET', '/desk', undefined, m.cookie)).s === 403, 'the desk is the keeper\'s')
  await ask('POST', '/report', { id, why: 'stolen' }); await ask('POST', '/report', { id, why: 'stolen' }); ok((await ask('POST', '/report', { id, why: '__proto__' })).s === 400, 'reason')
  const k = await enter(keeper), desk = (await ask('GET', '/desk', undefined, k.cookie)).j.works; ok(desk[0].id === id && desk[0].reports.stolen === 1, 'one report a visitor, first on the desk')
  ok((await ask('POST', '/desk', { id, act: 'stolen' }, k.cookie)).s === 200 && mine(await wall()).length === 3 && (await img(id)).startsWith('404'), 'taken down')
  await ask('POST', '/desk', { id, act: 'on' }, k.cookie); ok(mine(await wall()).length === 4, 'put back'); await ask('POST', '/desk', { id, act: 'stolen' }, k.cookie)
  ok((await ask('DELETE', '/work', { id }, m.cookie)).j.works.length === 2 && (await hang(m.cookie, 1)).s === 409, 'a work taken down does not come back')
  const t = await enter(third), real = await hang(t.cookie, 1); ok(real.s === 200, 'but its real artist can hang it', JSON.stringify(real.j)); const rid = real.j.works[0].id
  await ask('POST', '/desk', { id: rid, act: 'unsafe' }, k.cookie); ok((await hang(o.cookie, 1)).s === 409, 'not suitable: for no one'); await ask('POST', '/desk', { id: rid, act: 'on' }, k.cookie); await ask('DELETE', '/work', { id: rid }, t.cookie)
  { // the K1N0 of the wall, and what an artist chose to show next to the works
    const all = async () => { await new Promise(r => setTimeout(r, 7200)); return (await ask('GET', '/k1n0/new')).j }, num = 3000 + N, is = x => x.find(y => y[0] === num)
    const was = (await all()).n; await chain('/kin', { [num]: { holder: me.a, title: 'Test ' + N } }); const now = await all()
    ok(now.n === was + 1 && is(now.kin)?.[3] === 'Test ' + N, 'a K1N0 just revealed is told', JSON.stringify([was, now.n])); ok(!JSON.stringify(now).includes(me.a.slice(2)), 'and not who holds it')
    ok((await ask('GET', '/k1n0/of/' + me.a)).j.ids.includes(num) && (await ask('GET', '/k1n0/of/0x12')).s === 400, 'the K1N0 of a wallet'); ok((await ask('GET', '/k1n0?x=1')).r.redirected && (await ask('GET', '/skins')).s === 200, 'one address for one answer')
    const ties = async () => { await wall(); return (await ask('GET', '/works')).j.ties.find(x => x.name === NAME) }, card = tie => ask('PUT', '/work', { name: NAME, x: 'test_1', tie }, m.cookie)
    ok(!(await ties()), 'nothing is tied unless asked'); ok((await card(true)).j.tie === true, 'asked'); const t1 = await ties(); ok(t1?.wallet === me.a && t1.kin.includes(num), 'tied', JSON.stringify(t1)); await card('yes'); ok(!(await ties()), 'and untied')
    ok((await ask('PUT', '/work', { name: 'Nobody', x: '', tie: true }, t.cookie)).j.name === '', 'no card for who has no work and is no artist')
    const kid = 'k' + num, tell = i => ask('POST', '/report', { id: i, why: 'unsafe' }); await tell(kid); await tell(kid); await tell('k8111'); await tell('k0012'); await tell('s1')
    const told = async () => (await ask('GET', '/desk', undefined, k.cookie)).j.pieces, p1 = (await told()).find(x => x.piece === kid); ok(p1?.reports.unsafe === 1 && p1.name === 'Test ' + N && !(await told()).some(x => ['k8111', 'k0012', 's1'].includes(x.piece)), 'reported once, and only what there is', JSON.stringify(p1))
    ok((await ask('POST', '/desk', { id: kid, act: 'unsafe' }, m.cookie)).s === 403 && (await ask('POST', '/desk', { id: kid, act: 'unsafe' }, k.cookie)).j.pieces.find(x => x.piece === kid).plain, 'only the keeper shows it plain'); ok(is((await all()).kin)[3] === '' && !(await (await fetch(`${site}/kultura?k=${num}`)).text()).includes('Test ' + N), 'plain: no title on the wall nor in its link')
    await ask('POST', '/desk', { id: kid, act: 'on' }, k.cookie); await ask('POST', '/desk', { id: kid, act: 'clear' }, k.cookie); ok(is((await all()).kin)[3] === 'Test ' + N && !(await told()).some(x => x.piece === kid), 'and back')
    for (const key of ['s1', 'k12-5', '..%2fx', 'x', 's999999999']) ok((await fetch(`${B}/paint/${key}`)).status === 404, 'no paint at ' + key)
  }
  const race = await Promise.all([hang(m.cookie, 6), hang(m.cookie, 7), hang(o.cookie, 8)]); ok((await ask('GET', '/session', undefined, m.cookie)).j.me.works.length === 3, 'two at once', race.map(x => x.s).join())

  { // taking down the only work and hanging another at the same instant: nothing may stay locked
    const one = await hang(t.cookie, 11), d = await ask('POST', '/preview', { url: link(12) }, t.cookie)
    const [x, y] = await Promise.all([ask('DELETE', '/work', { id: one.j.works[0].id }, t.cookie), ask('POST', '/work', { id: d.j.work.id, name: NAME, x: '', mine: true }, t.cookie)])
    const now = (await ask('GET', '/session', undefined, t.cookie)).j.me.works; ok(x.s === 200 && y.s === 200 && now.length === 1, 'down and up at once', [x.s, y.s, now.length].join())
    await ask('DELETE', '/work', { id: now[0]?.id }, t.cookie); const again = await hang(t.cookie, 12); ok(again.s === 200, 'and it can hang again', JSON.stringify(again.j)); await ask('DELETE', '/work', { id: again.j.works?.[0].id }, t.cookie)
    ok(!(await chain('/keys', 1)).some(k => k.startsWith('kult:lock:')), 'no lock left')
  }
  await chain('/hold', { [me.a]: 0 }); w = await wall(); ok((await img(three[2].j.works[1].id)).startsWith('404'), 'sold: its pictures too'); ok(mine(w).length === 2, 'sold: off the wall at once', mine(w).length); ok((await hang(m.cookie, 9)).s === 403, 'sold: nothing more to add')
  await chain('/hold', { [me.a]: 1 }); ok(mine(await wall()).length === 5, 'and back with a K1N0'); ok((await img(three[2].j.works[1].id)).startsWith('200'), 'pictures too'); await chain('/hold', { [me.a]: 0 }); await wall(); await chain('/age', 25 * 3600_000); await wall()
  const left = three[2].j.works.map(x => x.id), keys = await chain('/keys', 1); ok(!keys.some(x => x.includes(me.a) || left.some(i => x.includes(i))), 'a day later nothing is left', keys.filter(x => x.includes(me.a)).join())
  for (const x of (await ask('GET', '/session', undefined, o.cookie)).j.me.works) await ask('DELETE', '/work', { id: x.id }, o.cookie) // tidy for the next run
  ok((await ask('DELETE', '/session', undefined, o.cookie)).s === 200 && (await ask('GET', '/session', undefined, o.cookie)).j.me === null, 'leaving')
  let last = 0; for (let i = 0; i < 24; i++) last = (await ask('POST', '/session', { address: me.a })).s; ok(last === 200, 'many people behind one address come in', last)
  await Promise.all(Array.from({ length: 300 }, () => ask('POST', '/session', { address: me.a }))); last = (await ask('POST', '/session', { address: me.a })).s; ok(last === 429, 'but not a machine', last)
  await chain('/down', true); ok([503].includes((await ask('GET', '/session')).s), 'store down'); await chain('/down', false); await chain('/forget', 1)
}
const at = process.argv.indexOf('--api')
if (at > 0) await api(process.argv[at + 1].replace(/\/$/, '')); else { await rules(); if (process.argv.includes('--live')) await live() }
console.log(bad ? `KULTURA: ${bad} FAILED, ${good} fine` : `KULTURA OK · ${good} checks`)
process.exit(bad ? 1 : 0)
