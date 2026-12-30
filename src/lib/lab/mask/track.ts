// Where the face is, found on this device: MediaPipe's face model, served by this site (scripts/mask-files.mjs).
// No picture and no measure of a face ever leaves the page, and nothing of it is kept.
import type { FaceLandmarker } from '@mediapipe/tasks-vision'

const FILES = '/klab/mask/v/1.2.3/' // the package's version (scripts/mask-files.mjs checks it)
let ready: Promise<FaceLandmarker> | null = null
/** Loads the model once (about 7 MB the first time, then from the browser's own store) */
let tries = 0 // some browsers remember an import that failed: the next try asks with another address
export function loadTracker(): Promise<FaceLandmarker> {
  return (ready ??= (async () => {
    const { FaceLandmarker } = await import(/* webpackIgnore: true */ `${location.origin}${FILES}vision.mjs${tries ? `?r=${tries}` : ''}`) as typeof import('@mediapipe/tasks-vision')
    return FaceLandmarker.createFromOptions({ wasmLoaderPath: FILES + 'vision_wasm_internal.js', wasmBinaryPath: FILES + 'vision_wasm_internal.wasm' }, {
      // the processor, not the graphics chip: the same everywhere, iPhone included, and the chip is busy drawing
      baseOptions: { modelAssetPath: '/klab/mask/face_landmarker.task', delegate: 'CPU' },
      runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true,
    })
  })().catch(e => { ready = null; tries++; throw e }))
}

// The face is looked for in a small copy of the picture: as exact, and several times quicker on a phone
const SIDE = 400
let small: HTMLCanvasElement | null = null
let clock = 0
/** True when the last picture looked at is black all over: a covered camera, or one the phone keeps switched off */
export function isBlack(): boolean {
  if (!small) return false
  const { data } = small.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, small.width, small.height)
  let top = 0
  for (let i = 0; i < data.length; i += 4 * 97) top = Math.max(top, data[i], data[i + 1], data[i + 2])
  return top < 14
}
/** The face's place as a matrix (4x4, by columns, centimetres, seen by a camera of 63°), or null without a face */
export function findFace(t: FaceLandmarker, source: HTMLVideoElement | HTMLCanvasElement): number[] | null {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width, h = source instanceof HTMLVideoElement ? source.videoHeight : source.height
  if (!w || !h) return null
  const k = Math.min(1, SIDE / Math.min(w, h)), c = (small ??= document.createElement('canvas')), cw = Math.round(w * k), ch = Math.round(h * k)
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch }
  c.getContext('2d', { willReadFrequently: true })!.drawImage(source, 0, 0, cw, ch)
  clock = Math.max(clock + 1, performance.now()) // it wants a time that always grows
  return t.detectForVideo(c, clock).facialTransformationMatrixes?.[0]?.data ?? null
}
