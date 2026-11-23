// The downloadable base files of the K framework, generated from the same geometry as the tools.
import { BRAND } from './base'
import { defaultDesign, makeDesign, presetGrid, type KDesign } from './design'
import { renderSvg } from './render'

export const wireframeDesign = (): KDesign =>
  makeDesign({
    name: 'K1N0 wireframe',
    bg: { visible: false },
    body: { line: true, fill: { kind: 'solid', a: BRAND.ink } },
    head: { line: true, cubes: Array(7).fill(BRAND.ink) },
  })

export const BASE_FILES = [
  { id: 'svg', label: 'Base K1N0', ext: 'SVG', file: 'k1n0-base.svg', type: 'image/svg+xml', note: 'The flat K1N0, vector, 1024 px. CC0.' },
  { id: 'wire', label: 'Wireframe', ext: 'SVG', file: 'k1n0-wireframe.svg', type: 'image/svg+xml', note: 'Outlines only, transparent.' },
  { id: 'grid', label: 'Pixel grid', ext: 'JSON', file: 'k1n0-pixel-grid-32.json', type: 'application/json', note: 'K1N0 on a 32×32 grid.' },
  { id: 'design', label: 'Starter design', ext: 'JSON', file: 'k1n0-starter.k.json', type: 'application/json', note: 'Load it in any tool of THE K.LAB.' },
] as const

export type BaseFileId = (typeof BASE_FILES)[number]['id']

export function baseFile(id: BaseFileId): string {
  switch (id) {
    case 'svg': return renderSvg(defaultDesign(), { size: 1024, uid: 'k' })
    case 'wire': return renderSvg(wireframeDesign(), { size: 1024, uid: 'k' })
    case 'grid': return JSON.stringify({ size: 32, cells: presetGrid(32) })
    case 'design': return JSON.stringify(defaultDesign(), null, 2)
  }
}
