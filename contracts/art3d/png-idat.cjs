// K PAINT's image, for tests and scripts: the PNG IDAT chunk KLabPaint keeps, made from the rows
// KLabPaintArt.imageFor gives (the site makes the same with src/lib/lab/paint/image.ts).
const zlib = require('zlib')
const hex = b => '0x' + Buffer.from(b).toString('hex')
/** the IDAT chunk (length, "IDAT", zlib data, CRC) of rows given as 0x-hex or bytes */
const idat = rows => {
  const d = zlib.deflateSync(typeof rows === 'string' ? Buffer.from(rows.replace(/^0x/, ''), 'hex') : Buffer.from(rows))
  const b = Buffer.alloc(12 + d.length)
  b.writeUInt32BE(d.length, 0)
  b.write('IDAT', 4, 'latin1')
  d.copy(b, 8)
  b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)), 8 + d.length)
  return hex(b)
}
/** an IDAT-shaped chunk of exactly n bytes (for sizes and limits; its data draws nothing) */
const chunkOfSize = n => {
  const b = Buffer.alloc(n)
  b.writeUInt32BE(n - 12, 0)
  b.write('IDAT', 4, 'latin1')
  return hex(b)
}
module.exports = { idat, chunkOfSize }
