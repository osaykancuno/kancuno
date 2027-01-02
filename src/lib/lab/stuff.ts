// K Editor, Material: what K1N0 is made of, for who thinks in volumes. Only in the Lab, never on-chain (the NFT has its
// finishes). Solid, not painted on: the veins and the grain go through each block and turn the corner with it.
// Every block keeps its own colour; bronze is one metal, dark or polished as the block under it was dark or light.
import type { Color } from 'three' // the type only: pages without 3D read this list too

export const STUFFS = [
  { value: 'marble', label: 'Marble' }, { value: 'bronze', label: 'Bronze' }, { value: 'wood', label: 'Wood' }, { value: 'glaze', label: 'Glazed clay' },
] as const
export type Stuff = (typeof STUFFS)[number]['value']

const NUMBER: Record<Stuff, number> = { marble: 1, bronze: 2, wood: 3, glaze: 4 }
export const stuffNumber = (s: Stuff | null | undefined) => (s ? NUMBER[s] : 0)
/** what a 3D program reads from the model (the veins are drawn here only): roughness, metal, how much of the room it mirrors */
export const STUFF_BODY: Record<Stuff, { roughness: number; metalness: number; mirror: number }> = {
  marble: { roughness: 0.2, metalness: 0, mirror: 0.75 },
  bronze: { roughness: 0.36, metalness: 1, mirror: 0.9 },
  wood: { roughness: 0.58, metalness: 0, mirror: 0.4 },
  glaze: { roughness: 0.1, metalness: 0, mirror: 0.9 },
}
/** the metal a block is cast in: from a dark patina to polished, by how light its colour was */
export function bronzeOf(c: Color): Color {
  const l = Math.sqrt(Math.min(1, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b))
  return c.clone().setRGB(0.022 + 0.27 * l, 0.0115 + 0.138 * l, 0.005 + 0.03 * l)
}

export const STUFF_HEAD = /* glsl */ `uniform float uStuff; uniform vec3 uSeed;
float sh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float sn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(sh(i), sh(i + vec3(1,0,0)), f.x), mix(sh(i + vec3(0,1,0)), sh(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(sh(i + vec3(0,0,1)), sh(i + vec3(1,0,1)), f.x), mix(sh(i + vec3(0,1,1)), sh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float sf(vec3 p) { return .5 * sn(p) + .25 * sn(p * 2.03 + 7.1) + .125 * sn(p * 4.1 + 3.7) + .0625 * sn(p * 8.2 + 1.3); }`

// after the block has its colour, before the light falls on it
export const STUFF_FRAG = /* glsl */ `#include <metalnessmap_fragment>
{
  vec3 q = vLoc * uHalf + uSeed, c = diffuseColor.rgb; float dark = 1. - smoothstep(.02, .2, dot(c, vec3(.2126, .7152, .0722)));
  if (uStuff == 1.) {
    float n = sf(q * 1.5), m = sf(q * 3.4 + 11.);
    float v = abs(sin(dot(q, vec3(1.9, 1.3, 1.5)) + n * 9.)), w = abs(sin(dot(q, vec3(-1.4, 2.1, 1.1)) * 1.7 + m * 10.));
    float line = (1. - smoothstep(0., .11, v)) * (.35 + .65 * m) + .45 * (1. - smoothstep(0., .06, w)) * n;
    c *= .82 + .36 * n;
    c = mix(c, mix(c * .34, c * .5 + vec3(.34, .33, .3), dark), clamp(line, 0., .85));
  } else if (uStuff == 2.) {
    float n = sf(q * 2.6), e = smoothstep(.53, .74, n) * (1. - smoothstep(.03, .09, dot(c, vec3(.33))));
    c = mix(c * (.7 + .6 * n), vec3(.02, .062, .046), e * .7);
    roughnessFactor = mix(roughnessFactor + .16 * (n - .5), .82, e * .7); metalnessFactor = mix(1., .25, e * .7);
  } else if (uStuff == 3.) {
    vec3 o = q + .12 * vec3(0., sn(q * vec3(1.2, 3., 3.)), sn(q * vec3(1.1, 2.6, 2.6) + 5.)); // the trunk lies along x
    float r = length(o.yz + vec2(1.7, .6)) * 9., ring = smoothstep(.1, .82, fract(r)) * (1. - smoothstep(.86, 1., fract(r)));
    float g = sn(q * vec3(3., 46., 46.));
    float t = .55 * ring + .45 * g;
    c = mix(mix(c * .52, c * 1.06, t), c + vec3(.05, .032, .018) * t * 1.6, dark);
    roughnessFactor += .14 * (g - .5);
  } else if (uStuff == 4.) {
    vec3 ab = abs(vLoc); float m2 = max(min(ab.x, ab.y), max(min(ab.y, ab.z), min(ab.x, ab.z)));
    float thin = smoothstep(.8, .99, m2), n = sf(q * 2.2), dot1 = step(.955, sn(q * 30.));
    c = mix(c * (.86 + .28 * n), c * 1.15 + vec3(.1, .062, .035), thin * .75); // the glaze runs off the edges: the clay shows
    c = mix(c, mix(c * .45, c + .08, dark), dot1 * .55);
  }
  diffuseColor.rgb = c;
}`
