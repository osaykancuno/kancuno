// viewer2.js → viewer2.min.js (terser, bundled with Next) → src/KLabViewer2.sol (the page as hex
// constants) and src/lib/lab/k1n0-viewer.ts (the same page for the site). viewer.js / build.cjs
// stay as the source of the first KLabViewer, still deployed and used by KLabRenderer2.
const fs = require('fs'), path = require('path')
const { minify } = require('../../node_modules/next/dist/compiled/terser')
;(async () => {
  const src = fs.readFileSync(path.join(__dirname, 'viewer2.js'), 'utf8')
  const js = (await minify(src, { ecma: 2019, compress: { passes: 2 }, mangle: { reserved: ['D'] }, format: { comments: false } })).code
  fs.writeFileSync(path.join(__dirname, 'viewer2.min.js'), js)
  // the look of the "try a look" parts: K1N0's own palette (Cream tag, Ink, Pink), clay-like chips, sentence case
  const css = [
    'html,body{margin:0;height:100%;overflow:hidden}',
    'canvas{width:100%;height:100%;display:block;touch-action:none;cursor:grab}canvas:active{cursor:grabbing}',
    '#g,#k,#h{font:500 12px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#0f0d0a}',
    '#g button,#k button,#g a{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '#l{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}',
    // the specimen tag
    '#g{position:fixed;left:0;top:0;width:252px;max-height:calc(100% - 20px);overflow:auto;box-sizing:border-box;padding:12px 14px 12px 34px;border-radius:5px 14px 14px 5px;background:#fff6dc;box-shadow:0 3px 0 rgba(15,13,10,.9),0 14px 30px rgba(15,13,10,.25);will-change:transform}',
    '#g .o{position:absolute;left:9px;top:calc(50% - 5px);width:10px;height:10px;border-radius:50%;background:rgba(15,13,10,.18);box-shadow:inset 0 0 0 1.5px #0f0d0a}',
    '#g.d{width:auto;right:8px;max-height:66%;padding:22px 14px 12px;border-radius:14px}#g.d .o{left:calc(50% - 5px);top:7px}',
    '#g .ft{position:sticky;bottom:-12px;margin:0 0 -12px;padding:0 0 12px;background:#fff6dc}',
    '#g.d .hd{margin-bottom:4px}#g.d .hd+.s{display:none}#g.d .s{margin:8px 0 4px}#g.d .cs{display:flex;overflow-x:auto;scrollbar-width:none;margin:0 -6px;padding:4px 6px}#g.d .cs::-webkit-scrollbar{display:none}#g.d .c{flex:1 0 46px;min-height:50px}#g.d .sp button{min-height:28px}#g.d .vw{margin-top:2px}#g.d .vw button{padding:4px 0}#g.d .sv{margin-top:4px;padding:9px}',
    '#g .hd{display:flex;align-items:center;gap:7px;margin:0 0 10px;font-size:14px}#g .hd i{width:14px;height:14px;border-radius:3px;box-shadow:inset 0 0 0 1.5px rgba(15,13,10,.35)}#g .hd strong{font-weight:800}',
    '#g .s{margin:10px 0 6px;font-size:11px;font-weight:700;opacity:.7}',
    '#g .cs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px 2px}',
    '#g .c{display:flex;flex-direction:column;align-items:center;gap:5px;min-height:56px;padding:4px 0;border-radius:8px;background:none;font-size:10.5px}#g .c:hover{background:rgba(15,13,10,.07)}',
    '#g .c b,#k .sc b{display:block;width:26px;height:26px;border-radius:6px;background:var(--c);box-shadow:inset 0 -4px 0 rgba(15,13,10,.28),inset 0 0 0 1.5px rgba(15,13,10,.3)}',
    '#g .c[aria-pressed=true]{background:#0f0d0a;color:#fff6dc}',
    // effect previews, each chip moves like the effect it names
    '#g .e1{filter:brightness(1.3);box-shadow:0 0 12px var(--c),inset 0 -4px 0 rgba(15,13,10,.2)!important}',
    '#g .e2{animation:p 1.6s ease-in-out infinite}#g .e4{animation:f 1.6s ease-in-out infinite}',
    '#g .e5{background:linear-gradient(115deg,var(--c) 35%,#fff 50%,var(--c) 65%) 0/300% 100% var(--c)!important;animation:s 1.8s linear infinite}',
    '#g .e6{box-shadow:inset 0 0 0 2.5px #fff,0 0 8px var(--c)!important}#g .e7{background:linear-gradient(145deg,#fff 0,var(--c) 45%,rgba(15,13,10,.55) 100%)!important}',
    // background previews
    '.g1{background:radial-gradient(circle,rgba(255,255,255,.75),transparent 70%) var(--c)!important}.g2{animation:p 1.6s ease-in-out infinite}',
    '.g3{background:repeating-linear-gradient(0deg,rgba(15,13,10,.28) 0 1px,transparent 1px 4px) var(--c)!important}',
    '.g4{background:radial-gradient(rgba(15,13,10,.35) 18%,transparent 22%) 0 0/5px 5px,radial-gradient(rgba(255,255,255,.4) 18%,transparent 22%) 2px 3px/7px 7px var(--c)!important}',
    '.g5{background:linear-gradient(#0f0d0a,#0f0d0a) 6px 5px/4px 4px no-repeat,linear-gradient(#0f0d0a,#0f0d0a) 16px 14px/4px 4px no-repeat,linear-gradient(#0f0d0a,#0f0d0a) 9px 19px/4px 4px no-repeat var(--c)!important}',
    '.g6{background:linear-gradient(90deg,rgba(15,13,10,.3) 1px,transparent 1px) 0 0/8px 8px,linear-gradient(rgba(15,13,10,.3) 1px,transparent 1px) 0 0/8px 8px var(--c)!important}',
    '.g7{background:repeating-linear-gradient(45deg,rgba(15,13,10,.22) 0 3px,transparent 3px 7px) var(--c)!important}',
    '.g8{background:radial-gradient(rgba(15,13,10,.35) 30%,transparent 34%) 0 0/7px 7px var(--c)!important}',
    '#g .sp{display:grid;grid-template-columns:repeat(4,1fr);padding:3px;border-radius:9px;background:rgba(15,13,10,.08)}',
    '#g .sp button{min-height:32px;border-radius:7px;background:none;font-size:11px;font-weight:600}#g .sp button[aria-pressed=true]{background:#0f0d0a;color:#fff6dc}',
    '#g .vw{display:flex;flex-wrap:wrap;gap:4px 12px;margin:10px 0 0}#g .vw button{padding:6px 0;background:none;font-size:11px;font-weight:600;text-decoration:underline;text-underline-offset:3px}',
    '#g .sv{display:block;margin-top:10px;padding:10px;border-radius:9px;text-align:center;font-weight:800;text-decoration:none;background:#fc98ca;box-shadow:inset 0 -3px 0 rgba(15,13,10,.25)}',
    '#g .sv{width:100%;cursor:pointer}#g .u[hidden]{position:fixed;left:-999px;display:block}#g .u{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:6px 8px;border:1px solid rgba(15,13,10,.25);border-radius:7px;background:#fff;color:#0f0d0a;font:500 10.5px/1.2 ui-monospace,Menlo,Consolas,monospace;text-overflow:ellipsis}',
    '#g .n{margin:7px 0 0;font-size:10.5px;opacity:.7}',
    // the remote: a small K1N0 whose coloured blocks open the tag
    '#k{position:fixed;left:10px;bottom:10px;display:flex;align-items:flex-end;gap:10px;padding:9px 10px 8px;border-radius:12px;background:#fff6dc;box-shadow:0 3px 0 rgba(15,13,10,.9),0 8px 20px rgba(15,13,10,.2)}',
    '#k .rm{display:flex;align-items:flex-end;gap:10px}#k.c{padding:0;background:none;box-shadow:none}#k.c .rm{display:none}',
    '#k .lo{display:block;align-self:flex-start;width:36px;height:36px;padding:0;border-radius:7px;background:none;box-shadow:0 3px 0 rgba(15,13,10,.9),0 6px 14px rgba(15,13,10,.25);transition:transform .15s}#k .lo:hover{transform:translateY(-2px)}#k .lo svg{display:block}#k .lo{position:relative}#k:not(.c) .lo:after{content:"×";position:absolute;right:-7px;top:-7px;width:20px;height:20px;border-radius:50%;background:#0f0d0a;color:#fff6dc;font:700 14px/20px system-ui,sans-serif;text-align:center}',
    '#g .x{position:absolute;right:8px;top:8px;width:30px;height:30px;padding:0;border-radius:50%;background:rgba(15,13,10,.08);font-size:18px;line-height:30px}#g .x:hover{background:rgba(15,13,10,.16)}#g .hd{padding-right:30px}',
    '#k[hidden]{display:none}#k .mk{position:relative;width:64px;height:66px;zoom:1.7}',
    '#k .mk span,#k .mk button{position:absolute;width:20px;height:13px;padding:0;border-radius:3px;background:#0f0d0a;box-shadow:inset 0 -3px 0 rgba(15,13,10,.3)}',
    '#k .mk button{box-shadow:inset 0 -3px 0 rgba(15,13,10,.3),inset 0 0 0 1px rgba(15,13,10,.4);transition:transform .15s}#k .mk button:hover{transform:translateY(-2px)}',
    '#k .mk [aria-pressed=true],#k .sc[aria-pressed=true] b{outline:2px solid #0f0d0a;outline-offset:2px}',
    '#k .mk em{position:absolute;left:4px;top:52px;width:56px;height:8px;border-radius:2px;background:#0f0d0a;transform:rotate(30deg)}#k .mk em+em{transform:rotate(-30deg)}',
    '#k .sc{display:flex;flex-direction:column;align-items:center;gap:4px;padding:0;background:none;font-size:10.5px;font-weight:700}#k .sc b{border-radius:50%}',
    '#h{position:fixed;left:56px;bottom:16px;margin:0;padding:7px 10px;border-radius:8px;background:#0f0d0a;color:#fff6dc;pointer-events:none;transition:opacity .6s}#h.x{opacity:0}',
    '#g :focus-visible,#k :focus-visible{outline:3px solid #0f0d0a;outline-offset:3px}canvas:focus-visible{outline:3px solid #fc98ca;outline-offset:-3px}',
    '@keyframes p{50%{filter:brightness(1.45)}}@keyframes f{50%{transform:translateY(-5px)}}@keyframes s{to{background-position:-300% 0}}',
    '@media (prefers-reduced-motion:reduce){#g b,#k b{animation:none!important}#k button,#h{transition:none}}@media (max-width:420px){#k .mk{zoom:1.35}}',
    '@media (max-width:200px),(max-height:200px){#g,#k,#h,#l{display:none}}',
  ].join('')
  const head = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>K1N0 · THE K.LAB</title><style>${css}</style></head><body><canvas id="c" aria-label="The K1N0 in 3D: drag to turn it"></canvas><script>const D="`
  const tail = '";' + js + '</script></body></html>'
  const hex = s => Buffer.from(s, 'utf8').toString('hex')
  const page = Buffer.from(head + tail, 'utf8')
  if (page.length >= 24575) throw new Error('page too large for one code blob: ' + page.length)
  const sol = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title THE K.LAB viewer, second edition
/// @notice The interactive 3D K1N0, fully on-chain: an HTML page with a small WebGL engine
/// (contracts/viewer/viewer2.js, generated by viewer/build2.cjs) and the token's design bytes.
/// Marketplaces show it from the metadata's animation_url: drag to turn the K, wheel or pinch to
/// zoom, tap a coloured block (or the small K1N0 in the corner) to try another look right there.
/// The menu is a preview: it saves nothing; only the holder can change the look on-chain.
/// @dev data: KLab.dataOf(id) followed by the token id as uint16 (the menu shows only with it).
/// The page is kept as the code of its own contract (page: a STOP byte, then the page), deployed
/// by this constructor and read with extcodecopy; the token's data goes between its two parts.
contract KLabViewer2 {
    uint256 private constant HEAD_LEN = ${Buffer.byteLength(head, 'utf8')};
    uint256 private constant PAGE_LEN = ${page.length};
    bytes16 private constant HEXD = "0123456789abcdef";
    address public immutable page;

    constructor() {
        bytes memory code = abi.encodePacked(hex"00", hex"${page.toString('hex')}");
        // creation code: copy what follows these 12 bytes into memory and return it as the runtime code
        bytes memory init = abi.encodePacked(hex"61", uint16(code.length), hex"80600c6000396000f3", code);
        address a;
        assembly ("memory-safe") { a := create(0, add(init, 32), mload(init)) }
        require(a != address(0) && a.code.length == PAGE_LEN + 1, "page");
        page = a;
    }

    function html(bytes calldata d) external view returns (bytes memory out) {
        address p = page;
        uint256 n = d.length * 2;
        out = new bytes(PAGE_LEN + n);
        assembly ("memory-safe") { extcodecopy(p, add(out, 32), 1, HEAD_LEN) }
        for (uint256 i = 0; i < d.length; i++) {
            out[HEAD_LEN + i * 2] = HEXD[uint8(d[i]) >> 4];
            out[HEAD_LEN + i * 2 + 1] = HEXD[uint8(d[i]) & 15];
        }
        assembly ("memory-safe") { extcodecopy(p, add(add(out, 32), add(HEAD_LEN, n)), add(1, HEAD_LEN), sub(PAGE_LEN, HEAD_LEN)) }
    }
}
`
  fs.writeFileSync(path.join(__dirname, '..', 'src', 'KLabViewer2.sol'), sol)
  // the same page for the site (mint preview, token page, look studio): the NFT's piece without
  // the token id, so without the menu (the site has its own Look studio)
  const ts = `// Generated by contracts/viewer/build2.cjs from contracts/viewer/viewer2.js: the K1N0 3D piece,
// byte for byte the page the KLabViewer2 contract puts in every token's animation_url. The NFT
// also gets the token id after the data, which turns on its "try a look" menu; the site leaves it out.
export const VIEWER_HEAD = ${JSON.stringify(head)}
export const VIEWER_TAIL = ${JSON.stringify(tail)}
export const viewerHtml = (dataHex: string) => VIEWER_HEAD + dataHex.replace(/^0x/, '').toLowerCase() + VIEWER_TAIL
`
  fs.writeFileSync(path.join(__dirname, '..', '..', 'src', 'lib', 'lab', 'k1n0-viewer.ts'), ts)
  console.log('src/KLabViewer2.sol written,', js.length, 'bytes of JS,', head.length + tail.length, 'bytes of page')
})()
