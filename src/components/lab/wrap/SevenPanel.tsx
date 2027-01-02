'use client'
// Image Wrap, Five and Words: the blocks as they stand (two, three, two, and the X under them). A word goes on each of the
// seven; a picture on the four black ones and on the X: the three colours of K1N0 are shown, and stay.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { HEAD } from '@/lib/lab/base'
import { IMAGE_ACCEPT, importSmall, loadImage } from '@/lib/lab/image'
import { cleanWord, FRAME, PIC_PLACES, readsOn, SEVEN_FONTS, sevenDefault, WORD_MAX, type Frame, type KSeven } from '@/lib/lab/seven'
import { useLab } from '@/lib/lab/store'
import { ColorPick, Range, Section, Seg } from '../controls'

const NAMES = ['Back left', 'Back right', 'Middle left', 'Centre', 'Middle right', 'Front left', 'Front right']
const HINTS = ['seven', 'blocks', 'one', 'X', 'no', 'owner', 'K1N0']
/** the columns of each block in the two-three-two of the head (six half columns) */
const COLUMN = ['2 / 4', '4 / 6', '1 / 3', '3 / 5', '5 / 7', '2 / 4', '4 / 6']
const place = (i: number | 'x') => (i === 'x' ? { gridColumn: '3 / 5', gridRow: 4 } : { gridColumn: COLUMN[i], gridRow: HEAD[i].row + 1 })
const nameOf = (n: number) => { const p = PIC_PLACES[n]; return p === 'x' ? 'The X' : NAMES[p] }

