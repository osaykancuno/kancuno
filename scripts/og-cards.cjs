// Makes public/klab/og/<page>.jpg, the picture a link shows when it is shared (1200x630), one for every page
// of THE K.LAB: K1N0 in the landing's own 3D world (src/lib/lab/stage.ts), doing what that page is for.
// The words of each card are in CARDS below; the titles and descriptions of the links are in the pages.
// Run: node scripts/og-cards.cjs [page ...]   (all of them without a name)
//      node scripts/og-cards.cjs --post <folder> [page ...]   the same pictures at twice the size, as PNG, for posts
// Needs Chrome, Chromium or Edge (CHROME_PATH to name one) and the network, for the site's two Google fonts.
const fs = require('fs'), path = require('path'), http = require('http')
const { spawn } = require('child_process')
const { tempProfile, closeWith } = require('./temp-profile.cjs')
const ts = require('typescript')
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), args = process.argv.slice(2)
const POST = args[0] === '--post' ? args.splice(0, 2)[1] : null, OUT = POST ? path.resolve(POST) : path.join(ROOT, 'public/klab/og')

// page → [small line, name (a line each, the last one yellow when there are two), what it is, address]
const CARDS = {
  lab: ['K1N0 · CC0', ['One symbol.', 'Infinite variations.'], 'An open character. Make it yours.', 'k1n0.art'],
  manifesto: ['Manifesto', ['The K1N0 manifesto'], 'A form waiting in the dark.', 'k1n0.art/manifesto'],
  editor: ['T.01', ['K Editor'], 'Any colour on any block, in 3D.', 'k1n0.art/editor'],
  pixel: ['T.02', ['Pixel Forge'], 'Draw K1N0 pixel by pixel.', 'k1n0.art/pixel'],
  animate: ['T.03', ['K Motion'], 'Make K1N0 move: by itself, under your finger, with your music.', 'k1n0.art/animate'],
  svg: ['T.04', ['SVG Suite'], 'K1N0 in clean lines, plus the base files.', 'k1n0.art/svg'],
  mask: ['T.05', ['K MASK'], 'Open your camera. Put on K1N0.', 'k1n0.art/mask'],
  wrap: ['T.06', ['Image Wrap'], 'Your photo, video or words: on K1N0, or whole behind it.', 'k1n0.art/wrap'],
  ekho: ['T.07', ['Ekho'], 'The collections you carry light its head.', 'k1n0.art/ekho'],
  aura: ['T.08', ['Aura'], 'Keep your PFP. K1N0 stands next to it.', 'k1n0.art/aura'],
  kanvas: ['T.09', ['Kanvas'], 'Paint right on K1N0, in 3D.', 'k1n0.art/kanvas'],
  fokus: ['T.10', ['Fokus'], 'A quiet, dark room to make things in.', 'k1n0.art/fokus'],
  kultura: ['Coming soon', ['KULTURA'], 'The art of the people who hold a K1N0.', 'k1n0.art/kultura'],
  soon: ['On-chain', ['Coming soon'], 'Every K1N0 sleeps until someone switches on a light.', 'k1n0.art'],
  reveal: ['Two steps', ['K1N0 Pass'], 'Get it, then reveal the K1N0 you design.', 'k1n0.art/reveal'],
  mine: ['Holders', ['My K1N0'], 'Find your pieces and change their look.', 'k1n0.art/mine'],
  token: ['On-chain', ['K1N0'], '#0 to #8,362. No two with the same colours.', 'k1n0.art/token'],
  artist: ['Artists', ['Skins for K1N0'], 'Painted by hand, worn in its own colours.', 'k1n0.art/artist'],
}

const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p))
if (!chrome) { console.error('No Chrome found: set CHROME_PATH'); process.exit(2) }
const names = args.length ? args : Object.keys(CARDS)
for (const n of names) if (!CARDS[n]) { console.error(`No card named ${n}`); process.exit(2) }

