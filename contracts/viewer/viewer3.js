// THE K.LAB · K1N0 on-chain 3D piece, third edition (update 6: K PAINT). Embedded by KLabViewer3 in
// every token's animation_url, after `const D = "<data, hex>", P = "<paint, base64>"`: D colours (4:
// background, centre, front left, front right) · look (8) · looks (2) · title length (1) · title · token
// id (2; 0xffff: none, no mark); P the K PAINT, if any: density (2) · runs, see KLabPaint: the 30 faces of
// the black base, rows top to bottom, a byte slot << 5 | n, n 0-30 a run of n+1 px, n 31 then v in 1-3
// bytes of 7 bits (lowest first, top bit: more) for 32+v px; slots 0 ink, 1 centre, 2 front left, 3 front
// right: the paint is always in the K1N0's own block colours, its background is never paint; slots 4-7, for
// colours a later renderer knows (merged K1N0), show as ink here).
// Same clay K1N0 as viewer.js (src/lib/world/figure.ts geometry, the X and four head blocks black).
// Look byte 4: speed (bits 0-1), motion of the whole K1N0 (bits 2-3), finish (bits 4-7).
// In the NFT, THE K.LAB mark at the bottom left (it fades away while nobody moves) gives a random
// preview of what its holder can do: a look (any effect, motion, finish, speed and view, by the same rule
// as the Lab), and often K PAINT, the X and the black blocks painted with the three block colours in a new
// combination. Nothing is saved. "Keep" opens the token's page on k1n0.art in a new tab, where only the
// holder keeps a look (gas only) and paints it in Kanvas; where the frame allows no new tab (OpenSea's
// sandbox="allow-scripts"), it copies that link instead.
// Without a token id (the site's own previews) there is no mark: the piece is as before.
(() => {
  const b = new Uint8Array(D.length / 2)
  for (let i = 0; i < b.length; i++) b[i] = parseInt(D.substr(i * 2, 2), 16)
  const PAL = 'fbc5000f0d0afc98ca9559bbfff6dc7a74683ff2ff2f6bff27e07aff3b30ff7a1a6b3e26d9b38cff4fd81d2a6bc8f04a'
  const NAME = 'Yellow,Ink,Pink,Purple,Cream,Grey,Cyan,Blue,Green,Red,Orange,Brown,Tan,Magenta,Navy,Lime'.split(',')
  const col = i => [0, 1, 2].map(k => parseInt(PAL.substr(i * 6 + k * 2, 2), 16) / 255)
  const BG = col(b[0]), INK = col(1), SLOT = [null, col(b[1]), col(b[2]), col(b[3])]
  const tl = b[14] || 0, ID0 = b.length >= 17 + tl ? b[15 + tl] << 8 | b[16 + tl] : -1, ID = ID0 === 65535 ? -1 : ID0
  // ── K PAINT: the faces of the base (the X's bars, then the black blocks 0, 1, 2, 4; each top, front,
  // back, right, left), sized like KLabPaint.faceSize, shelf-packed into one texture of slots ──
  const pb = Uint8Array.from(atob(typeof P === 'string' ? P : ''), c => c.charCodeAt(0))
  const PD = pb.length >= 2 ? pb[0] << 8 | pb[1] : 0
  const FR = [], RECT = []
  let TW = 1, TH = 1, TEX = null
  if (PD) {
    for (let f = 0; f < 30; f++) {
      const bar = f < 10, k = f % 5, S = bar ? [3620, 620, 1000] : [1000, 800, 1000]
      const [a, c] = k === 0 ? [S[0], S[2]] : k < 3 ? [S[0], S[1]] : [S[2], S[1]]
      FR.push([Math.floor((a * PD + 500) / 1000) || 1, Math.floor((c * PD + 500) / 1000) || 1])
    }
    TW = Math.max(...FR.map(r => r[0])) * 2
    let x = 0, y = 0, sh = 0
    for (const [w, h] of FR) { if (x + w > TW) { x = 0; y += sh; sh = 0 } RECT.push([x, y]); x += w; sh = Math.max(sh, h) }
    TH = y + sh
    TEX = new Uint8Array(TW * TH)
    let f = 0, i = 0, j = 2
    // ink is the texture's zero: a run of it only moves on
    const put = (s, n) => {
      while (n > 0 && f < 30) {
        const [w, h] = FR[f], k = Math.min(n, w * h - i)
        if (s) for (let e = i + k; i < e; i++) TEX[(RECT[f][1] + (i / w | 0)) * TW + RECT[f][0] + i % w] = s
        else i += k
        n -= k
        if (i === w * h) { i = 0; f++ }
      }
    }
    while (j < pb.length && f < 30) {
      const x = pb[j++], s = x >> 5 > 3 ? 0 : x >> 5
      let n = (x & 31) + 1
      if (n === 32) { let v = 0; for (let k = 0; k < 3 && j < pb.length; k++) { const c = pb[j++]; v |= (c & 127) << 7 * k; if (!(c & 128)) break } n += v }
      put(s, n)
    }
  }
  // where a point of base part `part` on the face with normal `n` falls in the paint texture
  const puv = (part, n, l) => {
    if (part < 0 || !PD || n[1] < 0) return [-1, -1]
    const fr = n[1] > 0 ? 0 : n[2] > 0 ? 1 : n[2] < 0 ? 2 : n[0] > 0 ? 3 : 4
    const [u, v] = [[l[0], -l[2]], [l[0], l[1]], [-l[0], l[1]], [-l[2], l[1]], [l[2], l[1]]][fr].map(x => (Math.max(-1, Math.min(1, x)) + 1) / 2)
    const f = part * 5 + fr, [w, h] = FR[f]
    return [(RECT[f][0] + .5 + u * (w - 1)) / TW, (RECT[f][1] + .5 + (1 - v) * (h - 1)) / TH]
  }
  const L0 = Array.from(b.slice(4, 12)) // the look on-chain
  let FX = L0.slice(0, 4), SPD = L0[4] & 3, MO = L0[4] >> 2 & 3, FI = L0[4] >> 4
  const yaw0 = ((L0[5] << 24) >> 24) * 2, pitch0 = L0[6] || 74, zoom0 = L0[7] / 100 || 1
  let yaw = yaw0, pitch = pitch0, zoom = zoom0
  const C = document.getElementById('c')
  document.body.style.background = `rgb(${BG.map(v => v * 255 | 0)})`
  const gl = C.getContext('webgl', { antialias: true, stencil: true, premultipliedAlpha: false })
  if (!gl) { document.body.innerHTML = '<p style="font:14px sans-serif;padding:16px">WebGL is off in this browser.</p>'; return }

  // ── geometry: position, normal, local (-1..1), colour, slot (-1 the X, -.5 black block, 1 centre, 2/3 front, -2 floor, -3 rain), rain phase
  const V = [], L = 16
  const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  // a clay block: rounded edges of radius rd, as the site's tools (Kanvas: 0.1 the X, 0.085 the head);
  // every face is a grid, each point pulled onto the rounded box, with a smooth normal
  function box(cx, cy, cz, sx, sy, sz, ry, c, slot, rain, rd, part = -1) {
    const cs = Math.cos(ry), sn = Math.sin(ry), rot = (x, z) => [x * cs + z * sn, -x * sn + z * cs]
    const H = [sx / 2, sy / 2, sz / 2], S = rd ? 9 : 1
    for (const n of F) {
      const u = n[0] ? [0, 1, 0] : [1, 0, 0], v = n[1] ? [0, 0, 1] : n[2] ? [0, 1, 0] : [0, 0, 1]
      // grid step g → coordinate on axis a: 0-4 the near edge band (width rd), 5-9 the far one, flat between
      const at = (a, g) => !rd ? (g * 2 - 1) * H[a] : g < 5 ? -H[a] + rd * g / 4 : H[a] - rd * (9 - g) / 4
      const k = (gi, gj) => {
        const p = [0, 1, 2].map(a => n[a] ? n[a] * H[a] : u[a] ? at(a, gi) : at(a, gj))
        const w = p.map((x, a) => Math.max(-H[a] + rd, Math.min(H[a] - rd, x))), d = p.map((x, a) => x - w[a])
        const dl = Math.hypot(...d) || 1, m = rd ? d.map(x => x / dl) : n, q = rd ? w.map((x, a) => x + m[a] * rd) : p
        const [x, z] = rot(q[0], q[2]), [nx, nz] = rot(m[0], m[2])
        const l = [q[0] / H[0], q[1] / H[1], q[2] / H[2]]
        return [cx + x, cy + q[1], cz + z, nx, m[1], nz, ...l, ...c, slot, rain, ...puv(part, n, l)]
      }
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        const q = [k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)]
        for (const e of [0, 1, 2, 0, 2, 3]) V.push(...q[e])
      }
    }
  }
  const FC = 0.56, A = 47.5 * Math.PI / 180, STEP = 1.24, R = 0.82, Fr = 1.22, LV = [0.4, 0.5, 0.62]
  // the two bars are level: where they cross, the first is drawn as if a hair further away (polygonOffset, below),
  // so the second one's top and its paint always show, as in the image (it draws the second bar last): no flicker
  let barN = 0
  ;[A, -A].forEach((a, i) => { box(0, .35, FC, 3.62, 0.62, 1, a, INK, -1, 0, .1, i); barN ||= V.length / L })
  let bp = 2 // the black head blocks are base parts 2-5
  ;[[-STEP / 2, Fr + R * 2, 0, -1], [STEP / 2, Fr + R * 2, 0, -1], [-STEP, Fr + R, 1, -1], [0, Fr + R, 1, 1], [STEP, Fr + R, 1, -1], [-STEP / 2, Fr, 2, 2], [STEP / 2, Fr, 2, 3]]
    .forEach(([x, y, lv, s]) => box(x, LV[lv], -(y - FC), 1, 0.8, 1, 0, s > 0 ? SLOT[s] : INK, s > 0 ? s : -.5, 0, .085, s > 0 ? -1 : bp++))
  const figN = V.length / L
  // pixel rain: always built, drawn only while the background effect is Pixel rain (5)
  for (let i = 0; i < 18; i++) {
    const h = Math.sin(i * 91.7 + b[0] * 7.3) * 43758.5, f = h - Math.floor(h)
    box((f - 0.5) * 9, 0, (((f * 7.13) % 1) - 0.5) * 7, 0.26, 0.26, 0.26, f * 3, SLOT[1 + (i % 3)], -3, 0.05 + ((f * 13.7) % 1))
  }
  const allN = V.length / L
  const e = 120 / 11.5
  for (const [x, z] of [[-e, -e], [e, -e], [e, e], [-e, -e], [e, e], [-e, e]]) V.push(x, 0, z, 0, 1, 0, 0, 1, 0, ...BG, -2, 0, -1, -1)

  // ── shaders: fx = effects of background, centre, front left, front right; mf = motion, finish of the
  // whole K1N0; k1-k3 its own colours (the finishes light the X and the black blocks with them only; with K
  // PAINT the base is the painting: finishes 5 and 6 never recolour it, its ink stays ink, as Kanvas shows it) ──
  const vs = `attribute vec3 p,n,l,c;attribute float s,r;attribute vec2 uv;varying vec2 vu;uniform mat4 vp;uniform vec4 fx;uniform vec2 mf,rs;uniform float t,sh,gh,px;uniform vec3 ld;
varying vec3 vn,vl,vc,vw;varying float vs;
float ef(float s){return s<0.?0.:s<1.5?fx.y:s<2.5?fx.z:fx.w;}
void main(){if(r>0.&&fx.x!=5.){gl_Position=vec4(0.,0.,2.,1.);return;}vec3 q=p,m=n;float e=ef(s),u=.5-.5*cos(6.2832*t);
if(e==4.)q.y+=(.5-.5*cos(6.2832*(t-s*.12)))*.4;
if(e==8.)q.x+=step(.86,fract(sin(floor(t*14.+s)*43.1)*91.3))*.12;
if(r==0.&&s>-1.5){q.z+=.6;
 if(mf.x==1.)q.y+=u*.6;
 if(mf.x==2.){float a=.09*sin(6.2832*t),C=cos(a),S=sin(a);q.xz=vec2(q.x*C+q.z*S,-q.x*S+q.z*C);m.xz=vec2(m.x*C+m.z*S,-m.x*S+m.z*C);}
 if(mf.x==3.)q*=1.+.06*u;
 q.z-=.6;}
if(r>0.)q.y+=6.5-fract(t+r)*7.;
vec4 w=vec4(q,1.);if(sh>.5){w.xyz-=ld*(w.y/ld.y);w.y=.003;}
vw=w.xyz;vn=m;vl=l;vc=c;vs=s;vu=uv;gl_Position=vp*w;if(gh>.5)gl_Position.xy+=vec2(1.2,-.8)*px*2./rs*gl_Position.w;}`
  // hc: light past what the screen can show keeps its colour's hue (cut channel by channel, Lime would turn yellow)
  const fs = `precision highp float;varying vec3 vn,vl,vc,vw;varying float vs;varying vec2 vu;uniform sampler2D pt;uniform float hp;
uniform vec4 fx;uniform vec2 mf,fog,cp;uniform float t,sh,gh,px;uniform vec3 ld,bg,fb,eye,pat,k1,k2,k3;
float ef(float s){return s<0.?0.:s<1.5?fx.y:s<2.5?fx.z:fx.w;}
float h2(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
vec3 hc(vec3 c){float m=max(max(c.r,c.g),max(c.b,1.));return mix(c/m,vec3(1.),.5-.5/m);}
void main(){if(gh>.5){gl_FragColor=vec4(k2,.8);return;}if(sh>.5){gl_FragColor=vec4(bg*.3,mf.y==3.?.8:.45);return;}
vec3 k=vc;float pu=.5-.5*cos(6.2832*t);
if(abs(vs+2.)<.5){vec2 c=vw.xz*11.5;float B=fx.x;
 if(B==1.)k=mix(k,vec3(1.),.42*(1.-smoothstep(0.,60.,length(c))));
 if(B==2.)k=mix(k,vec3(1.),.2*pu);
 if(B==3.)k=mix(k,pat,.2*step(.5,fract(gl_FragCoord.y/3.)));
 if(B==4.)k+=(h2(floor(gl_FragCoord.xy))-.5)*.16;
 if(B==6.)k=mix(k,pat,.22*float(fract(c.x/6.)<.06||fract(c.y/6.)<.06));
 if(B==7.)k=mix(k,pat,.14*step(.5,fract((c.x+c.y)*.7071/6.)));
 if(B==8.)k=mix(k,pat,.16*step(length(fract(c/6.)-.5),.15));
 if(B==9.)k=mix(k,k1,.6*clamp(.5+(c.x-c.y)/110.,0.,1.));
 if(B==10.)k=mix(k,pat,.12*mod(floor(c.x/6.)+floor(c.y/6.),2.));
 if(B==11.)k*=1.-.62*smoothstep(14.,62.,length(c));
 if(B==12.)k=mix(k,vec3(1.),.4*smoothstep(6.,0.,abs(c.y-fract(t)*170.+85.)));
}else{vec3 nn=normalize(vn);float d=max(dot(nn,ld),0.),e=ef(vs),F=mf.y;
 bool X=abs(vs+1.)<.2,Bk=abs(vs+.5)<.2;
 if(hp<.5){if(F==5.&&X)k=k1;if(F==6.){if(X)k=mix(k,k2,.6);if(Bk)k=mix(k,k3,.6);}}
 if(hp>.5&&vu.x>=0.){float q=floor(texture2D(pt,vu).r*255.+.5);if(q>.5&&q<3.5)k=q<1.5?k1:q<2.5?k2:k3;}
 float cq=X?cp.x:Bk?cp.y:0.;if(cq>.5&&nn.y>-.5)k=cq<1.5?k1:cq<2.5?k2:k3;
 if(F>7.5&&F<10.5)d=step(.5,d);
 vec3 lit=k*(.5+.52*d)+(1.-k)*.1*(.5+.52*d);
 if(e==6.){vec3 m=step(vec3(.9),abs(vl));if(m.x+m.y+m.z>1.5)lit=hc(lit+k*.6+.3);}
 if(e==7.){vec3 vdir=normalize(eye-vw);lit+=pow(max(dot(reflect(-ld,nn),vdir),0.),18.)*.7+vec3(.4)*smoothstep(.08,0.,abs(fract(t)*6.-3.-(vw.x-vw.z)));}
 if(e==1.)lit=hc(lit+k*.45);
 if(e==2.)lit=hc(lit+k*.7*pu);
 if(e==3.)lit*=1.-.85*(1.-smoothstep(0.,.06,abs(t-.5)));
 if(e==5.)lit+=vec3(.55)*smoothstep(.12,0.,abs(fract(t)*6.-3.-(vw.x+vw.z)));
 if(e==8.)lit.r+=.25*step(.8,fract(sin(floor(t*14.)*12.9)*437.5));
 vec3 m=step(vec3(.9),abs(vl)),o=step(vec3(.94),abs(vl));float ed=step(1.5,m.x+m.y+m.z);
 if(F==1.)lit=hc(lit+ed*((X?k2:Bk?k1:k)*.8+.2)+(X||Bk?vec3(0.):k*.2));
 if(F==2.)lit=mix(lit,vec3(1.),.85*step(1.5,o.x+o.y+o.z));
 if(F==3.)lit*=.62+.5*d;
 vec2 g=gl_FragCoord.xy/px;vec3 m8=step(vec3(.82),abs(vl));
 if(F==9.||F==10.||F==11.)lit=mix(lit,vec3(.06),ed);
 if(F==10.)lit=mix(lit,vec3(.06),.35*step(length(fract(g/3.)-.5),.28));
 if(F==11.)lit=mix(lit,vec3(.06),.22*max(step(fract(g.x/1.8),.2),step(fract(g.y/1.8),.2)));
 if(F==13.)lit=mix(hc(lit+k*.3),vec3(.06),step(1.5,m8.x+m8.y+m8.z));
 if(F==14.){vec3 H=X?vec3(1.81,.31,.5):vec3(.5,.4,.5),a=abs(vl),w=step(H-a*H,vec3(.05)),q=step(vec3(.43),abs(fract((vl*.5+.5)*floor(H*10.+.5))-.5))*step(a,vec3(.97));
  if(w.x+w.y+w.z>1.5||q.x+q.y+q.z>0.)lit=dot(k,vec3(.21,.72,.07))<.2?lit+.14:lit*sqrt(max(lit,0.))*.62;}
 if(F==15.)lit=mix(lit,vec3(.06),.4*step(fract(g.y/1.2),.375));
 if(F==4.)lit+=(h2(floor(gl_FragCoord.xy*.7))-.5)*.18;
 k=lit;}
float f=smoothstep(fog.x,fog.y,distance(vw,eye));gl_FragColor=vec4(mix(k,fb,f),1.);}`
  const sp = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return o }
  const pr = gl.createProgram()
  gl.attachShader(pr, sp(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sp(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr)
  const U = nm => gl.getUniformLocation(pr, nm)
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW)
  let o = 0
  for (const [nm, k] of [['p', 3], ['n', 3], ['l', 3], ['c', 3], ['s', 1], ['r', 1], ['uv', 2]]) {
    const at = gl.getAttribLocation(pr, nm); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, k, gl.FLOAT, false, L * 4, o * 4); o += k
  }
  // the paint: one byte per pixel (its slot), read as is (no filtering)
  if (PD) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, TW, TH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, TEX)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  }
  gl.uniform1i(U('pt'), 0); gl.uniform1f(U('hp'), PD ? 1 : 0)

  // ── camera ──
  const mul = (A, B) => { const r = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; r[i * 4 + j] = s } return r }
  const TG = [0, 0, .1], FOV = 34 * Math.PI / 180
  const look = e => {
    const z0 = e.map((v, i) => v - TG[i]), lz = Math.hypot(...z0), z = z0.map(v => v / lz)
    let x = [z[2], 0, -z[0]]; const lx = Math.hypot(...x) || 1; x = x.map(v => v / lx)
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], d = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2])
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]
  }
  const per4 = (fv, a, n, f) => { const t = 1 / Math.tan(fv / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0] }
  const ldv = [-7, 18, -4.9], ll = Math.hypot(...ldv), LD = ldv.map(v => v / ll)
  const dark = BG[0] * .2126 + BG[1] * .7152 + BG[2] * .0722 < .43
  let eye = [0, 0, 0], t = 0, ph = 0, ph0 = performance.now()

  // ── remix (NFT only): THE K.LAB mark gives a random look of this K1N0's own colours ──
  const BGFX = 'Plain,Glow,Pulse,Scanlines,Grain,Pixel rain,Grid,Stripes,Dots,Gradient,Checker,Spotlight,Scan beam'.split(',')
  const MOT = ['', 'Bounce', 'Sway', 'Breathe'], FIN = ['', 'Neon', 'Outline', 'Deep', 'Grain', 'Dyed', 'Tinted', 'Pixel', 'Flat', 'Toon', 'Pop art', 'Sketch', 'Riso', 'Stained glass', 'Mosaic', 'Engraving']
  const hex = v => (v & 255).toString(16).padStart(2, '0')
  const lookNow = () => {
    const y = ((Math.round((((yaw % 360) + 540) % 360 - 180) / 2) + 90) % 180 + 180) % 180 - 90
    return [...FX, SPD | MO << 2 | FI << 4, y & 255, Math.round(Math.max(20, Math.min(89, pitch))), Math.round(Math.max(60, Math.min(190, zoom * 100)))]
  }
  let K, url = '', idle
  const rn = n => Math.random() * n | 0
  // K PAINT preview: the slot (1-3, a block colour; 0 none) on the X and on the black blocks
  let CP = [0, 0]
  // the block colours, each once (blocks that share a colour give one paint colour)
  const DS = [1, 2, 3].filter((s, i, a) => a.findIndex(o => b[o] === b[s]) === i)
  function remix() {
    const was = lookNow().join() + CP
    do {
      // the Lab's rule (design.ts, TokenView): every effect, Blink too, a quarter of the blocks plain
      FX = [rn(13), ...[0, 0, 0].map(() => Math.random() < .25 ? 0 : 1 + rn(8))]
      SPD = rn(4); MO = Math.random() < .45 ? 0 : 1 + rn(3); FI = Math.random() < .25 ? 0 : 1 + rn(15)
      yaw = (rn(61) - 30) * 2; pitch = 52 + rn(33); zoom = (88 + rn(33)) / 100
      // more often than not, the base painted with the block colours: the X, the blocks, or both
      const a = DS[rn(DS.length)], o = DS.length > 1 ? DS.filter(s => s !== a)[rn(DS.length - 1)] : 0
      CP = Math.random() < .35 ? [0, 0] : [[a, 0], [0, a], [a, o], [a, a]][rn(4)]
    } while (lookNow().join() + CP === was)
    ph = t; ph0 = performance.now(); show(1)
  }
  // the token's page in a new tab; OpenSea frames the piece with sandbox="allow-scripts" (no new tabs, no
  // clipboard API): there the browser refuses the tab, and execCommand still copies the link
  function keep() {
    let w = null
    try { w = window.open(url, '_blank') } catch {}
    if (w) { try { w.opener = null } catch {} K.querySelector('.n').textContent = 'Opened on k1n0.art: its holder keeps it there, for the gas.'; return }
    const u = K.querySelector('.u'); let ok = false
    try { u.hidden = false; u.select(); ok = document.execCommand('copy') } catch {}
    u.hidden = ok; K.querySelector('.n').textContent = ok ? 'This page opens no new tab here: the link is copied. Paste it in a new tab: its holder keeps it on k1n0.art, for the gas.' : 'Select the link and open it in a new tab.'
    if (!ok) u.select()
  }
  function show(on) {
    const lk = lookNow(), changed = lk.some((v, i) => v !== L0[i]) || CP[0] || CP[1]
    url = `https://k1n0.art/token?id=${ID}&look=0x${lk.map(hex).join('')}`
    const p = K.querySelector('.p'); p.hidden = !on || !changed
    if (!p.hidden) {
      const pn = s => NAME[b[s]], paint = CP[0] && CP[1] ? (CP[0] === CP[1] ? `painted ${pn(CP[0])}` : `X ${pn(CP[0])}, blocks ${pn(CP[1])}`) : CP[0] ? `X ${pn(CP[0])}` : CP[1] ? `blocks ${pn(CP[1])}` : ''
      p.querySelector('.d').textContent = [BGFX[FX[0]], FIN[FI], MOT[MO], paint && `K PAINT: ${paint}`].filter(Boolean).join(' · ')
      p.querySelector('.u').value = url; p.querySelector('.u').hidden = true
      p.querySelector('.n').textContent = CP[0] || CP[1] ? 'A preview. Only the holder can keep the look and paint the base (Kanvas) on-chain.' : 'A preview. Only the holder can keep it on-chain.'
    }
  }
  function wake() { document.body.classList.remove('i'); clearTimeout(idle); idle = setTimeout(() => K.contains(document.activeElement) || document.body.classList.add('i'), K.querySelector('.p').hidden ? 2600 : 7000) }
  if (ID >= 0) {
    const q = (x, y, c) => `<rect x="${x}" y="${y}" width="6.4" height="6.4" rx="1.3" fill="${c}"/>`
    K = document.createElement('div'); K.id = 'k'; document.body.appendChild(K)
    K.innerHTML = `<button type="button" class="lo" title="Random look" aria-label="Preview a random look and paint of K1N0 #${ID}"><svg viewBox="0 0 32 32" width="36" height="36" aria-hidden="true"><rect width="32" height="32" rx="6" fill="#fff6dc"/><path d="M0 8H32M0 16H32M0 24H32M8 0V32M16 0V32M24 0V32" stroke="#0f0d0a" stroke-opacity=".12" stroke-width=".5"/><path d="M9 19 L23 29.5 M23 19 L9 29.5" stroke="#0f0d0a" stroke-width="4.2" stroke-linecap="round"/>${q(10.2, 2.2, '#0f0d0a')}${q(15.4, 2.2, '#0f0d0a')}${q(6.7, 7.2, '#0f0d0a')}${q(12.8, 7.2, '#fc98ca')}${q(18.9, 7.2, '#0f0d0a')}${q(9.6, 12.2, '#c8f04a')}${q(16, 12.2, '#c8f04a')}</svg></button>` +
      `<div class="p" hidden><p class="d" aria-live="polite"></p><p class="b"><button type="button" class="kp">Open on k1n0.art ↗</button><button type="button" class="bk">Back</button></p><input class="u" readonly aria-label="Link to this look on k1n0.art" spellcheck="false"><p class="n" aria-live="polite"></p></div>`
    C.setAttribute('role', 'img'); C.setAttribute('aria-label', `K1N0 #${ID} in 3D. Drag or use the arrow keys to turn it, plus and minus to zoom. The mark at the bottom left previews a random look and K PAINT in its own colours.`)
    K.onclick = ev => {
      const x = ev.target.closest('button'); if (!x) return
      if (x.className === 'lo') remix()
      if (x.className === 'kp') keep()
      if (x.className === 'bk') { FX = L0.slice(0, 4); SPD = L0[4] & 3; MO = L0[4] >> 2 & 3; FI = L0[4] >> 4; yaw = yaw0; pitch = pitch0; zoom = zoom0; CP = [0, 0]; show(0) }
      wake()
    }
    K.onfocusin = wake
    for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, wake)
    wake()
  }

  // ── interaction ──
  const pts = new Map(); let pinch = 0
  const clamp = () => { pitch = Math.max(20, Math.min(89, pitch)); zoom = Math.max(.6, Math.min(1.9, zoom)) }
  let drawT = 0
  const viewMoved = () => { if (K && !K.querySelector('.p').hidden && performance.now() - drawT > 200) { drawT = performance.now(); show(1) } }
  C.onpointerdown = ev => {
    if (ev.button) return
    C.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, [ev.clientX, ev.clientY])
    if (pts.size === 2) { const [a, c] = [...pts.values()]; pinch = Math.hypot(a[0] - c[0], a[1] - c[1]) }
  }
  C.onpointermove = ev => {
    const q = pts.get(ev.pointerId); if (!q) return
    if (pts.size === 1) { const k = 360 / Math.max(240, C.clientWidth); yaw -= (ev.clientX - q[0]) * k * .6; pitch += (ev.clientY - q[1]) * k * .4 }
    pts.set(ev.pointerId, [ev.clientX, ev.clientY])
    if (pts.size === 2) { const [a, c] = [...pts.values()]; const d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (pinch) zoom *= d / pinch; pinch = d }
    clamp(); viewMoved()
  }
  C.onpointerup = C.onpointercancel = ev => { pts.delete(ev.pointerId); pinch = 0 }
  C.onwheel = ev => { ev.preventDefault(); zoom *= Math.exp(-ev.deltaY * .0015); clamp(); viewMoved() }
  C.ondblclick = () => { yaw = yaw0; pitch = pitch0; zoom = zoom0; viewMoved() }
  C.tabIndex = 0
  C.onkeydown = ev => {
    const k = { ArrowLeft: [10, 0, 1], ArrowRight: [-10, 0, 1], ArrowUp: [0, -5, 1], ArrowDown: [0, 5, 1], '+': [0, 0, 1.1], '=': [0, 0, 1.1], '-': [0, 0, 1 / 1.1] }[ev.key]
    if (!k) return
    ev.preventDefault(); yaw += k[0]; pitch += k[1]; zoom *= k[2]; clamp(); viewMoved()
  }

  // the effects' clock: a phase that keeps going when the speed changes
  function frame(now) {
    requestAnimationFrame(frame)
    // pixel finish: the piece drawn at low resolution (50 pixels across its short side), shown in hard squares
    const dpr = FI === 7 ? 50 / Math.min(C.clientWidth, C.clientHeight) : Math.min(2, devicePixelRatio || 1), w = C.clientWidth * dpr | 0, h = C.clientHeight * dpr | 0
    if (C.width !== w || C.height !== h) { C.width = w; C.height = h }
    gl.viewport(0, 0, w, h)
    t = (ph + (now - ph0) / 1000 / [4.8, 3.2, 2.4, 1.6][SPD]) % 1
    const r = 12.92 / zoom, yr = yaw * Math.PI / 180, pr2 = pitch * Math.PI / 180
    eye = [r * Math.cos(pr2) * Math.sin(yr), r * Math.sin(pr2), .1 + r * Math.cos(pr2) * Math.cos(yr)]
    // Spotlight: the room around the light is dark too (the far floor fades into it)
    const FB = FX[0] === 11 ? BG.map(v => v * .38) : BG
    gl.uniformMatrix4fv(U('vp'), false, mul(per4(FOV, w / h, 1, 100), look(eye)))
    gl.uniform4fv(U('fx'), FX); gl.uniform2f(U('mf'), MO, FI); gl.uniform1f(U('t'), t); gl.uniform3fv(U('ld'), LD); gl.uniform3fv(U('bg'), BG); gl.uniform3fv(U('fb'), FB); gl.uniform3fv(U('eye'), eye)
    gl.uniform1f(U('px'), Math.min(w, h) / 100); gl.uniform2f(U('rs'), w, h); gl.uniform1f(U('gh'), 0)
    gl.uniform3fv(U('k1'), SLOT[1]); gl.uniform3fv(U('k2'), SLOT[2]); gl.uniform3fv(U('k3'), SLOT[3])
    // a K PAINT preview shows instead of the K1N0's own paint
    gl.uniform2f(U('cp'), CP[0], CP[1]); gl.uniform1f(U('hp'), PD && !CP[0] && !CP[1] ? 1 : 0)
    gl.uniform3fv(U('pat'), dark ? [1, 1, 1] : [0, 0, 0]); gl.uniform2f(U('fog'), r + 5, r + 24)
    gl.clearColor(...FB, 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform1f(U('sh'), 0); gl.drawArrays(gl.TRIANGLES, allN, 6) // floor
    gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false)
    gl.uniform1f(U('sh'), 1); gl.drawArrays(gl.TRIANGLES, 0, figN) // shadow, once per pixel
    gl.disable(gl.STENCIL_TEST); gl.depthMask(true)
    // riso: the figure printed once more in the front left colour, off register, under the real one
    if (FI === 12) { gl.disable(gl.DEPTH_TEST); gl.uniform1f(U('gh'), 1); gl.drawArrays(gl.TRIANGLES, 0, figN); gl.uniform1f(U('gh'), 0); gl.enable(gl.DEPTH_TEST) }
    gl.uniform1f(U('sh'), 0); gl.polygonOffset(0, 16); gl.enable(gl.POLYGON_OFFSET_FILL); gl.drawArrays(gl.TRIANGLES, 0, barN)
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.drawArrays(gl.TRIANGLES, barN, allN - barN)
  }
  requestAnimationFrame(frame)
})()