export default function SevenPanel({ kind, take, busy, at, onAt: setAt }: { kind: 'pics' | 'words'; at: number; onAt: (i: number) => void; take: RefObject<((files: File[]) => void) | null>; busy: boolean }) {
  const { design: d, set } = useLab()
  const s = d.seven ?? sevenDefault()
  const [reading, setReading] = useState('')
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const many = useRef(true) // the files go to the empty blocks, or the one file to this block
  const here = useRef(true) // pictures read after the visitor went to another side are kept, and do not bring this one back
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const patch = (fn: (x: KSeven) => void, key?: string) =>
    set(x => { const n = x.seven ? { ...x.seven, pics: x.seven.pics.slice(), frames: x.seven.frames.map(f => ({ ...f })), words: x.seven.words.slice() } : sevenDefault(); fn(n); if (!here.current) return { ...x, seven: n }; n.on = kind; return { ...x, form: 'vector', view: '3d', seven: n } }, key)
  const block = (i: number | 'x') => (i === 'x' ? d.body.fill.a : d.head.useFill ? d.head.fill.a : d.head.cubes[i])

  const fill = async (files: File[], first: number | null) => {
    if (reading) return
    setError('')
    setDone('')
    const empty = s.pics.map((p, i) => (p ? -1 : i)).filter(i => i >= 0)
    // one chosen for this block; or as many as there are, in the empty places first, then over the others from the start
    const spots = first !== null ? [first] : [...empty, ...Array.from({ length: 5 }, (_, i) => i).filter(i => !empty.includes(i))]
    const list = files.slice(0, spots.length), got: [number, string][] = [], bad: string[] = []
    for (let i = 0; i < list.length; i++) {
      setReading(`Reading ${i + 1} of ${list.length}…`)
      try { const src = await importSmall(list[i]); await loadImage(src); got.push([spots[got.length], src]) } catch (e) { bad.push(`${list[i].name}: ${e instanceof Error ? e.message : 'not read'}`) }
    }
    if (got.length) patch(x => { for (const [i, src] of got) { x.pics[i] = src; x.frames[i] = { ...FRAME } } })
    setReading('')
    if (got.length) setDone(got.length === 1 ? `${nameOf(got[0][0])}: picture added.` : `${got.length} pictures added.`)
    if (bad.length) setError(bad[0] + (bad.length > 1 ? ` And ${bad.length - 1} more.` : ''))
    else if (files.length > list.length) setError(`Five places, five pictures: the first ${list.length} were used.`)
  }
  const fillRef = useRef(fill)
  fillRef.current = fill
  useEffect(() => {
    if (kind !== 'pics') return
    take.current = files => void fillRef.current(files, null)
    return () => { take.current = null }
  }, [kind, take])

  const wait = busy || !!reading
  const open = (several: boolean) => { if (wait || !file.current) return; many.current = several; file.current.multiple = several; file.current.click() }
  const swap = (to: number) => { if (!s.pics[at] || to < 0 || to > 4) return; patch(x => { [x.pics[at], x.pics[to]] = [x.pics[to], x.pics[at]]; [x.frames[at], x.frames[to]] = [x.frames[to], x.frames[at]] }); setAt(to) }

  if (kind === 'words') return (
    <>
      <Section title="Seven words" aside={<button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-disabled={!s.words.some(Boolean) || undefined} onClick={() => { if (s.words.some(Boolean)) patch(x => { x.words = x.words.map(() => '') }) }}>Clear</button>}>
        <div className="iw-seven">
          {s.words.map((w, i) => (
            <label key={i} style={place(i)} className="iw-word">
              <span className="lab-sr">{NAMES[i]}</span>
              <input type="text" className="lab-input" value={w} maxLength={WORD_MAX} placeholder={HINTS[i]} autoComplete="off" spellCheck={false} enterKeyHint="next"
                style={{ borderBottomColor: block(i) }}
                onChange={e => { const v = cleanWord(e.target.value); patch(x => { x.words[i] = v }, `word-${i}`) }} />
            </label>
          ))}
        </div>
        <Seg label="Letters" value={s.font} options={SEVEN_FONTS} onChange={font => patch(x => { x.font = font })} />
        <Seg label="Ink" value={s.ink ? 'one' : 'auto'} options={[{ value: 'auto', label: 'What reads best' }, { value: 'one', label: 'One colour' }]} onChange={v => patch(x => { x.ink = v === 'one' ? readsOn(block(0)) : '' })} />
        {s.ink && <ColorPick label="Colour" value={s.ink} onChange={c => patch(x => { x.ink = c }, 'word-ink')} />}
        <p className="lab-note">A word, a few letters, a sign: up to {WORD_MAX} on each block. With spaces it breaks into lines. Written by hand? Photograph your words and use Five.</p>
      </Section>
    </>
  )

  const has = s.pics[at], f = s.frames[at]
  const frame = (o: Partial<Frame>) => patch(x => { x.frames[at] = { ...x.frames[at], ...o } }, `frame-${at}`)
  return (
    <Section title="Five pictures" aside={<button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-disabled={!s.pics.some(Boolean) || busy || undefined} onClick={() => { if (s.pics.some(Boolean) && !busy) patch(x => { x.pics = x.pics.map(() => null) }) }}>Clear</button>}>
      <button type="button" className="lab-btn lab-btn--primary" aria-disabled={wait || undefined} onClick={() => open(true)}>Choose up to five</button>
      <div className="iw-seven" role="group" aria-label="Where the pictures go: four blocks and the X">
        {[3, 5, 6].map(i => <span key={`c${i}`} className="iw-slot iw-slot--colour" style={{ ...place(i), background: block(i) }} aria-hidden="true" />)}
        {s.pics.map((p, i) => (
          <button key={i} type="button" className="iw-slot" aria-pressed={at === i} aria-label={`${nameOf(i)}: ${p ? 'has a picture' : 'empty'}`}
            style={{ ...place(PIC_PLACES[i]), background: block(PIC_PLACES[i]), color: readsOn(block(PIC_PLACES[i])) }}
            onClick={() => { const same = at === i; setAt(i); if (!p && (same || !s.pics.some(Boolean))) open(false) }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p ? <img src={p} alt="" style={{ transform: `translate(${s.frames[i].x * 50}%, ${s.frames[i].y * 50}%) scale(${s.frames[i].zoom})` }} /> : <span aria-hidden="true">{i === 4 ? 'X' : '+'}</span>}
          </button>
        ))}
      </div>
      <div className="lab-row">
        <span className="lab-label">{nameOf(at)}</span>
        <button type="button" className="lab-btn lab-btn--sm" aria-disabled={wait || undefined} onClick={() => open(false)}>{has ? 'Replace' : 'Choose'}</button>
        <button type="button" className="lab-btn lab-btn--sm" aria-label="Move it to the place before" aria-disabled={!has || at === 0 || undefined} onClick={() => swap(at - 1)}>←</button>
        <button type="button" className="lab-btn lab-btn--sm" aria-label="Move it to the place after" aria-disabled={!has || at === 4 || undefined} onClick={() => swap(at + 1)}>→</button>
        <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-disabled={!has || undefined} onClick={() => { if (has) patch(x => { x.pics[at] = null }) }}>Remove</button>
      </div>
      {has && (
        <>
          <Range label="Zoom" min={0.3} max={5} step={0.01} value={f.zoom} format={v => `${Math.round(v * 100)}%`} onChange={zoom => frame({ zoom })} />
          <Range label="Move ←→" min={-1.5} max={1.5} step={0.01} value={f.x} format={v => v.toFixed(2)} onChange={x => frame({ x })} />
          <Range label="Move ↑↓" min={-1.5} max={1.5} step={0.01} value={f.y} format={v => v.toFixed(2)} onChange={y => frame({ y })} />
        </>
      )}
      <p className="lab-status" role="status">{reading || done}</p>
      {error && <p className="lab-error" role="alert">{error}</p>}
      <p className="lab-note">A series, a contact sheet, five moments of one day. Four go on the black blocks, one across the X; the three colours of K1N0 stay. Choose a place, then drag and size its picture on K1N0, or here; Fit puts it back. A place left empty stays as it is. They stay in this browser.</p>
      <input ref={file} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void fill(files, many.current ? null : at) }} />
    </Section>
  )
}
