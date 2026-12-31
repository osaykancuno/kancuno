'use client'
// A picture, a GIF or a video made on a phone or a tablet: it is shown first, large, with the way to keep it. A plain
// download puts it in the Files of an iPhone, small and hard to find; from here it goes to Photos, or to any app.
// Every tool comes here by itself, through downloadBlob (export.ts).
import { useEffect, useRef, useState } from 'react'
import { downloadBlob, SAVE_EVENT, type MadeFile } from '@/lib/lab/export'

type Shown = MadeFile & { url: string; kind: 'GIF' | 'video' | 'picture'; share: boolean }

export default function SaveSheet() {
  const [file, setFile] = useState<Shown | null>(null)
  const [apple, setApple] = useState(false)
  const [note, setNote] = useState('')
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    setApple(/^Apple/.test(navigator.vendor))
    const made = (e: Event) => {
      if (typeof HTMLDialogElement === 'undefined') return // an iPhone of before 2022: the plain download
      const { blob, name } = (e as CustomEvent<MadeFile>).detail
      e.preventDefault() // it is ours now: no plain download
      let share = false
      try { share = !!navigator.canShare?.({ files: [new File([blob], name, { type: blob.type })] }) } catch { /* no */ }
      setNote('')
      setFile({ blob, name, share, url: URL.createObjectURL(blob), kind: blob.type === 'image/gif' ? 'GIF' : blob.type.startsWith('video/') ? 'video' : 'picture' })
    }
    window.addEventListener(SAVE_EVENT, made)
    return () => window.removeEventListener(SAVE_EVENT, made)
  }, [])
  useEffect(() => {
    if (!file) return
    const el = box.current
    if (el && !el.open) el.showModal()
    return () => URL.revokeObjectURL(file.url)
  }, [file])
  if (!file) return null
  const close = () => { box.current?.close(); setFile(null) }
  const share = async () => {
    try { await navigator.share({ files: [new File([file.blob], file.name, { type: file.blob.type })] }) } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setNote('This browser did not open the sharing window. Use Download.')
    }
  }
  const down = () => { downloadBlob(file.blob, file.name, true); setNote(!file.share ? `Look in your downloads. If it is not there, ${file.kind === 'video' ? 'open this page in Safari or Chrome' : 'touch and hold the picture'}.` : apple ? 'Saved in the Files app, under Downloads.' : 'Saved in your downloads.') }
  const first = apple && file.share // an iPhone keeps pictures through this window; Android puts a download in the gallery
  return (
    <dialog ref={box} className="lab-save" aria-label={`Your ${file.kind} is ready`} onCancel={e => { e.preventDefault(); close() }}>
      <div className="lab-save__pic">
        {file.kind === 'video'
          ? <video src={file.url} autoPlay loop muted playsInline controls aria-label="Your video" />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={file.url} alt={`Your ${file.kind}`} />}
      </div>
      <div className="lab-save__do">
        <p className="lab-save__title">Your {file.kind} is ready</p>
        {first && <button type="button" className="lab-btn lab-btn--primary" onClick={() => void share()}>Save to Photos</button>}
        {!first && <button type="button" className="lab-btn lab-btn--primary" onClick={down}>Download</button>}
        <div className="lab-save__row">
          {file.share && !first && <button type="button" className="lab-btn" onClick={() => void share()}>Share</button>}
          {first && <button type="button" className="lab-btn" onClick={down}>Download</button>}
          <button type="button" className="lab-btn" onClick={close}>Close</button>
        </div>
        <p className="lab-save__note" role="status">{note || (first ? `In the next window choose Save ${file.kind === 'video' ? 'Video' : 'Image'}, or an app to send it to.` : `${(file.blob.size / 1e6).toFixed(1)} MB${file.share ? '. Share sends it straight to an app.' : ''}`)}</p>
      </div>
    </dialog>
  )
}
