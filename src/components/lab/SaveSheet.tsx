'use client'
// A picture, a GIF or a video made in a tool, on its way out. On a phone or a tablet it is shown first, large, with the way
// to keep it: a plain download puts it in the Files of an iPhone, small and hard to find; from here it goes to Photos, or to
// any app. On a computer it is already in the downloads: a small note offers to post it, with its words and its link ready.
// Every tool comes here by itself, through downloadBlob (export.ts).
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { downloadBlob, SAVE_EVENT, SAVED_EVENT, type MadeFile } from '@/lib/lab/export'
import { postUrl, REMIX_EVENT, shareOf } from '@/lib/lab/share'
import { useLab } from '@/lib/lab/store'

type Kind = 'GIF' | 'video' | 'picture'
type Shown = MadeFile & { url: string; kind: Kind; share: boolean }
const kindOf = (b: Blob): Kind => (b.type === 'image/gif' ? 'GIF' : b.type.startsWith('video/') ? 'video' : 'picture')

/** the picture ready to be pasted in a post: a PNG (nothing else can be copied) that X takes, under 5 MB */
async function toCopy(b: Blob): Promise<Blob> {
  if (b.type === 'image/png' && b.size < 4.5e6) return b
  const p = await createImageBitmap(b), k = Math.min(1, 1600 / Math.max(p.width, p.height)), c = document.createElement('canvas')
  c.width = Math.round(p.width * k)
  c.height = Math.round(p.height * k)
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(p, 0, 0, c.width, c.height)
  p.close()
  return new Promise((ok, no) => c.toBlob(x => (x ? ok(x) : no(new Error('No picture'))), 'image/png'))
}
const canCopy = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
const copyPicture = async (b: Blob) => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toCopy(b) })]); return true } catch { return false } }

const XMark = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>

export default function SaveSheet() {
  const { design } = useLab()
  const path = usePathname()
  const [file, setFile] = useState<Shown | null>(null)
  const [saved, setSaved] = useState<(MadeFile & { kind: Kind }) | null>(null)
  const [remixed, setRemixed] = useState(false)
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
      setFile({ blob, name, share, url: URL.createObjectURL(blob), kind: kindOf(blob) })
    }
    const gone = (e: Event) => { const { blob, name } = (e as CustomEvent<MadeFile>).detail; setNote(''); setRemixed(false); setSaved({ blob, name, kind: kindOf(blob) }) }
    const remix = () => setRemixed(true)
    window.addEventListener(SAVE_EVENT, made)
    window.addEventListener(SAVED_EVENT, gone)
    window.addEventListener(REMIX_EVENT, remix)
    return () => { window.removeEventListener(SAVE_EVENT, made); window.removeEventListener(SAVED_EVENT, gone); window.removeEventListener(REMIX_EVENT, remix) }
  }, [])
  useEffect(() => {
    if (!file) return
    const el = box.current
    if (el && !el.open) el.showModal()
    return () => URL.revokeObjectURL(file.url)
  }, [file])
  const first = useRef(path)
  useEffect(() => { if (first.current !== path) { first.current = path; setSaved(null); setRemixed(false) } }, [path]) // another tool: the note stays behind

  const words = () => shareOf(design, location.pathname, location.search)
  const copyLink = async () => { try { await navigator.clipboard.writeText(words().url); setNote('Link copied.') } catch { setNote('The link could not be copied here.') } }

  if (!file) return (
    <div role="status" className="lab-told-at">
      {(saved || remixed) && (
        <div className="lab-told">
          <button type="button" className="lab-told__x" aria-label="Close" onClick={() => { setSaved(null); setRemixed(false) }}>×</button>
          {saved ? (
            <>
              <p><strong>Your {saved.kind} is saved.</strong> {note || (saved.kind === 'picture' && canCopy() ? 'Post it: the words and the link are ready. Your picture is copied as you press: paste it in the post.' : 'Post it: the words and the link are ready. Add the file from your downloads.')}</p>
              <div className="lab-row">
                <button type="button" className="lab-btn lab-btn--sm lab-btn--primary share-x" onClick={async () => {
                  const to = postUrl(words())
                  if (saved.kind === 'picture' && canCopy() && !(await copyPicture(saved.blob))) setNote('Add the file from your downloads to the post.')
                  window.open(to, '_blank', 'noopener,noreferrer')
                }}><XMark />Post on X<span className="lab-sr"> (opens in a new tab)</span></button>
                {saved.kind === 'picture' && canCopy() && <button type="button" className="lab-btn lab-btn--sm" onClick={async () => setNote((await copyPicture(saved.blob)) ? 'Picture copied: paste it anywhere.' : 'The picture could not be copied here.')}>Copy picture</button>}
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => void copyLink()}>Copy link</button>
              </div>
            </>
          ) : <p><strong>This K1N0 came with the link.</strong> Change anything and make it yours: it is CC0. Undo brings back the one you had.</p>}
        </div>
      )}
    </div>
  )
  const close = () => { box.current?.close(); setFile(null) }
  const share = async (told: boolean) => {
    const s = words()
    try { await navigator.share({ files: [new File([file.blob], file.name, { type: file.blob.type })], ...(told ? { text: `${s.text} ${s.url}` } : {}) }) } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setNote('This browser did not open the sharing window. Use Download.')
    }
  }
  const down = () => { downloadBlob(file.blob, file.name, true); setNote(!file.share ? `Look in your downloads. If it is not there, ${file.kind === 'video' ? 'open this page in Safari or Chrome' : 'touch and hold the picture'}.` : apple ? 'Saved in the Files app, under Downloads.' : 'Saved in your downloads.') }
  const photos = apple && file.share // an iPhone keeps pictures through this window; Android puts a download in the gallery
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
        {photos && <button type="button" className="lab-btn lab-btn--primary" onClick={() => void share(false)}>Save to Photos</button>}
        {!photos && <button type="button" className="lab-btn lab-btn--primary" onClick={down}>Download</button>}
        <div className="lab-save__row">
          {file.share
            ? <button type="button" className="lab-btn" onClick={() => void share(true)}>Share</button>
            : <a className="lab-btn share-x" target="_blank" rel="noopener noreferrer" href={postUrl(words())}><XMark />Post<span className="lab-sr"> on X (opens in a new tab)</span></a>}
          {photos && <button type="button" className="lab-btn" onClick={down}>Download</button>}
          <button type="button" className="lab-btn" onClick={close}>Close</button>
        </div>
        <p className="lab-save__note" role="status">{note || (photos ? `In the next window choose Save ${file.kind === 'video' ? 'Video' : 'Image'}. Share sends it to an app, with its words and its link.` : `${(file.blob.size / 1e6).toFixed(1)} MB${file.share ? '. Share sends it straight to an app, with its words and its link.' : ''}`)}</p>
      </div>
    </dialog>
  )
}
