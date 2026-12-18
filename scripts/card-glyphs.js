// Makes src/lib/lab/card-glyphs.json, the letters of the share card (src/lib/lab/card.ts), from the two
// fonts of the site (Archivo and JetBrains Mono, both under the SIL Open Font License). It needs a browser:
// open a page of the Lab, run this in its console, and save what it returns. Only needed again if the fonts change.
(async () => {
  const css = getComputedStyle(document.body)
  const fam = v => getComputedStyle(document.documentElement).getPropertyValue(v) || css.getPropertyValue(v)
  const CHARS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 -_.\'!#']
  const SIZE = 96, LINE = 124, PAD = 18, WIDTH = 2000
  const fonts = { display: { f: fam('--font-archivo'), w: 900, s: 'expanded' }, mono: { f: fam('--font-jbmono'), w: 700, s: 'normal' } }
  const cv = document.createElement('canvas'), g = cv.getContext('2d')
  const use = o => { g.font = `${o.w} ${SIZE}px ${o.f}`; g.fontStretch = o.s; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff' }
  for (const o of Object.values(fonts)) await document.fonts.load(`${o.w} ${SIZE}px ${o.f}`, 'K1N0')
  const place = draw => {
    const out = {}
    let x = 0, y = 0
    for (const [name, o] of Object.entries(fonts)) {
      use(o); out[name] = {}
      for (const c of CHARS) {
        const adv = g.measureText(c).width, w = Math.ceil(adv) + PAD * 2
        if (x + w > WIDTH) { x = 0; y += LINE }
        if (draw) g.fillText(c, x + PAD, y + 98)
        out[name][c] = [x, y, w, Math.round(adv * 100) / 100]
        x += w
      }
    }
    return { out, height: y + LINE }
  }
  cv.width = WIDTH; cv.height = 10
  const { height } = place(false)
  cv.height = height
  const { out } = place(true)
  return JSON.stringify({ png: cv.toDataURL('image/png').split(',')[1], width: WIDTH, height, line: LINE, pad: PAD, ...out })
})()
