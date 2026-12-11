// THE K.LAB · K1N0 on-chain 3D piece, second edition. Embedded by KLabViewer2 in every token's
// animation_url, after `const D = "<data, hex>"`: colours (4: background, centre, front left,
// front right) · look (8) · looks (2) · title length (1) · title · token id (2, only in the NFT).
// Same clay K1N0 as viewer.js (src/lib/world/figure.ts geometry, the X and four head blocks black).
// New: in the NFT, a tap on a coloured block (or the MENU button) opens a small menu to try other
// effects, background, speed and view right there. It is a preview: nothing is saved; "Save this
// look" opens the token's page on kancuno.com, where only the holder can keep it (gas only).
// Without a token id (the site's own previews) there is no menu: the piece is as before.
(() => {
  const b = new Uint8Array(D.length / 2)
  for (let i = 0; i < b.length; i++) b[i] = parseInt(D.substr(i * 2, 2), 16)
  const PAL = 'fbc5000f0d0afc98ca9559bbfff6dc7a74683ff2ff2f6bff27e07aff3b30ff7a1a6b3e26d9b38cff4fd81d2a6bc8f04a'
  const NAME = 'Yellow,Ink,Pink,Purple,Cream,Grey,Cyan,Blue,Green,Red,Orange,Brown,Tan,Magenta,Navy,Lime'.split(',')
  const col = i => [0, 1, 2].map(k => parseInt(PAL.substr(i * 6 + k * 2, 2), 16) / 255)
  const BG = col(b[0]), INK = col(1), SLOT = [null, col(b[1]), col(b[2]), col(b[3])]
  const tl = b[14] || 0, ID = b.length >= 17 + tl ? b[15 + tl] << 8 | b[16 + tl] : -1
  const L0 = Array.from(b.slice(4, 12)) // the look on-chain
  let FX = L0.slice(0, 4), SPD = L0[4] & 3
  const yaw0 = ((L0[5] << 24) >> 24) * 2, pitch0 = L0[6] || 74, zoom0 = L0[7] / 100 || 1
  let yaw = yaw0, pitch = pitch0, zoom = zoom0
  const C = document.getElementById('c')
  document.body.style.background = `rgb(${BG.map(v => v * 255 | 0)})`
  const gl = C.getContext('webgl', { antialias: true, stencil: true, premultipliedAlpha: false })
  if (!gl) { document.body.innerHTML = '<p style="font:14px sans-serif;padding:16px">WebGL is off in this browser.</p>'; return }

  // ── geometry: position, normal, local (-1..1), colour, slot (-1 black, 1 centre, 2/3 front, -2 floor, -3 rain), rain phase
  const V = [], L = 14, HIT = []
  const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  // a clay block: rounded edges of radius rd, as the site's tools (K Canvas: 0.1 the X, 0.085 the head);
  // every face is a grid, each point pulled onto the rounded box, with a smooth normal
  function box(cx, cy, cz, sx, sy, sz, ry, c, slot, rain, rd) {
    const cs = Math.cos(ry), sn = Math.sin(ry), rot = (x, z) => [x * cs + z * sn, -x * sn + z * cs]
    const H = [sx / 2, sy / 2, sz / 2], S = rd ? 9 : 1
    if (!rain) HIT.push([cx, cy, cz, ...H, cs, sn, slot])
    for (const n of F) {
      const u = n[0] ? [0, 1, 0] : [1, 0, 0], v = n[1] ? [0, 0, 1] : n[2] ? [0, 1, 0] : [0, 0, 1]
      // grid step g → coordinate on axis a: 0-4 the near edge band (width rd), 5-9 the far one, flat between
      const at = (a, g) => !rd ? (g * 2 - 1) * H[a] : g < 5 ? -H[a] + rd * g / 4 : H[a] - rd * (9 - g) / 4
      const k = (gi, gj) => {
        const p = [0, 1, 2].map(a => n[a] ? n[a] * H[a] : u[a] ? at(a, gi) : at(a, gj))
        const w = p.map((x, a) => Math.max(-H[a] + rd, Math.min(H[a] - rd, x))), d = p.map((x, a) => x - w[a])
        const dl = Math.hypot(...d) || 1, m = rd ? d.map(x => x / dl) : n, q = rd ? w.map((x, a) => x + m[a] * rd) : p
        const [x, z] = rot(q[0], q[2]), [nx, nz] = rot(m[0], m[2])
        return [cx + x, cy + q[1], cz + z, nx, m[1], nz, q[0] / H[0], q[1] / H[1], q[2] / H[2], ...c, slot, rain]
      }
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        const q = [k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)]
        for (const e of [0, 1, 2, 0, 2, 3]) V.push(...q[e])
      }
    }
  }
  const FC = 0.56, A = 47.5 * Math.PI / 180, P = 1.24, R = 0.82, Fr = 1.22, LV = [0.4, 0.5, 0.62]
  for (const a of [A, -A]) box(0, 0.35, FC, 3.62, 0.62, 1, a, INK, -1, 0, .1)
  ;[[-P / 2, Fr + R * 2, 0, -1], [P / 2, Fr + R * 2, 0, -1], [-P, Fr + R, 1, -1], [0, Fr + R, 1, 1], [P, Fr + R, 1, -1], [-P / 2, Fr, 2, 2], [P / 2, Fr, 2, 3]]
    .forEach(([x, y, lv, s]) => box(x, LV[lv], -(y - FC), 1, 0.8, 1, 0, s > 0 ? SLOT[s] : INK, s, 0, .085))
  const figN = V.length / L
  // pixel rain: always built, drawn only while the background effect is Pixel rain (5)
  for (let i = 0; i < 18; i++) {
    const h = Math.sin(i * 91.7 + b[0] * 7.3) * 43758.5, f = h - Math.floor(h)
    box((f - 0.5) * 9, 0, (((f * 7.13) % 1) - 0.5) * 7, 0.26, 0.26, 0.26, f * 3, SLOT[1 + (i % 3)], -3, 0.05 + ((f * 13.7) % 1))
  }
  const allN = V.length / L
  const e = 120 / 11.5
  for (const [x, z] of [[-e, -e], [e, -e], [e, e], [-e, -e], [e, e], [-e, e]]) V.push(x, 0, z, 0, 1, 0, 0, 1, 0, ...BG, -2, 0)

  // ── shaders (as viewer.js, plus: rain hidden unless fx.x is 5) ──
  const vs = `attribute vec3 p,n,l,c;attribute float s,r;uniform mat4 vp;uniform vec4 fx;uniform float t,sh;uniform vec3 ld;
varying vec3 vn,vl,vc,vw;varying float vs;
float ef(float s){return s<0.?0.:s<1.5?fx.y:s<2.5?fx.z:fx.w;}
void main(){if(r>0.&&fx.x!=5.){gl_Position=vec4(0.,0.,2.,1.);return;}vec3 q=p;float e=ef(s);
if(e==4.)q.y+=(.5-.5*cos(6.2832*(t-s*.12)))*.4;
if(e==8.)q.x+=step(.86,fract(sin(floor(t*14.+s)*43.1)*91.3))*.12;
if(r>0.)q.y+=6.5-fract(t+r)*7.;
vec4 w=vec4(q,1.);if(sh>.5){w.xyz-=ld*(w.y/ld.y);w.y=.003;}
vw=w.xyz;vn=n;vl=l;vc=c;vs=s;gl_Position=vp*w;}`
  const fs = `precision highp float;varying vec3 vn,vl,vc,vw;varying float vs;
uniform vec4 fx;uniform float t,sh;uniform vec3 ld,bg,eye,pat;uniform vec2 fog;
float ef(float s){return s<0.?0.:s<1.5?fx.y:s<2.5?fx.z:fx.w;}
float h2(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
void main(){if(sh>.5){gl_FragColor=vec4(bg*.3,.45);return;}
vec3 k=vc;float pu=.5-.5*cos(6.2832*t);
if(abs(vs+2.)<.5){vec2 c=vw.xz*11.5;float B=fx.x;
 if(B==1.)k=mix(k,vec3(1.),.42*(1.-smoothstep(0.,60.,length(c))));
 if(B==2.)k=mix(k,vec3(1.),.2*pu);
 if(B==3.)k=mix(k,pat,.2*step(.5,fract(gl_FragCoord.y/3.)));
 if(B==4.)k+=(h2(floor(gl_FragCoord.xy))-.5)*.16;
 if(B==6.)k=mix(k,pat,.22*float(fract(c.x/6.)<.06||fract(c.y/6.)<.06));
 if(B==7.)k=mix(k,pat,.14*step(.5,fract((c.x+c.y)*.7071/6.)));
 if(B==8.)k=mix(k,pat,.16*step(length(fract(c/6.)-.5),.15));
}else{vec3 nn=normalize(vn);float d=max(dot(nn,ld),0.);float e=ef(vs);
 vec3 lit=k*(.5+.52*d)+(1.-k)*.1*(.5+.52*d);
 if(e==6.){vec3 m=step(vec3(.9),abs(vl));if(m.x+m.y+m.z>1.5)lit+=k*.6+.3;}
 if(e==7.){vec3 vdir=normalize(eye-vw);lit+=pow(max(dot(reflect(-ld,nn),vdir),0.),18.)*.7+vec3(.4)*smoothstep(.08,0.,abs(fract(t)*6.-3.-(vw.x-vw.z)));}
 if(e==1.)lit+=k*.45;
 if(e==2.)lit+=k*.7*pu;
 if(e==3.)lit*=1.-.85*(1.-smoothstep(0.,.06,abs(t-.5)));
 if(e==5.)lit+=vec3(.55)*smoothstep(.12,0.,abs(fract(t)*6.-3.-(vw.x+vw.z)));
 if(e==8.)lit.r+=.25*step(.8,fract(sin(floor(t*14.)*12.9)*437.5));
 k=lit;}
float f=smoothstep(fog.x,fog.y,distance(vw,eye));gl_FragColor=vec4(mix(k,bg,f),1.);}`
  const sp = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return o }
  const pr = gl.createProgram()
  gl.attachShader(pr, sp(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sp(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr)
  const U = nm => gl.getUniformLocation(pr, nm)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW)
  let o = 0
  for (const [nm, k] of [['p', 3], ['n', 3], ['l', 3], ['c', 3], ['s', 1], ['r', 1]]) {
    const at = gl.getAttribLocation(pr, nm); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, k, gl.FLOAT, false, L * 4, o * 4); o += k
  }

  // ── camera ──
  const mul = (A, B) => { const r = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; r[i * 4 + j] = s } return r }
  const TG = [0, 0, .1], FOV = 34 * Math.PI / 180
  const basis = e => {
    const z0 = e.map((v, i) => v - TG[i]), lz = Math.hypot(...z0), z = z0.map(v => v / lz)
    let x = [z[2], 0, -z[0]]; const lx = Math.hypot(...x) || 1; x = x.map(v => v / lx)
    return [x, [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], z]
  }
  const look = e => {
    const [x, y, z] = basis(e), d = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2])
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]
  }
  const per4 = (fv, a, n, f) => { const t = 1 / Math.tan(fv / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0] }
  const ldv = [-7, 18, -4.9], ll = Math.hypot(...ldv), LD = ldv.map(v => v / ll)
  const dark = BG[0] * .2126 + BG[1] * .7152 + BG[2] * .0722 < .43
  let eye = [0, 0, 0], t = 0

  // the block under a point of the canvas (nearest hit of the K's boxes), 0 if none
  function pick(px, py) {
    const [x, y, z] = basis(eye), th = Math.tan(FOV / 2), a = C.clientWidth / C.clientHeight
    const nx = (px / C.clientWidth * 2 - 1 + sx) / sk * th * a, ny = (1 - py / C.clientHeight * 2 - sy) / sk * th
    const d = [0, 1, 2].map(i => x[i] * nx + y[i] * ny - z[i])
    let best = 1e9, hit = 0
    for (const [cx, cy0, cz, hx, hy, hz, cs, sn, s] of HIT) {
      const ef = s < 0 ? 0 : FX[s], cy = cy0 + (ef === 4 ? (.5 - .5 * Math.cos(6.2832 * (t - s * .12))) * .4 : 0)
      const ox = eye[0] - cx, oy = eye[1] - cy, oz = eye[2] - cz
      const o2 = [ox * cs - oz * sn, oy, ox * sn + oz * cs], d2 = [d[0] * cs - d[2] * sn, d[1], d[0] * sn + d[2] * cs], h = [hx, hy, hz]
      let t0 = -1e9, t1 = 1e9
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d2[i]) < 1e-9) { if (Math.abs(o2[i]) > h[i]) { t0 = 1e9; break } continue }
        let u = (-h[i] - o2[i]) / d2[i], v = (h[i] - o2[i]) / d2[i]
        if (u > v) [u, v] = [v, u]
        t0 = Math.max(t0, u); t1 = Math.min(t1, v)
      }
      if (t0 <= t1 && t0 > 0 && t0 < best) { best = t0; hit = s }
    }
    return hit > 0 ? hit : 0
  }

  // ── try a look (NFT only): a mini K1N0 as the remote, a specimen tag tied to the chosen block ──
  const PART = ['Scene', 'Centre', 'Front left', 'Front right']
  const HEADFX = [[0, 'None'], [1, 'Glow'], [2, 'Pulse'], [4, 'Float'], [5, 'Shimmer'], [6, 'Neon'], [7, 'Metal']]
  const BGFX = 'Plain,Glow,Pulse,Scanlines,Grain,Pixel rain,Grid,Stripes,Dots'.split(',')
  const SPEED = ['Slow', 'Calm', 'Lively', 'Fast']
  const rgb = c => `rgb(${c.map(v => v * 255 | 0)})`
  const INKC = dark ? '#fff6dc' : '#0f0d0a'
  let sel = -1, G, K, Ln, Hn, tw = 0, th = 0, dock = 0, open = false
  const hex = v => (v & 255).toString(16).padStart(2, '0')
  const lookNow = () => {
    const y = ((Math.round((((yaw % 360) + 540) % 360 - 180) / 2) + 90) % 180 + 180) % 180 - 90
    return [...FX, SPD, y & 255, Math.round(Math.max(20, Math.min(89, pitch))), Math.round(Math.max(60, Math.min(190, zoom * 100)))]
  }
  const chip = (a, v, label, on, cls, c) => `<button type="button" class="c" data-a="${a}" data-v="${v}" aria-pressed="${on}"><b class="${cls}" style="--c:${rgb(c)}"></b>${label}</button>`
  // the look's link: marketplaces often frame the piece with no new tabs (OpenSea: sandbox allow-scripts
  // only), so "Keep this look" opens it where it can and otherwise copies it (the field shows only if copying fails)
  let url = '', copied = 0
  function link() {
    if (!G) return
    const lk = lookNow(), u = G.querySelector('.u'), n = G.querySelector('.n')
    const nu = `https://k1n0.art/token?id=${ID}&look=0x${lk.map(hex).join('')}`
    if (nu !== url) { url = nu; copied = 0 }
    if (u) u.value = url
    const m = copied ? (copied > 1 ? 'Link copied. Paste it in a new tab: the holder keeps the look there, for the gas.' : 'This page cannot copy: select the link above and open it in a new tab.')
      : lk.slice(0, 5).some((v, i) => v !== L0[i]) ? 'A preview. Only the holder can keep it on-chain, for the gas.' : 'This is the look on-chain. Try another one.'
    if (n && n.textContent !== m) { n.textContent = m; measure() }
  }
  function keep() {
    let w = null
    try { w = open(url, '_blank') } catch {}
    if (w) { try { w.opener = null } catch {} return }
    const u = G.querySelector('.u'), k = G.querySelector('.sv'); let ok = false
    try { u.select(); ok = document.execCommand('copy') } catch {}
    u.hidden = ok; if (!ok) u.removeAttribute('aria-hidden'); copied = ok ? 2 : 1; link()
    if (ok) k.focus(); else u.select()
  }
  function draw() {
    let h = `<span class="o" aria-hidden="true"></span><button type="button" class="x" data-a="x" data-v="0" aria-label="Close">×</button>`
    if (sel > 0) {
      h += `<p class="hd"><i style="background:${rgb(SLOT[sel])}"></i><strong>${PART[sel]}</strong> ${NAME[b[sel]]}</p><p class="s">Effect</p>`
      h += `<div class="cs">${HEADFX.map(([v, n]) => chip('f', v, n, FX[sel] === v, 'e' + v, SLOT[sel])).join('')}</div>`
    } else {
      h += `<p class="hd"><i style="background:${rgb(BG)}"></i><strong>Scene</strong> ${NAME[b[0]]}</p><p class="s">Background</p>`
      h += `<div class="cs">${BGFX.map((n, i) => chip('b', i, n, FX[0] === i, 'g' + i, BG)).join('')}</div>`
      h += `<p class="s">Speed</p><div class="sp">${SPEED.map((n, i) => `<button type="button" data-a="v" data-v="${i}" aria-pressed="${SPD === i}">${n}</button>`).join('')}</div>`
    }
    h += `<p class="vw"><button type="button" data-a="w" data-v="0">Front view</button><button type="button" data-a="w" data-v="1">Back to the on-chain look</button></p>`
    h += `<div class="ft"><button type="button" class="sv" data-a="k" data-v="0">Keep this look ↗</button><input class="u" hidden aria-hidden="true" readonly tabindex="-1" aria-label="Link to this look on k1n0.art" spellcheck="false"><p class="n" aria-live="polite"></p></div>`
    G.innerHTML = h
    K.querySelectorAll('[data-a="s"]').forEach(x => x.setAttribute('aria-pressed', open && sel === +x.dataset.v))
    measure(); link()
  }
  function measure() {
    dock = C.clientWidth < 460 ? 1 : 0; G.classList.toggle('d', !!dock)
    tw = G.offsetWidth; th = G.offsetHeight; K.hidden = open && !!dock
  }
  function show(s) {
    open = s >= 0; sel = s; G.hidden = !open; Ln.style.display = open && sel > 0 ? '' : 'none'
    if (Hn) { Hn.remove(); Hn = null }
    if (open) draw(); else K.querySelectorAll('[data-a="s"]').forEach(x => x.setAttribute('aria-pressed', false)), K.hidden = false
  }
  if (ID >= 0) {
    const mk = (tag, id) => { const n = document.createElement(tag); n.id = id; document.body.appendChild(n); return n }
    Ln = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); Ln.id = 'l'; document.body.appendChild(Ln)
    Ln.innerHTML = `<line stroke="${INKC}" stroke-width="1.5" stroke-linecap="round"/><circle r="4.5" fill="#fff6dc" stroke="#0f0d0a" stroke-width="1.5"/>`
    K = mk('div', 'k'); K.setAttribute('role', 'group'); K.setAttribute('aria-label', 'Try a look')
    G = mk('div', 'g'); G.setAttribute('role', 'dialog'); G.setAttribute('aria-label', 'Try a look on K1N0 #' + ID)
    C.setAttribute('role', 'img'); C.setAttribute('aria-label', `K1N0 #${ID} in 3D. Drag or use the arrow keys to turn it, plus and minus to zoom. The small mark at the bottom left opens the controls to try other looks.`)
    const cell = (x, y, s) => s ? `<button type="button" data-a="s" data-v="${s}" aria-label="${PART[s]}, ${NAME[b[s]]}" style="left:${x}px;top:${y}px;background:${rgb(SLOT[s])}"></button>` : `<span style="left:${x}px;top:${y}px"></span>`
    // THE K.LAB mark (as LabMark.tsx): closed, it is all that shows; it opens the remote
    const q = (x, y, c) => `<rect x="${x}" y="${y}" width="6.4" height="6.4" rx="1.3" fill="${c}"/>`
    K.innerHTML = `<button type="button" class="lo" aria-label="Try a look" aria-expanded="false"><svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true"><rect width="32" height="32" rx="6" fill="#fff6dc"/><path d="M0 8H32M0 16H32M0 24H32M8 0V32M16 0V32M24 0V32" stroke="#0f0d0a" stroke-opacity=".12" stroke-width=".5"/><path d="M9 19 L23 29.5 M23 19 L9 29.5" stroke="#0f0d0a" stroke-width="4.2" stroke-linecap="round"/>${q(10.2, 2.2, '#0f0d0a')}${q(15.4, 2.2, '#0f0d0a')}${q(6.7, 7.2, '#0f0d0a')}${q(12.8, 7.2, '#fc98ca')}${q(18.9, 7.2, '#0f0d0a')}${q(9.6, 12.2, '#c8f04a')}${q(16, 12.2, '#c8f04a')}</svg></button><div class="rm"><div class="mk">${cell(11, 0, 0)}${cell(33, 0, 0)}${cell(0, 15, 0)}${cell(22, 15, 1)}${cell(44, 15, 0)}${cell(11, 30, 2)}${cell(33, 30, 3)}<em></em><em></em></div>` +
      `<button type="button" class="sc" data-a="s" data-v="0" aria-label="Scene: background and speed" style="--c:${rgb(BG)}"><b class="g${FX[0]}" style="--c:${rgb(BG)}"></b>Scene</button></div>`
    K.className = 'c'
    show(-1)
    Hn = mk('p', 'h'); Hn.textContent = 'Try a look'
    setTimeout(() => Hn && Hn.classList.add('x'), 5000)
    K.onclick = ev => {
      const x = ev.target.closest('button'); if (!x) return
      if (x.className === 'lo') {
        const c = K.classList.toggle('c'); x.setAttribute('aria-expanded', !c); x.setAttribute('aria-label', c ? 'Try a look' : 'Hide the controls')
        if (Hn) { Hn.remove(); Hn = null }
        if (c && open) show(-1)
        return
      }
      { const v = +x.dataset.v; show(open && sel === v ? -1 : v); if (open) (G.querySelector('[aria-pressed=true]') || G.querySelector('button')).focus() } }
    G.onfocusin = ev => ev.target.matches('.u') && ev.target.select()
    G.onclick = ev => {
      const x = ev.target.closest('button'); if (!x) return
      const v = +x.dataset.v, a = x.dataset.a
      if (a === 'k') return keep()
      if (a === 'x') { const s = sel; show(-1); return K.querySelector(K.classList.contains('c') ? '.lo' : `[data-v="${s}"]`).focus() }
      if (a === 'f') FX[sel] = v
      if (a === 'b') { FX[0] = v; K.querySelector('.sc b').className = 'g' + v }
      if (a === 'v') { ph = t; ph0 = performance.now(); SPD = v }
      if (a === 'w') { if (v) { FX = L0.slice(0, 4); SPD = L0[4] & 3; yaw = yaw0; pitch = pitch0; zoom = zoom0; K.querySelector('.sc b').className = 'g' + FX[0] } else { yaw = 0; pitch = 74; zoom = 1 } }
      draw()
      const f = G.querySelector(`[data-a="${a}"][data-v="${v}"]`); if (f) f.focus()
    }
    addEventListener('keydown', ev => { if (ev.key === 'Escape' && open) { const s = sel; show(-1); K.querySelector(K.classList.contains('c') ? '.lo' : `[data-v="${s}"]`).focus() } })
    addEventListener('resize', () => open && measure())
  }

  // ── interaction ──
  const pts = new Map(); let pinch = 0, down = null
  const clamp = () => { pitch = Math.max(20, Math.min(89, pitch)); zoom = Math.max(.6, Math.min(1.9, zoom)) }
  let drawT = 0
  const viewMoved = () => { if (open && performance.now() - drawT > 200) { drawT = performance.now(); link() } }
  C.onpointerdown = ev => {
    if (ev.button) return
    C.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, [ev.clientX, ev.clientY])
    down = pts.size === 1 ? [ev.clientX, ev.clientY] : null
    if (pts.size === 2) { const [a, c] = [...pts.values()]; pinch = Math.hypot(a[0] - c[0], a[1] - c[1]) }
  }
  C.onpointermove = ev => {
    const q = pts.get(ev.pointerId); if (!q) return
    if (pts.size === 1) { const k = 360 / Math.max(240, C.clientWidth); yaw -= (ev.clientX - q[0]) * k * .6; pitch += (ev.clientY - q[1]) * k * .4 }
    pts.set(ev.pointerId, [ev.clientX, ev.clientY])
    if (pts.size === 2) { const [a, c] = [...pts.values()]; const d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (pinch) zoom *= d / pinch; pinch = d }
    clamp(); viewMoved()
  }
  C.onpointerup = C.onpointercancel = ev => {
    if (G && ev.type === 'pointerup' && down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) < 6) {
      const r = C.getBoundingClientRect(), s = pick(ev.clientX - r.left, ev.clientY - r.top)
      if (s) show(s); else if (open) show(-1)
    }
    down = null; pts.delete(ev.pointerId); pinch = 0
  }
  C.onwheel = ev => { ev.preventDefault(); zoom *= Math.exp(-ev.deltaY * .0015); clamp(); viewMoved() }
  C.ondblclick = () => { yaw = yaw0; pitch = pitch0; zoom = zoom0; viewMoved() }
  C.tabIndex = 0
  C.onkeydown = ev => {
    const k = { ArrowLeft: [10, 0, 1], ArrowRight: [-10, 0, 1], ArrowUp: [0, -5, 1], ArrowDown: [0, 5, 1], '+': [0, 0, 1.1], '=': [0, 0, 1.1], '-': [0, 0, 1 / 1.1] }[ev.key]
    if (!k) return
    ev.preventDefault(); yaw += k[0]; pitch += k[1]; zoom *= k[2]; clamp(); viewMoved()
  }

  // the effects' clock: a phase that keeps going when the speed changes
  let ph = 0, ph0 = performance.now(), sx = 0, sy = 0, sk = 1
  function frame(now) {
    requestAnimationFrame(frame)
    const dpr = Math.min(2, devicePixelRatio || 1), w = C.clientWidth * dpr | 0, h = C.clientHeight * dpr | 0
    if (C.width !== w || C.height !== h) { C.width = w; C.height = h }
    gl.viewport(0, 0, w, h)
    t = (ph + (now - ph0) / 1000 / [4.8, 3.2, 2.4, 1.6][SPD]) % 1
    const r = 12.92 / zoom, yr = yaw * Math.PI / 180, pr2 = pitch * Math.PI / 180
    eye = [r * Math.cos(pr2) * Math.sin(yr), r * Math.sin(pr2), .1 + r * Math.cos(pr2) * Math.cos(yr)]
    // with the menu open on a wide enough piece, K1N0 slides into the free part on the left
    // with the tag open, K1N0 slides into the free part: left of the tag, or above it on narrow pieces
    const cw = C.clientWidth, ch = C.clientHeight
    const fw = open && !dock ? (cw - tw - 24) / cw : 1, fh = open && dock ? (ch - th - 8) / ch : 1
    sx += ((open && !dock ? (tw + 24) / cw : 0) - sx) * .15; sy += ((open && dock ? (th + 8) / ch : 0) - sy) * .15
    sk += (Math.max(.3, Math.min(1, fw * 1.15, fh * 1.15)) - sk) * .15
    const pm = per4(FOV, w / h, .1, 100); pm[0] *= sk; pm[5] *= sk; pm[8] = sx; pm[9] = -sy
    gl.uniformMatrix4fv(U('vp'), false, mul(pm, look(eye)))
    gl.uniform4fv(U('fx'), FX); gl.uniform1f(U('t'), t); gl.uniform3fv(U('ld'), LD); gl.uniform3fv(U('bg'), BG); gl.uniform3fv(U('eye'), eye)
    if (open) place(mul(pm, look(eye)), cw, ch)
    gl.uniform3fv(U('pat'), dark ? [1, 1, 1] : [0, 0, 0]); gl.uniform2f(U('fog'), r + 5, r + 24)
    gl.clearColor(...BG, 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform1f(U('sh'), 0); gl.drawArrays(gl.TRIANGLES, allN, 6) // floor
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false)
    gl.uniform1f(U('sh'), 1); gl.drawArrays(gl.TRIANGLES, 0, figN) // shadow, once per pixel
    gl.disable(gl.STENCIL_TEST); gl.depthMask(true)
    gl.uniform1f(U('sh'), 0); gl.drawArrays(gl.TRIANGLES, 0, allN)
  }
  // the tag sits beside K1N0 (or under it), its string tied to the chosen block wherever it turns
  function place(m, cw, ch) {
    const x = dock ? 8 : cw - tw - 12, y = dock ? ch - th - 8 : Math.max(10, Math.min(ch - th - 10, ch * .46 - th / 2))
    G.style.transform = `translate(${x}px,${y}px)`
    if (sel < 1) return
    const [cx, cy0, cz] = HIT[2 + [0, 3, 5, 6][sel]], cy = cy0 + .4
    const v = [0, 1, 2, 3].map(i => m[i] * cx + m[4 + i] * cy + m[8 + i] * cz + m[12 + i])
    const bx = (v[0] / v[3] + 1) / 2 * cw, by = (1 - v[1] / v[3]) / 2 * ch, hx = dock ? cw / 2 : x + 14, hy = dock ? y + 14 : y + th / 2
    const [l, c] = Ln.children
    l.setAttribute('x1', bx); l.setAttribute('y1', by); l.setAttribute('x2', hx); l.setAttribute('y2', hy)
    c.setAttribute('cx', bx); c.setAttribute('cy', by)
  }
  requestAnimationFrame(frame)
})()
