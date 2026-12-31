// The NFT's block effects and its 16 finishes as a piece of shader, for a three.js material (onBeforeCompile):
// the tools' engine (k3d.ts) and K MASK draw with the same one. Same numbers as the on-chain 3D piece.
// vLoc is the position inside the block (-1..1 on each axis): near ±1 on two axes = an edge.
const INK_L = 'vec3(.0025)' // the ink #0f0d0a, linear
export const ART_VERT_HEAD = /* glsl */ `uniform vec3 uHalf; varying vec3 vLoc; varying vec3 vWp;`
export const ART_VERT = /* glsl */ `#include <begin_vertex>
vLoc = position / uHalf;`
export const ART_VERT_WP = /* glsl */ `#include <worldpos_vertex>
vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`
export const ART_FRAG_HEAD = /* glsl */ `uniform float uT, uFin, uPx, uFx; uniform vec3 uLd, uEdge, uHalf; varying vec3 vLoc; varying vec3 vWp;
float ah2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }`
// (the Shimmer and Metal sweeps travel ±6 here, ±3 on-chain: they start and end off the figure, so GIF loops never jump)
export const ART_FRAG = /* glsl */ `#include <dithering_fragment>
{
  vec3 k = diffuseColor.rgb, lit = gl_FragColor.rgb;
  float d = max(dot(normalize(normal), uLd), 0.0), pu = 0.5 - 0.5 * cos(6.2832 * uT), F = uFin, e = uFx;
  vec3 av = abs(vLoc), m = step(vec3(0.9), av), o = step(vec3(0.94), av), m8 = step(vec3(0.82), av);
  float ed = step(1.5, m.x + m.y + m.z);
  // flat, toon, pop art: two tones of the block's own colour instead of the clay's soft light
  if (F > 7.5 && F < 10.5) lit = k * (step(0.5, d) > 0.5 ? 1.0 : 0.62);
  if (e == 1.0) lit += k * 0.45;
  if (e == 2.0) lit += k * 0.7 * pu;
  if (e == 3.0) lit *= 1.0 - 0.85 * (1.0 - smoothstep(0.0, 0.06, abs(uT - 0.5)));
  if (e == 5.0) lit += vec3(0.55) * smoothstep(0.12, 0.0, abs(fract(uT) * 12.0 - 6.0 - (vWp.x + vWp.z)));
  if (e == 6.0 && ed > 0.5) lit += k * 0.6 + 0.3;
  if (e == 7.0) lit += vec3(0.4) * smoothstep(0.08, 0.0, abs(fract(uT) * 12.0 - 6.0 - (vWp.x - vWp.z))) + vec3(0.12) * pow(d, 8.0);
  if (e == 8.0) lit.r += 0.25 * step(0.8, fract(sin(floor(uT * 14.0) * 12.9) * 437.5));
  if (F == 1.0) lit += ed * (uEdge * 0.8 + 0.2) + k * 0.2;
  if (F == 2.0) lit = mix(lit, vec3(1.0), 0.85 * step(1.5, o.x + o.y + o.z));
  if (F == 3.0) lit *= 0.62 + 0.5 * d;
  vec2 g = gl_FragCoord.xy / uPx;
  if (F == 9.0 || F == 10.0 || F == 11.0) lit = mix(lit, ${INK_L}, ed);
  if (F == 10.0) lit = mix(lit, ${INK_L}, 0.35 * step(length(fract(g / 3.0) - 0.5), 0.28));
  if (F == 11.0) lit = mix(lit, ${INK_L}, 0.22 * max(step(fract(g.x / 1.8), 0.2), step(fract(g.y / 1.8), 0.2)));
  if (F == 13.0) lit = mix(lit + k * 0.3, ${INK_L}, step(1.5, m8.x + m8.y + m8.z));
  if (F == 14.0) {
    // mosaic: every block has its own tiles, five to a unit, and grout around them and along its edges: its own colour,
    // darker (lighter on ink and navy). So the blocks stay apart and K1N0 keeps its shape, whatever its colours
    vec3 w = step(uHalf - av * uHalf, vec3(0.05)), q = step(vec3(0.43), abs(fract((vLoc * 0.5 + 0.5) * floor(uHalf * 10.0 + 0.5)) - 0.5)) * step(av, vec3(0.97));
    if (w.x + w.y + w.z > 1.5 || q.x + q.y + q.z > 0.0) lit = dot(k, vec3(0.2126, 0.7152, 0.0722)) < 0.035 ? lit + 0.05 : lit * sqrt(max(lit, 0.0)) * 0.36;
  }
  if (F == 15.0) lit = mix(lit, ${INK_L}, 0.4 * step(fract(g.y / 1.2), 0.375));
  if (F == 4.0) lit += (ah2(floor(gl_FragCoord.xy * 0.7)) - 0.5) * 0.18;
  gl_FragColor.rgb = lit;
}`
