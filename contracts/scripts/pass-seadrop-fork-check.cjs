// The reveal rehearsed with the contracts OpenSea Studio really uses for its drops (2026-12), on a local copy of
// mainnet: passes of real drops, then a K1N0 Pass drop of our own, minted through SeaDrop and revealed.
// Accounts are impersonated on the fork only: nothing reaches mainnet.
// Run: FORK_URL=https://ethereum-rpc.publicnode.com npx hardhat run --no-compile scripts/pass-seadrop-fork-check.cjs
const { ethers, network } = require('hardhat')
const KLAB = '0x25c8518e54b7cbb6cfe16d11bda5d543fb9e397f', ADAPTER = '0xde152afb7db5373f34876e1499fbd893a82dd336'
const { VALIDATOR, PASS, makeDrop, buy } = require('./seadrop.cjs')
const DROPS = { 'Regenz, validator, options 2': '0x0ed49f5a196dba3c6cecfe6a451c6a4f4663e4df', 'Crawlers, validator, options 6': '0x0c56fab17e3238ae9c54ffda41f3d48c1c287b7c', 'Lil Froggy, no validator': '0x2cf9b5c4b581c429bd949b2b3934b6e1e284aec6' }
let failed = 0
const ok = (c, name, extra = '') => { console.log(c ? '  ok  ' : '  FAIL', name, extra); if (!c) failed++ }
const as = async a => { await network.provider.request({ method: 'hardhat_impersonateAccount', params: [a] }); await network.provider.request({ method: 'hardhat_setBalance', params: [a, '0x1000000000000000000'] }); return ethers.getSigner(a) }
const why = e => String(e?.data ?? e?.error?.data ?? e?.message ?? e).slice(0, 90)
async function main() {
  const [me, buyer, friend] = await ethers.getSigners()
  const klab = await ethers.getContractAt('KLab', KLAB), owner = await as(await klab.owner())
  const free = []; for (let a = 1; free.length < 14 && a < 16; a++) for (let b = 1; free.length < 14 && b < 4; b++) { const c = '0x00' + [a, b, 5].map(v => v.toString(16).padStart(2, '0')).join(''); if (!(await klab.coloursTaken(c).catch(() => [true]))[0]) free.push(c) }
  let id = 5000
  const design = (n = ++id, c = free.pop()) => ethers.AbiCoder.defaultAbiCoder().encode(['bytes4', 'string', 'bytes8', 'uint256'], [c, 'Rehearsal', '0x0000000001004a64', n])
  const redeemFor = async pass => { const r = await (await ethers.getContractFactory('KLabPassRedeem')).deploy(KLAB, pass, false, ADAPTER); await r.waitForDeployment(); await (await klab.connect(owner).setExtension(await r.getAddress(), true)).wait(); return r }
  const reveal = async (pass, r, who, passId) => { const d = design(), to = await r.getAddress(), f = pass.connect(who)['safeTransferFrom(address,address,uint256,bytes)'], gas = await f.estimateGas(who.address, to, passId, d), rc = await (await f(who.address, to, passId, d, { gasLimit: gas })).wait(); return { n: id, used: Number(rc.gasUsed), limit: Number(gas) } }

  if (!process.env.ONLY_OURS) for (const [name, a] of Object.entries(DROPS)) {
    console.log(name)
    try {
      const pass = await ethers.getContractAt(PASS, a), r = await redeemFor(a)
      let who, n = Number(await pass.totalSupply())
      for (let k = 0; k < 12 && !who; k++, n -= 1) { const o = await pass.ownerOf(n).catch(() => null); if (o && (await ethers.provider.getCode(o)) === '0x') who = o; if (who) break }
      if (!who) { ok(false, 'no plain holder found'); continue }
      const v = await reveal(pass, r, await as(who), n)
      ok((await klab.ownerOf(v.n)) === who && (await pass.ownerOf(n)) === await r.getAddress(), `a real holder reveals item #${n}`, `gas ${v.used}, limit ${v.limit}`)
      ok((await r.agentOf(v.n))[0], 'born an agent')
    } catch (e) { ok(false, 'reveal', why(e)) }
  }

  console.log('A K1N0 Pass drop of our own')
  const before = await ethers.provider.getBalance(owner.address), pass = await makeDrop(owner), addr = await pass.getAddress()
  const paid = await ethers.provider.getBalance(owner.address), m = await buy(pass, buyer, 5)
  ok((await pass.balanceOf(buyer.address)) === 5n, 'five passes minted at 0.0024 ETH', `gas ${m.gasUsed}; to the artist ${ethers.formatEther(await ethers.provider.getBalance(owner.address) - paid)} ETH; the drop cost ${ethers.formatEther(before - paid)} ETH of gas`)
  const r = await redeemFor(addr), ra = await r.getAddress()
  let v = await reveal(pass, r, buyer, 1); ok((await klab.ownerOf(v.n)) === buyer.address, 'no validator: revealed', `gas ${v.used}, limit ${v.limit}`)
  await (await pass.connect(owner).setTransferValidator(VALIDATOR)).wait()
  v = await reveal(pass, r, buyer, 3); ok((await klab.ownerOf(v.n)) === buyer.address, 'with the validator: revealed, from the middle of the five', `gas ${v.used}, limit ${v.limit}`)
  await (await pass.connect(buyer).transferFrom(buyer.address, friend.address, 4)).wait()
  v = await reveal(pass, r, friend, 4); ok((await klab.ownerOf(v.n)) === friend.address && (await r.revealedBy(v.n)) === friend.address, 'a pass given to a friend: the friend reveals it')
  const taken = v.n
  let e1; try { await pass.connect(buyer)['safeTransferFrom(address,address,uint256,bytes)'].staticCall(buyer.address, ra, 5, design(taken)) } catch (e) { e1 = why(e) }
  ok(e1 && (await pass.ownerOf(5)) === buyer.address, 'a number already taken: refused, the pass stays', e1)
  let e2; try { await r.connect(owner).returnPass.staticCall(1, buyer.address) } catch (e) { e2 = why(e) }
  ok(e2, 'a redeemed pass never leaves', e2)

  console.log('Holders whose wallet is a contract (Safe, Coinbase Smart Wallet…)')
  const safe = await as(await (await (await ethers.getContractFactory('MockPass721')).deploy()).getAddress()) // any address with code
  await buy(pass, buyer, 4)
  const rules = await ethers.getContractAt(['function setRulesetOfCollection(address,uint8,address,uint8,uint16)'], VALIDATOR)
  await (await pass.connect(owner).setTransferValidator(ethers.ZeroAddress)).wait()
  for (const p of [6, 7, 8]) await (await pass.connect(buyer).transferFrom(buyer.address, safe.address, p)).wait()
  const attempt = async p => { try { const x = await reveal(pass, r, safe, p); return (await klab.ownerOf(x.n)) === safe.address ? 'yes' : 'no' } catch (e) { return 'no ' + why(e) } }
  // sent without a design by mistake (a wallet's own "send" button): THE K.LAB can give it back
  const giveBack = async () => { await (await pass.connect(buyer).transferFrom(buyer.address, ra, 5)).wait(); try { await (await r.connect(owner).returnPass(5, buyer.address)).wait(); return 'yes' } catch (e) { return 'no ' + why(e) } }
  ok((await attempt(6)) === 'yes' && (await giveBack()) === 'yes', 'no validator: they can reveal, and a pass sent by mistake can be given back')
  await (await pass.connect(owner).setTransferValidator(VALIDATOR)).wait()
  const set = async o => (await rules.connect(owner).setRulesetOfCollection(addr, 0, ethers.ZeroAddress, 0, o)).wait()
  // many real drops have options 2: contract wallets are shut out there. 6 lets them in: check it on the real pass
  await set(2)
  ok((await attempt(7)).startsWith('no'), 'validator, options 2: they can not, as expected')
  ok((await giveBack()).startsWith('no'), 'validator, options 2: a pass sent by mistake is stuck here, as expected')
  await set(6)
  let e4 = ''; try { await (await r.connect(owner).returnPass(5, buyer.address)).wait() } catch (e) { e4 = why(e) }
  ok((await attempt(7)) === 'yes', 'validator, options 6: they can reveal')
  ok(!e4 && (await pass.ownerOf(5)) === buyer.address, 'validator, options 6: the stuck pass goes back', e4)
  console.log(failed ? failed + ' FAILED' : 'SEADROP OK'); if (failed) process.exit(1)
}
main().catch(e => { console.error(e); process.exit(1) })
