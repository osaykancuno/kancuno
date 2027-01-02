// A picture behind K1N0 (Image Wrap): it goes under the finished figure as the very numbers of its file, so what the
// artist gave is what leaves, point for point; no light, no tone curve ever touches it.
import { Vector3, type Texture } from 'three'

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** The figure from light to display colours (three's Neutral curve, as everywhere in the Lab) over nothing: where its
 *  edge covers half a point, half of it is its colour. Then its glow, which covers as much as it shines. */
export const FIGURE_OVER = {
  uniforms: { tDiffuse: { value: null as Texture | null }, tGlow: { value: null as Texture | null }, uGlow: { value: 0 } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tGlow; uniform float uGlow; varying vec2 vUv;
    vec3 show(vec3 c) {
      float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04;
      c -= o;
      float p = max(c.r, max(c.g, c.b));
      if (p >= 0.76) { float n = 1. - 0.0576 / (p - 0.52); c *= n / p; c = mix(c, vec3(n), 1. - 1. / (0.15 * (p - n) + 1.)); }
      c = clamp(c, 0., 1.);
      return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
    }
    void main() {
      vec4 k = texture2D(tDiffuse, vUv);
      float a = clamp(k.a, 0., 1.);
      vec3 o = a > 0.002 ? show(k.rgb / a) * a : vec3(0.);
      if (uGlow > 0.5) { vec3 g = show(max(texture2D(tGlow, vUv).rgb, 0.)); g *= smoothstep(0.004, 0.05, max(g.r, max(g.g, g.b))); o += g * (1. - o); a = max(a, max(g.r, max(g.g, g.b))); }
      gl_FragColor = vec4(o, a);
    }`,
}

/** The picture under it */
export const ROOM_UNDER = {
  uniforms: { tDiffuse: { value: null as Texture | null }, tRoom: { value: null as Texture | null }, uUnder: { value: new Vector3() } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tRoom; uniform vec3 uUnder; varying vec2 vUv;
    void main() {
      vec4 k = texture2D(tDiffuse, vUv), p = texelFetch(tRoom, ivec2(gl_FragCoord.xy), 0);
      gl_FragColor = vec4(k.rgb + (p.rgb * p.a + uUnder * (1. - p.a)) * (1. - clamp(k.a, 0., 1.)), 1.);
    }`,
}