// runs in the page: draws the scene of one card and leaves it on the canvas
async function draw(name) {
  const T = await import('three')
  const { LabStage, STATIONS } = await import('/src/lib/lab/stage')
  const { presetGrid } = await import('/src/lib/lab/design')
  const { K1N0 } = await import('/src/lib/lab/onchain')
  const old = document.querySelector('canvas'), canvas = old.cloneNode(); old.replaceWith(canvas)
  window.S?.dispose()
  if (name === 'mask') { // the mask itself (lib/lab/mask), one in front and the others it can be behind it
    const { MaskStage } = await import('/src/lib/lab/mask/mask3d')
    canvas.width = 2400; canvas.height = 1260
    const g = canvas.getContext('2d'); g.fillStyle = '#0f0d0a'; g.fillRect(0, 0, 2400, 1260)
    const l = g.createRadialGradient(1780, 620, 0, 1780, 620, 900); l.addColorStop(0, '#4a3a16'); l.addColorStop(1, '#0f0d0a'); g.fillStyle = l; g.fillRect(0, 0, 2400, 1260)
    const c = document.createElement('canvas'), M = new MaskStage(c, true, document.createElement('canvas'))
    M.resize(1100, 1300); M.glow.visible = false; M.r.setClearColor(0xff00ff, 1) // no light of its own behind; a colour no mask has, to cut them out by
    for (const [v, x, y, k, turn, dim] of [[{ c: [6, 15, 0], fin: 1 }, 1023, 181, 0.474, 0.45, 0.6], [{ c: [0, 9, 9], fin: 13 }, 1972, 143, 0.436, -0.45, 0.6], [{ c: [10, 7, 7], fin: 3 }, 2001, 536, 0.398, -0.4, 0.55], [{ c: [2, 15, 15], fin: 0 }, 1296, -18, 0.947, -0.24, 1]]) {
      M.wear(v); M.spin = { x: 0.04, y: turn }; for (let i = 0; i < 60; i++) M.render(0.05); M.render(0)
      const t = document.createElement('canvas'); t.width = 1100; t.height = 1300; const q = t.getContext('2d'); q.drawImage(c, 0, 0)
      const d = q.getImageData(0, 0, 1100, 1300), a = d.data, out = new Uint8Array(1100 * 1300)
      for (let p = 0; p < out.length; p++) if (a[p * 4] - a[p * 4 + 1] > 60 && a[p * 4 + 2] - a[p * 4 + 1] > 60 && Math.abs(a[p * 4] - a[p * 4 + 2]) < 40) out[p] = 1
      for (let p = 0; p < out.length; p++) if (out[p] || out[p - 1] || out[p + 1] || out[p - 1100] || out[p + 1100]) a[p * 4 + 3] = 0
      q.putImageData(d, 0, 0); g.globalAlpha = 1; g.filter = dim < 1 ? `brightness(${dim + 0.25})` : 'none'; g.drawImage(t, x, y, 1100 * k, 1300 * k)
    }
    window.S = { dispose() { M.dispose() }, r: { render() {} } }
    return
  }
  const S = (window.S = new LabStage(canvas, { mobile: false, reduced: false }))
  cancelAnimationFrame(S.raf) // no clock: every card is the same at every run
  S.r.setPixelRatio(2); S.resize(1200, 630)
  const { scene, parts, mats, hero, cam } = S
  const clay = c => new T.MeshStandardMaterial({ color: c, roughness: 0.52 })
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }
  const settle = (station, trick = null) => { S.setScroll(STATIONS.indexOf(station), 0); S.setHover(trick); for (let i = 0; i < 70; i++) { S.t += 0.05; S.update(0.05, true) } S.pads.forEach(p => { p.visible = false }) }
  const shot = (pos, at, shift = 0.44, fov = 34) => {
    cam.fov = fov; cam.position.set(...pos); cam.up.set(0, 1, 0); cam.lookAt(...at)
    cam.setViewOffset(1200, 630, -shift * 600, 0, 1200, 630); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  }
  const turn = a => { hero.rotation.y = a; hero.updateMatrixWorld() }
  const glow = (colour, opacity) => new T.MeshBasicMaterial({ color: colour, transparent: true, opacity, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false, fog: false, toneMapped: false })
  const ring = (r, w, colour, opacity, x = 0, z = 0, y = 0.03) => { const m = add(new T.RingGeometry(r - w / 2, r + w / 2, 128), glow(colour, opacity), x, y, z); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m }
  const picture = (size, paint) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); paint(g, size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
  // one picture printed across the whole K1N0, seen from above
  const across = (tex, only = () => true) => {
    for (const { mesh, part } of parts) {
      if (!only(part)) continue
      const geo = mesh.geometry.clone(), p = geo.attributes.position, uv = geo.attributes.uv, v = new T.Vector3(), rot = new T.Euler(0, part.rotY, 0)
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyEuler(rot).add(part.pos); uv.setXY(i, (v.x + 2.9) / 5.8, 1 - (v.z + v.y * -0.25 + 2.9) / 5.8) }
      mesh.geometry = geo; mesh.material = clay('#ffffff'); mesh.material.map = tex
    }
  }
  const stroke = (g, colour, w, pts) => { g.strokeStyle = colour; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.lineTo(...pts[pts.length - 1]); g.stroke() }
  const base = p => p.kind === 'bar' || ![3, 5, 6].includes(p.i)
  const NEAR = [2.7, 9.6, 8.6], AT = [0, 0.35, 0.05]

  const scenes = {
    lab() { settle('hero'); turn(-0.05); shot([3.1, 9.0, 9.9], [0, 0.45, 0]) },
    manifesto() { settle('manifesto'); S.uniforms.uDim.value = 0.96; S.pool.material.opacity = 0.75; turn(0.12); shot([-2.4, 8.4, 9.4], [0, 0.4, 0]) },
    editor() {
      settle('tools', 'editor')
      ;[[mats.centre, 6], [mats.f1, 13], [mats.f2, 0]].forEach(([m, c]) => m.color.set(K1N0[c]))
      turn(0); shot(NEAR, AT)
    },
    pixel() {
      settle('tools'); hero.visible = false
      const n = 32, grid = presetGrid(n), cell = 10.6 / n, geo = new T.BoxGeometry(cell * 0.88, 0.42, cell * 0.88)
      const cells = grid.map((c, i) => [c, i % n, Math.floor(i / n)]).filter(([c, , y]) => c && c !== 'transparent' && y >= 0)
      const mesh = new T.InstancedMesh(geo, clay('#ffffff'), cells.length); mesh.castShadow = mesh.receiveShadow = true
      const o = new T.Object3D(), col = new T.Color()
      cells.forEach(([c, x, y], k) => {
        const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 // the last pixels are still landing
        const late = x > 17 && y > 17 && h > 0.6 ? 0.5 + (h - 0.6) * 4.5 : 0
        o.position.set((x - n / 2 + 0.5) * cell, 0.22 + late, (y - n / 2 + 0.5) * cell); o.rotation.set(0, 0, 0); o.updateMatrix()
        mesh.setMatrixAt(k, o.matrix); mesh.setColorAt(k, col.set(c))
      })
      scene.add(mesh); shot([1.9, 10.2, 7.2], [0, 0.2, 0.35])
    },
    animate() {
      settle('tools', 'editor'); mats.centre.color.set(K1N0[2]); mats.f1.color.set(K1N0[15]); mats.f2.color.set(K1N0[15])
      const lift = i => [1.5, 0.35, 2.1, 1.15, 0.2, 1.75, 0.55][i]
      for (const { mesh, part } of parts) {
        if (part.kind !== 'cube') continue
        const h = lift(part.i)
        for (let k = 0; k < 3; k++) { // where the block was a moment ago
          const m = add(mesh.geometry, new T.MeshStandardMaterial({ color: mesh.material.color.getHex() === mats.ink.color.getHex() ? '#6a5a38' : mesh.material.color, transparent: true, opacity: 0.1 + k * 0.09, depthWrite: false }), part.pos.x, part.pos.y + h * (k / 3.4), part.pos.z, hero)
          m.castShadow = false
        }
        mesh.position.y = part.pos.y + h
      }
      turn(-0.18); shot([3.2, 7.4, 10.2], [0, 1.0, 0])
    },
    svg() {
      settle('framework'); S.r.setPixelRatio(1); S.resize(1200, 630) // WebGL lines are one pixel wide: bigger pixels
      for (const { mesh, part, edge } of parts) { mesh.position.copy(part.pos); edge.visible = true; mesh.castShadow = false }
      for (const m of [mats.ink, mats.centre, mats.f1, mats.f2]) { m.transparent = true; m.depthWrite = false; m.opacity = 0.16; m.needsUpdate = true }
      S.edgeMat.opacity = 1; S.uniforms.uDim.value = 1; S.pool.material.opacity = 0.35; S.grid.material.opacity = 0.3
      S.edgeMat.color.set('#ffd84a')
      const dot = new T.PlaneGeometry(0.15, 0.15), cream = new T.MeshBasicMaterial({ color: '#fff6dc', transparent: true, depthTest: false, toneMapped: false })
      for (const { part } of parts) if (part.kind === 'cube') for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const d = add(dot, cream, part.pos.x + sx * 0.46, part.pos.y + 0.37, part.pos.z + sz * 0.46); d.rotation.x = -Math.PI / 2; d.castShadow = false; d.renderOrder = 9 } // the anchor points of a vector
      S.body.scale.y = 1; turn(0); shot(NEAR, AT)
    },
    wrap() {
      settle('tools', 'editor'); turn(0)
      across(picture(1024, (g, n) => { // a picture of anything: a sun going down on the sea
        const sky = g.createLinearGradient(0, 0, 0, n * 0.62); sky.addColorStop(0, '#2f1d7a'); sky.addColorStop(0.45, '#ff4fd8'); sky.addColorStop(0.8, '#ff7a1a'); sky.addColorStop(1, '#fbc500')
        g.fillStyle = sky; g.fillRect(0, 0, n, n)
        g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(n * 0.5, n * 0.47, n * 0.17, 0, 7); g.fill()
        g.fillStyle = '#1d2a6b'; g.fillRect(0, n * 0.62, n, n)
        for (let i = 0; i < 11; i++) { g.fillStyle = i % 2 ? '#3ff2ff' : '#ff7a1a'; const w = n * (0.62 - i * 0.03); g.fillRect(n * 0.5 - w / 2 + (i % 3 - 1) * 30, n * (0.65 + i * 0.032), w, 12) }
      }), part => part.kind !== 'cube' || [0, 1, 2, 4].includes(part.i)) // its three colours stay
      mats.centre.color.set('#fc98ca'); mats.f1.color.set('#c8f04a'); mats.f2.color.set('#c8f04a') // the ones it is known by
      shot(NEAR, AT)
    },
    ekho() {
      settle('tools', 'editor'); turn(0)
      S.uniforms.uDim.value = 0.92; S.pool.material.opacity = 0.3
      const at = i => parts.find(q => q.part.kind === 'cube' && q.part.i === i).part.pos
      ;[[mats.centre, 2, 3], [mats.f1, 6, 5], [mats.f2, 15, 6]].forEach(([m, c, i]) => {
        m.color.set(K1N0[c]); m.emissive.set(K1N0[c]).multiplyScalar(0.8)
        const p = at(i)
        for (let k = 0; k < 4; k++) ring(1.5 + k * 1.05, 0.07, K1N0[c], 0.75 - k * 0.17, p.x * 2.2, p.z + 0.4)
      })
      shot(NEAR, AT)
    },
    aura() {
      settle('tools', 'editor'); mats.centre.color.set(K1N0[2]); mats.f1.color.set(K1N0[15]); mats.f2.color.set(K1N0[15])
      S.uniforms.uDim.value = 0.8
      // a PFP, nobody's: a face of flat shapes
      const pfp = picture(1024, (g, n) => {
        g.fillStyle = '#9559bb'; g.fillRect(0, 0, n, n)
        g.fillStyle = '#1d2a6b'; g.beginPath(); g.ellipse(n * 0.5, n * 1.06, n * 0.4, n * 0.32, 0, 0, 7); g.fill()
        g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(n * 0.5, n * 0.45, n * 0.25, 0, 7); g.fill()
        g.fillStyle = '#0f0d0a'; g.beginPath(); g.arc(n * 0.41, n * 0.43, n * 0.033, 0, 7); g.arc(n * 0.59, n * 0.43, n * 0.033, 0, 7); g.fill()
        stroke(g, '#0f0d0a', n * 0.022, [[n * 0.42, n * 0.55], [n * 0.5, n * 0.61], [n * 0.58, n * 0.55]])
      })
      const top = clay('#ffffff'); top.map = pfp
      const side = clay('#3a2a4a'), tile = add(new T.BoxGeometry(5.7, 0.3, 5.7), [side, side, top, side, side, side], -0.35, 0.15, -0.35)
      tile.rotation.y = 0
      hero.scale.setScalar(0.5); hero.position.set(2.15, 0.32, 1.75); turn(0)
      ;[[1.5, 0.15, '#fbc500'], [1.74, 0.07, '#fc98ca']].forEach(([a, w, c]) => { ring(a, w, c, 1, 2.15, 1.75, 0.34).material.blending = T.NormalBlending })
      shot([1.6, 12.6, 8.2], [0.35, 0, 0.62])
    },
    kanvas() {
      settle('tools', 'canvas'); turn(0); mats.centre.color.set(K1N0[2]); mats.f1.color.set(K1N0[15]); mats.f2.color.set(K1N0[15])
      across(picture(1024, (g, n) => {
        g.fillStyle = '#f6efe0'; g.fillRect(0, 0, n, n)
        const wave = (y, a, k) => Array.from({ length: 14 }, (_, i) => [i / 13 * n, y + Math.sin(i * k) * a])
        stroke(g, '#2f6bff', 46, wave(n * 0.36, 46, 1.1)); stroke(g, '#ff3b30', 34, wave(n * 0.56, 40, 0.9)); stroke(g, '#fbc500', 52, wave(n * 0.7, 34, 1.3))
        stroke(g, '#27e07a', 30, wave(n * 0.82, 26, 1)); stroke(g, '#0f0d0a', 14, wave(n * 0.63, 58, 1.7)); stroke(g, '#ff4fd8', 30, wave(n * 0.22, 30, 1.2))
        for (let i = 0; i < 60; i++) { g.fillStyle = ['#2f6bff', '#ff3b30', '#0f0d0a', '#ff4fd8'][i % 4]; g.beginPath(); g.arc((i * 397) % n, (i * 211) % n, 3 + (i * 7) % 9, 0, 7); g.fill() }
      }), base)
      shot(NEAR, AT)
    },
    fokus() {
      settle('tools', 'editor'); turn(0)
      S.uniforms.uDim.value = 0.985; S.pool.material.opacity = 0.34; S.key.intensity = 0.8; scene.environmentIntensity = 0.24
      ;[[mats.centre, 2], [mats.f1, 15], [mats.f2, 15]].forEach(([m, c]) => { m.color.set(K1N0[c]); m.emissive.set(K1N0[c]).multiplyScalar(0.55) })
      shot([1.3, 7.2, 7.4], [0, 0.5, 0.1], 0.46)
    },
    reveal() {
      settle('mint'); S.uniforms.uDrain.value = 1; S.uniforms.uDim.value = 0.4; turn(-0.1)
      S.key.intensity = 0.7; scene.environmentIntensity = 0.2; S.pool.material.opacity = 0.35
      ;[[mats.centre, 2], [mats.f1, 15], [mats.f2, 15]].forEach(([m, c]) => { m.color.set(K1N0[c]); m.emissive.set(K1N0[c]).multiplyScalar(0.18) })
      const spot = new T.SpotLight('#ffe9b0', 620, 30, 0.3, 0.55, 1.8); spot.position.set(-1.4, 11, -1); spot.target.position.set(0, 0, 0); spot.castShadow = true; scene.add(spot, spot.target)
      const beam = picture(256, (g, n) => { const l = g.createLinearGradient(0, 0, 0, n); l.addColorStop(0, '#fff'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(0, 0, n, n) })
      const cone = add(new T.CylinderGeometry(0.25, 3.1, 11, 96, 1, true), glow('#fbc500', 0.3), -0.7, 5.5, -0.5); cone.material.map = beam; cone.rotation.z = -0.125; cone.castShadow = cone.receiveShadow = false
      ring(3.1, 0.05, '#fbc500', 0.55)
      shot([3.2, 5.4, 11.4], [0, 1.25, 0])
    },
    kultura() { // K1N0 in the dark, and pictures of every kind that light its black blocks
      settle('tools', 'editor'); turn(0); S.uniforms.uDim.value = 0.9; S.pool.material.opacity = 0.45
      ;[[mats.centre, 2], [mats.f1, 15], [mats.f2, 15]].forEach(([m, c]) => m.color.set(K1N0[c]))
      const kinds = [
        (g, n) => { g.fillStyle = '#ff7a1a'; g.fillRect(0, 0, n, n); g.fillStyle = '#1d2a6b'; g.beginPath(); g.arc(n * 0.5, n * 0.56, n * 0.3, 0, 7); g.fill() },
        (g, n) => { for (let i = 0; i < 36; i++) { g.fillStyle = ['#2f6bff', '#3ff2ff', '#fff6dc', '#9559bb', '#0f0d0a'][(i * 7 + (i / 6 | 0)) % 5]; g.fillRect(i % 6 * n / 6, (i / 6 | 0) * n / 6, n / 6 + 1, n / 6 + 1) } },
        (g, n) => { g.fillStyle = '#fff6dc'; g.fillRect(0, 0, n, n); for (let i = 0; i < 6; i++) stroke(g, ['#ff3b30', '#0f0d0a', '#fbc500'][i % 3], n * 0.07, [[0, n * (0.1 + i * 0.16)], [n * 0.4, n * (0.3 + i * 0.12)], [n * 0.7, n * (i * 0.17)], [n, n * (0.15 + i * 0.15)]]) },
        (g, n) => { const l = g.createLinearGradient(0, 0, n, n); l.addColorStop(0, '#27e07a'); l.addColorStop(0.5, '#fbc500'); l.addColorStop(1, '#ff4fd8'); g.fillStyle = l; g.fillRect(0, 0, n, n); g.fillStyle = '#0f0d0a'; for (let i = 0; i < 3; i++) g.fillRect(n * (0.18 + i * 0.25), n * 0.2, n * 0.12, n * 0.6) },
      ]
      parts.filter(({ part }) => part.kind === 'cube' && ![3, 5, 6].includes(part.i)).forEach(({ mesh }, k) => {
        const geo = mesh.geometry.clone(), p = geo.attributes.position, uv = geo.attributes.uv
        for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, 0.5 - p.getZ(i))
        mesh.geometry = geo; mesh.material = clay('#ffffff'); mesh.material.map = picture(512, kinds[k])
      })
      shot(NEAR, AT)
    },
    soon() {
      settle('mint'); S.uniforms.uDrain.value = 1; S.uniforms.uDim.value = 0.94; turn(-0.1)
      S.key.intensity = 0.32; scene.environmentIntensity = 0.13; S.pool.material.opacity = 0.12
      ;[[mats.centre, 2], [mats.f1, 15], [mats.f2, 15]].forEach(([m, c]) => { m.color.set(K1N0[c]); m.emissive.set(K1N0[c]).multiplyScalar(0.14) })
      shot([3.2, 5.4, 11.4], [0, 1.25, 0])
    },
    mine() {
      settle('tools', 'editor'); S.uniforms.uDim.value = 0.75
      const sets = [[6, 0, 13, 13], [4, 2, 15, 15], [3, 10, 0, 8], [9, 4, 6, 0]]
      sets.forEach((c, k) => {
        const g = new T.Group(), m = { ink: mats.ink, 3: clay(K1N0[c[1]]), 5: clay(K1N0[c[2]]), 6: clay(K1N0[c[3]]) }
        add(new T.BoxGeometry(4.5, 0.2, 5), clay(K1N0[c[0]]), 0, 0.1, 0.1, g)
        for (const { mesh, part } of parts) { const q = add(mesh.geometry, part.kind === 'cube' && m[part.i] ? m[part.i] : m.ink, part.pos.x, part.pos.y + 0.2, part.pos.z, g); q.rotation.y = part.rotY }
        g.scale.setScalar(0.56); g.position.set((k % 2 - 0.5) * 2.75, 0, (k < 2 ? -0.5 : 0.5) * 3.05); scene.add(g)
      })
      hero.visible = false; S.pool.scale.setScalar(1.15); shot([1.9, 11.4, 7.2], [0, 0.1, 0.55], 0.46)
    },
    token() { settle('gallery'); turn(0); S.uniforms.uDim.value = 0; shot([0, 23, 7], [0, 0, 0.3], 0.44) },
    artist() {
      settle('tools', 'editor'); turn(0); mats.centre.color.set(K1N0[2]); mats.f1.color.set(K1N0[15]); mats.f2.color.set(K1N0[15])
      across(picture(1024, (g, n) => { // K PAINT: a black base, ink and the three colours of its own blocks
        g.fillStyle = K1N0[1]; g.fillRect(0, 0, n, n)
        for (let i = -2; i < 12; i++) stroke(g, i % 3 ? K1N0[15] : K1N0[2], i % 3 ? 16 : 34, Array.from({ length: 12 }, (_, k) => [k / 11 * n, i * 96 + Math.sin(k * 1.2 + i) * 34]))
      }), base)
      shot(NEAR, AT)
    },
  }
  scenes[name]()
  scene.updateMatrixWorld(true)
  S.r.render(scene, cam)
  S.r.getContext().finish()
}

