// Image Wrap: the files as they were given, kept in this browser (IndexedDB, never uploaded). The design carries a light
// copy of a picture (image.ts); the file itself is here, so a photograph leaves as large as it came, also after a reload.
const DB = 'klab-files'
const STORE = 'files'
export type Slot = 'photo' | 'clip'
interface Kept { of: string; file: Blob | ArrayBuffer; type: string }

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
    r.onblocked = () => no(new Error('The storage of this browser is busy.'))
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction(STORE, mode)
      const r = fn(t.objectStore(STORE))
      t.oncomplete = () => ok(r.result)
      t.onerror = () => no(t.error)
      t.onabort = () => no(t.error ?? new Error('Not saved in this browser.')) // a full disk, a private window
    })
  } finally {
    db.close()
  }
}

/** Keeps one file for each slot (the last one). `of` says which picture of the design it belongs to. */
export async function keep(slot: Slot, of: string, file: Blob): Promise<void> {
  try {
    await run('readwrite', s => s.put({ of, file, type: file.type } satisfies Kept, slot))
  } catch {
    // Safari's private windows keep no Blob, but they keep its bytes
    await run('readwrite', s => s.put({ of, file: new ArrayBuffer(0), type: '' } satisfies Kept, slot)).catch(() => undefined)
    const bytes = await file.arrayBuffer()
    await run('readwrite', s => s.put({ of, file: bytes, type: file.type } satisfies Kept, slot))
  }
}

/** The file of that picture, or null: another one took its place, or this browser keeps nothing */
export async function kept(slot: Slot, of: string): Promise<Blob | null> {
  try {
    const v = (await run('readonly', s => s.get(slot))) as Kept | undefined
    if (!v || v.of !== of) return null
    const b = v.file instanceof Blob ? v.file : new Blob([v.file], { type: v.type })
    return b.size ? b : null
  } catch {
    return null
  }
}

export const forget = (slot: Slot): Promise<unknown> => run('readwrite', s => s.delete(slot)).catch(() => undefined)
