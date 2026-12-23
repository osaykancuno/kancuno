// The files K MASK needs to find a face, copied from the package into public/klab/mask/v/<version>/ before every build
// (npm run build, npm run dev). They are not in the repository: this script makes them.
//
// Google's library sends statistics about its use to Google and asks sites to get their visitors' consent for
// it. K MASK promises that nothing leaves the phone, so the copy served here has that part taken out. If a new
// version of the package writes it differently this script stops the build, and someone has to look.
// The files it writes are kept a year by browsers: a change to them needs a new folder name, not only new content.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), FROM = join(ROOT, 'node_modules/@mediapipe/tasks-vision'), PACK = JSON.parse(readFileSync(join(FROM, 'package.json'), 'utf8')).version, TO = join(ROOT, 'public/klab/mask/v', PACK)
const MODEL = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'
const die = why => { console.error('mask-files: ' + why); process.exit(1) }

if (!readFileSync(join(ROOT, 'src/lib/lab/mask/track.ts'), 'utf8').includes(`/klab/mask/v/${PACK}/`)) die(`src/lib/lab/mask/track.ts does not ask for version ${PACK}.`)
let code = readFileSync(join(FROM, 'vision_bundle.mjs'), 'utf8')
// what waits to be sent is dropped, where it would have been sent
const SEND = 'flush(t,e){if(this.error)'
if (code.split(SEND).length !== 2) die('the part that sends statistics is not where it was. Read vision_bundle.mjs before going on.')
code = code.replace(SEND, 'flush(t,e){this.i=[],t?.();return;if(this.error)').replace('https://odml.pa.googleapis.com/v1/log', 'about:blank').replace(/\n?\/\/# sourceMappingURL=.*$/m, '')
const left = [...code.matchAll(/https?:\/\/[^\s"'`]+/g)].map(m => m[0])
if (left.length) die('the library names addresses this script does not know: ' + left.join(' '))
if (createHash('sha256').update(readFileSync(join(ROOT, 'public/klab/mask/face_landmarker.task'))).digest('hex') !== MODEL) die('the face model is not the one that was checked.')

rmSync(join(ROOT, 'public/klab/mask/v'), { recursive: true, force: true })
mkdirSync(TO, { recursive: true })
writeFileSync(join(TO, 'vision.mjs'), '// MediaPipe Tasks Vision (Google, Apache-2.0), without the part that sends usage statistics: see scripts/mask-files.mjs\n' + code)
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(join(FROM, 'wasm', f), join(TO, f))
console.log('mask-files: ready')
