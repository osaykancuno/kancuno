// Compiles the readers of this folder into the site. Run after any change to them: node contracts/lens/build.cjs
const fs = require('fs'), path = require('path'), solc = require('solc')
for (const [name, to, constant, viaIR] of [['PassFinder', 'lab/chain/pass-finder.ts', 'PASS_FINDER', false], ['KinReader', 'kultura/kin-reader.ts', 'KIN_READER', true]]) {
  const file = name + '.sol', src = fs.readFileSync(path.join(__dirname, file), 'utf8')
  const out = JSON.parse(solc.compile(JSON.stringify({ language: 'Solidity', sources: { [file]: { content: src } }, settings: { viaIR, optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { appendCBOR: false, bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['evm.bytecode.object'] } } } })))
  const bad = (out.errors ?? []).filter(e => e.severity === 'error'); if (bad.length) throw new Error(bad.map(e => e.formattedMessage).join('\n'))
  const code = out.contracts[file][name].evm.bytecode.object
  fs.writeFileSync(path.join(__dirname, '../../src/lib', to), `// Made by contracts/lens/build.cjs from contracts/lens/${file}: do not edit.\nexport const ${constant} =\n  '0x${code}'\n`)
  console.log(name, code.length / 2, 'bytes')
}
