// The 3D piece of update 5 as the site shows it until update 6 is on-chain: the contract's page, with what update 6
// puts right already in it. The middle of the X does not flicker (its two bars were at the same height), and Mosaic
// keeps the shape of K1N0 (viewer3.js). k1n0-viewer.ts itself stays the contract's, byte for byte.
import { VIEWER_HEAD, VIEWER_TAIL } from './k1n0-viewer'

/** [what the contract's page says, what the site's says]: each is there exactly once (scripts/engine-check.cjs) */
export const CHANGES: [string, string][] = [
  ['for(const t of[M,-M])w(0,.35,', 'for(const t of[M,-M])w(0,t>0?.3494:.35,'],
  ['20/(n-o),0]})(z,a/r,.1,100)', '200/(n-o),0]})(z,a/r,1,100)'], // the nearest point drawn: ten times finer depths
  ['m8=step(vec3(.8),abs(vl))', 'm8=step(vec3(.82),abs(vl))'],
  ['if(F==14.)lit=mix(lit,vec3(1.,.96,.86),.85*max(step(fract(g.x/2.5),.14),step(fract(g.y/2.5),.14)));',
    'if(F==14.){vec3 H=X?vec3(1.81,.31,.5):vec3(.5,.4,.5),a=abs(vl),w=step(H-a*H,vec3(.05)),q=step(vec3(.43),abs(fract((vl*.5+.5)*floor(H*10.+.5))-.5))*step(a,vec3(.97));if(w.x+w.y+w.z>1.5||q.x+q.y+q.z>0.)lit=dot(k,vec3(.21,.72,.07))<.2?lit+.14:lit*sqrt(max(lit,0.))*.62;}'],
]
const TAIL = CHANGES.reduce((page, [was, is]) => page.replace(was, () => is), VIEWER_TAIL)
export const viewerNow = (dataHex: string) => VIEWER_HEAD + dataHex.replace(/^0x/, '').toLowerCase() + TAIL
