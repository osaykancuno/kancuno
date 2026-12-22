// A throwaway Chrome profile that never stays behind. A headless Chrome fills 100-170 MB of the temp
// folder each time; this one goes away however the script ends: done, an error, process.exit, Ctrl+C.
//   const prof = tempProfile('k1n0-pass-')
//   const chrome = closeWith(prof, spawn(CHROME, [`--user-data-dir=${prof}`, ...]))
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process')

const open = new Map() // profile folder → its Chrome
const pause = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) // an exit handler cannot await

// Windows keeps the files locked for a moment after Chrome is closed, and rmSync's own retries do not
// wait for that: try again for up to `ms`
function drop(dir, ms = 0) {
  for (const end = Date.now() + ms; ;) {
    try { return fs.rmSync(dir, { recursive: true, force: true }) } catch { if (Date.now() >= end) return }
    pause(200)
  }
}

function tempProfile(prefix) {
  if (!/^[a-z0-9-]{5,}-$/.test(prefix)) throw new Error('A profile needs a name of its own, such as "k1n0-pass-"')
  // a script killed outright cannot tidy up: its leftovers of more than a day ago go now
  for (const name of fs.readdirSync(os.tmpdir())) {
    if (!name.startsWith(prefix) || name.length !== prefix.length + 6) continue // mkdtemp adds six letters
    const dir = path.join(os.tmpdir(), name)
    try { const s = fs.lstatSync(dir); if (s.isDirectory() && Date.now() - s.mtimeMs > 864e5) drop(dir) } catch {}
  }
  if (!open.size) {
    process.once('exit', () => { for (const [dir, chrome] of open) { kill(chrome); drop(dir, 6000) } })
    for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.once(signal, () => process.exit(code))
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  open.set(dir, null)
  return dir
}

function closeWith(dir, chrome) { open.set(dir, chrome); return chrome }

// Chrome's own children hold files of the profile: on Windows they must be closed with it
function kill(chrome) {
  if (!chrome?.pid) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(chrome.pid), '/t', '/f'], { stdio: 'ignore' })
  else chrome.kill('SIGKILL')
}

module.exports = { tempProfile, closeWith }
