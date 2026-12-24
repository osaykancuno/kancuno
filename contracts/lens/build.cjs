// Compiles PassFinder.sol into src/lib/lab/chain/pass-finder.ts. Run after any change to it: node contracts/lens/build.cjs
const fs = require('fs'), path = require('path'), solc = require('solc')
const src = fs.readFileSync(path.join(__dirname, 'PassFinder.sol'), 'utf8')
const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { 'PassFinder.sol': { content: src } }, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { appendCBOR: false, bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['evm.bytecode.object'] } } } })))
const bad = (out.errors ?? []).filter(e => e.severity === 'error'); if (bad.length) throw new Error(bad.map(e => e.formattedMessage).join('\n'))
const code = out.contracts['PassFinder.sol'].PassFinder.evm.bytecode.object
fs.writeFileSync(path.join(__dirname, '../../src/lib/lab/chain/pass-finder.ts'), `// Made by contracts/lens/build.cjs from contracts/lens/PassFinder.sol: do not edit.\nexport const PASS_FINDER =\n  '0x${code}'\n`)
console.log(code.length / 2, 'bytes')
