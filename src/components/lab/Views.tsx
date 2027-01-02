'use client'
// Three ways to see K1N0 and how near it is, as buttons: for who cannot drag, and for a view that is the same every time
import { camEq, type Cam } from '@/lib/lab/orbit'
import { roomOf } from '@/lib/lab/design'
import { useLab } from '@/lib/lab/store'
import { Range } from './controls'

const VIEWS: { label: string; cam: Omit<Cam, 'zoom'> }[] = [
  { label: 'From above', cam: { yaw: 0, pitch: 74 } }, { label: 'Three quarters', cam: { yaw: -30, pitch: 46 } }, { label: 'Low', cam: { yaw: 18, pitch: 26 } },
]

export default function Views({ zoom = true }: { zoom?: boolean }) {
  const { design: d, set } = useLab()
  return (
    <>
      <div className="lab-row">
        <span className="lab-label">Seen</span>
        <div className="lab-seg" role="group" aria-label="How K1N0 is seen">
          {VIEWS.map(v => <button key={v.label} type="button" aria-pressed={camEq({ ...d.cam, zoom: 1 }, { ...v.cam, zoom: 1 })} onClick={() => set(x => ({ ...x, cam: { ...x.cam, ...v.cam } }))}>{v.label}</button>)}
        </div>
      </div>
      {zoom && !roomOf(d) && <Range label="Nearer" min={0.6} max={1.9} step={0.05} value={d.cam.zoom} format={v => `${v.toFixed(2)}×`} onChange={z => set(x => ({ ...x, cam: { ...x.cam, zoom: z } }), 'cam-zoom')} />}
    </>
  )
}