const zero = s => s.replace(/(K1N|K4NCUN)0/g, '$1<b class="z">0</b>')
const words = n => {
  const [small, name, what, url] = CARDS[n], long = Math.max(...name.map(l => l.length))
  const size = name.length > 1 ? 66 : long <= 8 ? 104 : long <= 11 ? 86 : 74
  return `<p class="top"><img src="/public/klab/logo.svg" alt="">THE K.LAB <i>${zero(small)}</i></p>
<div class="mid"><h1 style="font-size:${size}px">${name.map((l, i) => `<span${i ? ' class="y"' : ''}>${zero(l)}</span>`).join('')}</h1><p class="what">${zero(what)}</p>
${n === 'editor' ? '<p class="sw">' + ['#fbc500', '#0f0d0a', '#fc98ca', '#9559bb', '#fff6dc', '#7a7468', '#3ff2ff', '#2f6bff', '#27e07a', '#ff3b30', '#ff7a1a', '#6b3e26', '#d9b38c', '#ff4fd8', '#1d2a6b', '#c8f04a'].map(c => `<b style="background:${c}"></b>`).join('') + '</p>' : ''}</div>
<p class="url">${zero(url)}</p>`
}
// X writes the title of the link over the bottom left of the picture: nothing stands there
const page = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=JetBrains+Mono:wght@400..800&display=block">
<style>*{margin:0;box-sizing:border-box}html,body{width:1200px;height:630px;overflow:hidden;background:#0f0d0a;color:#fff6dc}canvas{position:absolute;inset:0;width:1200px;height:630px}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(15,13,10,.95) 0,rgba(15,13,10,.86) 34%,rgba(15,13,10,0) 60%)}
#t{position:absolute;inset:0;font-family:Archivo}
.top{position:absolute;left:60px;top:48px;display:flex;align-items:center;gap:16px;font:700 25px 'JetBrains Mono';letter-spacing:.06em}.top img{width:41px;height:56px;object-view-box:inset(13% 23.2%)}
.top i{font-style:normal;color:#0f0d0a;background:#fbc500;padding:5px 12px 6px;border-radius:7px;font-size:21px;letter-spacing:.02em;margin-left:4px}
.mid{position:absolute;left:60px;top:128px;height:374px;width:600px;display:flex;flex-direction:column;justify-content:center}
h1{font-weight:880;font-stretch:118%;letter-spacing:-.025em;line-height:.98;text-wrap:balance}h1 span{display:block}.y{color:#fbc500}
.z{font-family:'JetBrains Mono';font-weight:800;letter-spacing:-.02em}
.what{margin-top:24px;font-size:33px;line-height:1.25;font-weight:560;color:#e4dac0;max-width:500px;text-wrap:balance}
.sw{display:grid;grid-template-columns:repeat(8,40px);gap:9px;margin-top:28px}.sw b{height:40px;border-radius:8px;box-shadow:0 0 0 1.5px rgba(255,246,220,.28)}
.url{position:absolute;right:44px;bottom:34px;font:700 24px 'JetBrains Mono';color:#fff6dc;background:rgba(15,13,10,.82);padding:8px 16px;border-radius:9px}</style>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/":"/node_modules/three/","@/":"/src/"}}</script>
<canvas></canvas><div class="shade"></div><div id="t"></div><script>window.draw=${String(draw)}</script>`

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0])
  if (url === '/') { res.setHeader('content-type', 'text/html'); res.end(page); return }
  const file = path.join(ROOT, url), tsf = file + '.ts'
  if (file.startsWith(SRC) && fs.existsSync(tsf)) { // the site's TypeScript, stripped of its types
    res.setHeader('content-type', 'text/javascript')
    res.end(ts.transpileModule(fs.readFileSync(tsf, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText)
  } else if ([path.join(ROOT, 'node_modules', 'three'), path.join(ROOT, 'public')].some(d => file.startsWith(d)) && fs.existsSync(file)) {
    res.setHeader('content-type', file.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript'); res.end(fs.readFileSync(file))
  } else { res.statusCode = 404; res.end() }
})

server.listen(0, '127.0.0.1', async () => {
  const profile = tempProfile('og-cards-')
  const browser = closeWith(profile, spawn(chrome, ['--headless=new', '--no-first-run', '--disable-extensions', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--window-size=1200,630', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' }))
  let code = 0
  try {
    const wait = ms => new Promise(r => setTimeout(r, ms)), portFile = path.join(profile, 'DevToolsActivePort')
    for (let i = 0; i < 80 && !fs.existsSync(portFile); i++) await wait(250)
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0]
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r))
    let id = 0; const calls = new Map()
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { calls.get(d.id)(d.result ?? d); calls.delete(d.id) } }
    const send = (method, params = {}) => new Promise(r => { calls.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
    const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result?.value }
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: POST ? 2 : 1, mobile: false })
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` })
    for (let i = 0; i < 80 && !(await run('!!window.draw && document.readyState === "complete"').catch(() => false)); i++) await wait(250)
    fs.mkdirSync(OUT, { recursive: true })
    for (const n of names) {
      await run(`document.querySelector('#t').innerHTML = ${JSON.stringify(words(n))}; Promise.all([document.fonts.load('880 80px Archivo'), document.fonts.load('700 24px "JetBrains Mono"'), ...[...document.images].map(i => i.decode())]).then(f => { if (!f[0].length || !f[1].length) throw new Error('the fonts did not load') })`)
      // the screenshot is taken in the same frame the canvas was drawn in
      await run(`draw(${JSON.stringify(n)}).then(() => new Promise(r => requestAnimationFrame(() => { S.r.render(S.scene, S.cam); requestAnimationFrame(r) })))`)
      const { data } = await send('Page.captureScreenshot', POST ? { format: 'png' } : { format: 'jpeg', quality: 88 })
      const file = path.join(OUT, POST ? `k1n0-${n}.png` : n + '.jpg'); fs.writeFileSync(file, Buffer.from(data, 'base64'))
      console.log(n.padEnd(10), Math.round(fs.statSync(file).size / 1024) + ' KB')
    }
  } catch (e) { console.error(e); code = 1 }
  process.exit(code) // Chrome and its profile go with it
})
