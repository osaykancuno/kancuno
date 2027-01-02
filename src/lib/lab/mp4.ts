// A small MP4 writer: one H.264 picture track and one AAC sound track, already encoded, in the order a phone and X like
// (the index first, then the data). No dependencies, no browser: numbers in, bytes out.
export interface Sample { data: Uint8Array; key: boolean; at: number } // at: microseconds, when it is shown
export interface VideoTrack { w: number; h: number; fps: number; config: Uint8Array; samples: Sample[]; matrix?: [primaries: number, transfer: number, matrix: number, full: boolean] }
export interface AudioTrack { rate: number; channels: number; config: Uint8Array; samples: Uint8Array[]; lead: number } // lead: samples of silence the encoder put first

const te = new TextEncoder()
const u8 = (...v: number[]) => Uint8Array.from(v)
const u16 = (...v: number[]) => { const a = new Uint8Array(v.length * 2), d = new DataView(a.buffer); v.forEach((x, i) => d.setUint16(i * 2, x)); return a }
const u32 = (...v: number[]) => { const a = new Uint8Array(v.length * 4), d = new DataView(a.buffer); v.forEach((x, i) => d.setUint32(i * 4, x >>> 0)); return a }
const join = (parts: Uint8Array[]) => { const a = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { a.set(p, at); at += p.length } return a }
const box = (name: string, ...parts: Uint8Array[]) => { const body = join(parts); return join([u32(body.length + 8), te.encode(name), body]) }
const full = (name: string, version: number, flags: number, ...parts: Uint8Array[]) => box(name, u32((version << 24) | flags), ...parts)
const UNIT = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000) // no turning, no scaling
/** equal neighbours told once: [how many, value] */
const runs = (v: number[]) => { const out: number[] = []; for (const x of v) { if (out.length && out[out.length - 1] === x) out[out.length - 2]++; else out.push(1, x) } return out }

export function writeMp4(v: VideoTrack, a: AudioTrack | null): Uint8Array<ArrayBuffer> {
  const scale = v.fps * 1000, step = 1000, ms = Math.round((v.samples.length / v.fps) * 1000)
  const shown = v.samples.map(s => Math.round((s.at / 1e6) * v.fps)), late = shown.map((n, i) => (n - i) * step) // shown after others that come later: only some encoders
  const sizes = (list: number[]) => full('stsz', 0, 0, u32(0, list.length, ...list))
  const offset = (at: number) => full('stco', 0, 0, u32(1, at)) // one run of data for each track
  const track = (id: number, media: number, dur: number, lead: number, head: Uint8Array, size: [number, number], handler: string, name: string, table: Uint8Array) => box('trak',
    full('tkhd', 0, 3, u32(0, 0, id, 0, ms, 0, 0), u16(0, 0, handler === 'soun' ? 0x0100 : 0, 0), UNIT, u32(size[0] * 65536, size[1] * 65536)),
    box('edts', full('elst', 0, 0, u32(1, ms, lead, 0x10000))),
    box('mdia', full('mdhd', 0, 0, u32(0, 0, media, dur), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), te.encode(handler), u32(0, 0, 0), te.encode(name + '\0')),
      box('minf', head, box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table)))
  const colour = v.matrix ? [box('colr', te.encode('nclx'), u16(v.matrix[0], v.matrix[1], v.matrix[2]), u8(v.matrix[3] ? 0x80 : 0))] : []
  const picture = (at: number) => box('stbl',
    full('stsd', 0, 0, u32(1), box('avc1', u8(0, 0, 0, 0, 0, 0), u16(1), new Uint8Array(16), u16(v.w, v.h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(0x18, 0xffff), box('avcC', v.config), ...colour)),
    full('stts', 0, 0, u32(1, v.samples.length, step)),
    ...(late.some(Boolean) ? [(() => { const r = runs(late); return full('ctts', 1, 0, u32(r.length / 2, ...r)) })()] : []),
    full('stss', 0, 0, (() => { const k = v.samples.flatMap((s, i) => (s.key ? [i + 1] : [])); return u32(k.length, ...k) })()),
    full('stsc', 0, 0, u32(1, 1, v.samples.length, 1)), sizes(v.samples.map(s => s.data.length)), offset(at))
  const sound = (at: number, t: AudioTrack) => {
    const tag = (id: number, body: Uint8Array) => join([u8(id, 0x80, 0x80, 0x80, body.length), body])
    const es = tag(3, join([u16(2), u8(0), tag(4, join([u8(0x40, 0x15, 0, 0, 0), u32(192000, 192000), tag(5, t.config)])), tag(6, u8(2))]))
    return box('stbl', full('stsd', 0, 0, u32(1), box('mp4a', u8(0, 0, 0, 0, 0, 0), u16(1), u32(0, 0), u16(t.channels, 16, 0, 0), u32(t.rate * 65536), full('esds', 0, 0, es))),
      full('stts', 0, 0, u32(1, t.samples.length, 1024)), full('stsc', 0, 0, u32(1, 1, t.samples.length, 1)), sizes(t.samples.map(s => s.length)), offset(at))
  }
  const type = box('ftyp', te.encode('isom'), u32(0x200), te.encode('isomiso2avc1mp41'))
  const index = (pic: number, snd: number) => box('moov',
    full('mvhd', 0, 0, u32(0, 0, 1000, ms, 0x10000), u16(0x0100, 0), u32(0, 0), UNIT, new Uint8Array(24), u32(a ? 3 : 2)),
    track(1, scale, v.samples.length * step, 0, full('vmhd', 0, 1, u16(0, 0, 0, 0)), [v.w, v.h], 'vide', 'Picture', picture(pic)),
    ...(a ? [track(2, a.rate, a.samples.length * 1024, a.lead, full('smhd', 0, 0, u16(0, 0)), [0, 0], 'soun', 'Sound', sound(snd, a))] : []))
  // the index says where the data is, and its own length moves the data: written once to measure it, once for good
  const start = type.length + index(0, 0).length + 8, long = v.samples.reduce((n, s) => n + s.data.length, 0)
  const data = [...v.samples.map(s => s.data), ...(a?.samples ?? [])]
  return join([type, index(start, start + long), u32(data.reduce((n, d) => n + d.length, 0) + 8), te.encode('mdat'), ...data])
}
