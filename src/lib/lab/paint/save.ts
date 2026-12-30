// Kanvas keeps the artwork in this browser (IndexedDB): nothing is uploaded. A project file
// (.k1n0art) carries the layers to another device or browser.
import type { SavedDoc } from './engine'

const DB = 'klab-canvas'
const STORE = 'docs'
/** one saved artwork per mode: the free canvas and the K1N0 being painted (K PAINT) */
export type SaveSlot = 'current' | 'kpaint'

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

export async function saveLocal(doc: SavedDoc & { extra?: unknown }, key: SaveSlot = 'current') {
  const db = await open()
  const put = (value: unknown) => new Promise<void>((ok, no) => {
    const t = db.transaction(STORE, 'readwrite')
    t.objectStore(STORE).put(value, key)
    t.oncomplete = () => ok()
    t.onerror = () => no(t.error)
    // a full disk or a private window aborts the transaction without an error event: never wait forever
    t.onabort = () => no(t.error ?? new Error('The drawing could not be saved in this browser.'))
  })
  try {
    await put(doc).catch(async () => {
      // Safari's private windows keep no Blob: the same pictures as plain bytes last until the window is closed
      await put({ ...doc, layers: await Promise.all(doc.layers.map(async l => ({ ...l, png: await l.png.arrayBuffer() }))) })
    })
  } finally {
    db.close()
  }
}

/** null: nothing saved here. It throws when the browser does not answer: that is not an empty canvas, a drawing may be there */
export async function loadLocal(key: SaveSlot = 'current'): Promise<(SavedDoc & { extra?: unknown }) | null> {
  const db = await open()
  try {
    const v = await new Promise<unknown>((ok, no) => {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
      r.onsuccess = () => ok(r.result)
      r.onerror = () => no(r.error)
    })
    const saved = v as SavedDoc | undefined
    if (!Array.isArray(saved?.layers)) return saved ?? null // damaged: the studio says so, and keeps it
    return { ...saved, layers: saved.layers.map(l => ((l.png as unknown) instanceof ArrayBuffer ? { ...l, png: new Blob([l.png], { type: 'image/png' }) } : l)) }
  } finally {
    db.close()
  }
}

// ── Project file: JSON with each layer as a PNG data URL ──────────────────────
const blobToDataUrl = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result))
  r.onerror = () => no(r.error)
  r.readAsDataURL(b)
})

export async function toProjectFile(doc: SavedDoc, extra: unknown): Promise<Blob> {
  const layers = await Promise.all(doc.layers.map(async l => ({ ...l, png: await blobToDataUrl(l.png) })))
  return new Blob([JSON.stringify({ kind: 'k1n0-canvas', ...doc, layers, extra })], { type: 'application/json' })
}

export async function fromProjectFile(file: Blob): Promise<SavedDoc & { extra?: unknown }> {
  if (file.size > 200 * 1024 * 1024) throw new Error('This file is too large for a Kanvas project.')
  let j: { kind?: string; v?: number; w?: number; h?: number; active?: number; layers?: { png?: unknown }[]; extra?: unknown }
  try {
    j = JSON.parse(await file.text())
  } catch {
    throw new Error('This is not a Kanvas project (.k1n0art).')
  }
  if (j.kind !== 'k1n0-canvas' || j.v !== 2 || !Array.isArray(j.layers)) throw new Error('This is not a Kanvas project (.k1n0art).')
  // a crafted file must not freeze the tab: at most the layers Kanvas makes, at most its drawing's size
  if (j.layers.length > 64 || (j.w ?? 0) > 8192 || (j.h ?? 0) > 8192) throw new Error('This project is larger than Kanvas makes.')
  const layers = await Promise.all(j.layers.map(async (l: { png?: unknown }) => {
    if (typeof l.png !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(l.png)) throw new Error('A layer of this project could not be read.')
    const bin = atob(l.png.slice(l.png.indexOf(',') + 1))
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return { ...(l as object), png: new Blob([bytes], { type: 'image/png' }) }
  }))
  return { ...(j as SavedDoc), layers: layers as SavedDoc['layers'], extra: j.extra }
}
