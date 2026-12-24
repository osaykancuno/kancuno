// The light of the NFT's 3D piece (viewer3.js) for KULTURA, which draws hundreds of K1N0 with one canvas
// (src/lib/kultura/pen.ts): the same two shaders, word for word. Run after any change to viewer3.js.
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.join(__dirname, 'viewer3.js'), 'utf8').replace(/\r\n/g, '\n')
const take = name => { const m = new RegExp('const ' + name + ' = `([^`$]+)`').exec(src); if (!m) throw new Error('no ' + name + ' in viewer3.js'); return m[1] }
const out = `// Made by contracts/viewer/build-pen.cjs from contracts/viewer/viewer3.js, the 3D piece of the NFT: do not edit.\nexport const PEN_VERT = /* glsl */ \`${take('vs')}\`\nexport const PEN_FRAG = /* glsl */ \`${take('fs')}\`\n`
const file = path.join(__dirname, '../../src/lib/kultura/pen-shaders.ts')
if (process.argv.includes('--check')) { if (fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== out) throw new Error('pen-shaders.ts is not the light of viewer3.js any more: run contracts/viewer/build-pen.cjs'); console.log('PEN OK') } else { fs.writeFileSync(file, out); console.log(out.length, 'characters') }
