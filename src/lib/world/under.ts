import type { Material, Mesh } from 'three'

/** The two bars of the X are level, so where they cross their tops are one surface, and the graphics card showed now
 *  one, now the other: the middle of the X flickered as soon as the two were lit or patterned differently. The first
 *  bar is drawn as if a hair further away: the second one always shows. Nothing moves: a bar put lower leaves a line
 *  across the X. (The NFT's own piece, contracts/viewer/viewer3.js, and KULTURA's pen do the same.) */
export function under(bar: Mesh) {
  const set = (m: Material, on: boolean) => { m.polygonOffset = on; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = 16 }
  bar.onBeforeRender = (_r, _s, _c, _g, m) => set(m, true) // the material may be shared with the other bar
  bar.onAfterRender = (_r, _s, _c, _g, m) => set(m, false)
}
