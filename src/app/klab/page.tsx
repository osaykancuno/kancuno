import Link from 'next/link'
import { Zt } from '@/components/lab/Zt'
import { BaseDownloads, SampleWall } from '@/components/lab/LabLanding'
import LabStage from '@/components/lab/LabStage'
import { KThumb } from '@/components/lab/KArt'
import { defaultDesign } from '@/lib/lab/design'
import { FIRST_REVEAL, K1N0, MAX_SUPPLY, MINT_PRICE_ETH, NAMES, PASS_SUPPLY } from '@/lib/lab/onchain'
import { MintSoon } from '@/components/lab/MintSoon'
import { COLLECTION_URL, ONCHAIN, PASS } from '@/lib/lab/chain'
import { KULTURA } from '@/lib/kultura/open'
import { SHORT } from '@/lib/lab/manifesto'
import { LAB_NEXT, LAB_TOOLS } from '@/lib/lab/tools'
import LandingFx from '@/components/lab/LandingFx'
import Fold from '@/components/lab/Fold'
import BlockTitle from '@/components/lab/BlockTitle'
import './manifesto/manifesto.css'
import './landing.css'

const HERO_LINES = ['One symbol.', 'Infinite variations.']
const BAND = ['One symbol', 'Infinite variations', 'CC0', 'No wallet needed', 'Ten tools', 'Make it yours']
const TOOLS = LAB_TOOLS
const NEXT = LAB_NEXT

// phase = where K1N0 stands on its way from sketch to chain while the row is hovered (stage.ts)
const LAB_ROW = { layer: 'Off-chain', phase: '0.15', role: 'The Lab', text: 'Create and experiment. Open to everyone, no wallet, no gas. Every tool and every export.' }
const MODEL = !ONCHAIN.open ? [LAB_ROW, { layer: 'On-chain', phase: '0.9', role: 'Coming soon', text: 'Still in the dark, on purpose.' }] : [
  LAB_ROW,
  { layer: 'Bridge', phase: '0.5', role: 'Reveal this K1N0', text: 'An optional button on every creation: a K1N0 Pass turns the design into a K1N0. Nothing changes if you never press it.' },
  { layer: 'On-chain', phase: '0.9', role: 'K1N0', text: `Your K1N0 in 3D on Ethereum, four colours that are yours alone, and a look you keep changing. ${PASS_SUPPLY.toLocaleString('en')} to reveal.` },
]

const PROCESS = [
  { n: '01', name: 'Origin', src: '/klab/process/origin.webp', alt: 'Pencil sheet: K1N0 laid out on its grid, one block extruded, the head stacked in steps' },
  { n: '02', name: 'Orthographic', src: '/klab/process/orthographic.webp', alt: 'Pencil sheet: K1N0 seen from above, the front and the side, with its measures' },
  { n: '03', name: 'Exploded', src: '/klab/process/exploded.webp', alt: 'Pencil sheet: K1N0 taken apart, the X, the black blocks and the three coloured blocks lifted from their places' },
]

const ANATOMY = [
  { n: '01', name: 'Head', text: 'Seven blocks in three steps: two, three, two. The front row sits highest.' },
  { n: '02', name: 'Body', text: 'The X: two bars crossing under the head.' },
  { n: '03', name: 'Field', text: 'The floor K1N0 stands on. Any colour, gradient or pattern.' },
  { n: '04', name: 'Light', text: 'One soft key light from the top left.' },
]

export default function LabHome() {
  return (
    <div className="kl">
      {/* One 3D world behind every section: each <section data-stage> is a station of it */}
      <LabStage />
      <LandingFx />

      {/* ── Hero ── */}
      <section className="kl-st kl-st--l kl-hero" data-stage="hero" aria-labelledby="kl-title">
        <div className="kl-hero__copy">
          <p className="lab-label kl-eyebrow">THE K.LAB · open to everyone · CC0</p>
          <BlockTitle id="kl-title" className="kl-hero__title" lines={HERO_LINES} />
          <p className="kl-lead">
            <Zt>K1N0 is an open character: seven blocks, one X, no owner.</Zt>
            <br />Take it, remix it, animate it and make it yours, with tools that run in the browser.
            <br />CC0, no wallet needed.{ONCHAIN.open && ' Make yours on-chain with a K1N0 Pass, only if you want.'}
          </p>
          <div className="kl-cta">
            <Link href="/editor" className="lab-btn lab-btn--primary">Enter the Lab <span aria-hidden="true">→</span></Link>
            <a href="#framework" className="lab-btn lab-btn--ghost">Get the base files</a>
          </div>
          <p className="kl-prompt lab-label" aria-hidden="true">&gt; Culture belongs to the people who create it_</p>
        </div>
        <p className="kl-hint"><Zt>{`Around it, ${ONCHAIN.open ? `${MAX_SUPPLY.toLocaleString('en')} K1N0, each with colours of its own` : 'a crowd of K1N0'}. Move your pointer over the field.`}</Zt></p>
        <a href="#manifesto" className="kl-down lab-label">Scroll into the Lab <span aria-hidden="true">↓</span></a>
      </section>

      {/* the band: words of the Lab running with the scroll */}
      <div className="kl-band" aria-hidden="true">
        <div className="kl-band__track">
          {[0, 1, 2].map(k => (
            <span key={k} className="kl-band__run">
              {BAND.map(w => <span key={w}><i className="kl-band__dot" />{w}</span>)}
            </span>
          ))}
        </div>
      </div>

      {/* ── Manifesto (short) ── */}
      <section className="kl-st kl-st--r" data-stage="manifesto" id="manifesto" aria-labelledby="kl-man">
        <div className="kl-panel" data-n="K">
          <header className="kl-sec__head">
            <span className="lab-label">Manifesto</span>
            <h2 id="kl-man" className="kl-h2">{SHORT.head}</h2>
          </header>
          <div className="kl-manifesto">
            <div>{SHORT.lines.map(l => <p key={l} className="km-line"><Zt>{l}</Zt></p>)}</div>
            <Link href="/manifesto" className="lab-btn">Read the manifesto <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>

      {/* ── What is ── */}
      <section className="kl-st kl-st--l" data-stage="what" id="what" aria-labelledby="kl-what">
        <div className="kl-panel" data-n="01">
          <header className="kl-sec__head">
            <span className="lab-label">01 · What is THE K.LAB</span>
            <h2 id="kl-what" className="kl-h2">A lab, not a protocol.</h2>
          </header>
          <div className="kl-two">
            <div className="kl-text">
              <p><Zt>K1N0 is a simple, strong figure: seven blocks for a head, an X for a body. Nobody owns it: it is </Zt><a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0<span className="lab-sr"> (opens in a new tab)</span></a>, anyone can use, remix and sell it.</p>
              <p>Keep it recognisable, then make it yours, in 3D or as a flat vector.</p>
              <p>Every tool runs in your browser, nothing is uploaded. Creation needs no wallet{ONCHAIN.open && '; a K1N0 Pass is an option, never a requirement'}.</p>
            </div>
            <dl className="kl-model" aria-label="How the Lab works, off-chain and on-chain">
              {MODEL.map(m => (
                <div key={m.layer} className="kl-model__row" data-phase={m.phase}>
                  <dt className="kl-model__layer">{m.layer}</dt>
                  <dd className="kl-model__role"><Zt>{m.role}</Zt></dd>
                  <dd className="kl-model__text">{m.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── Tools ── */}
      <section className="kl-st kl-st--r" data-stage="tools" id="tools" aria-labelledby="kl-tools">
        <div className="kl-panel" data-n="02">
          <header className="kl-sec__head">
            <span className="lab-label">02 · Tools</span>
            <h2 id="kl-tools" className="kl-h2">The suite.</h2>
          </header>
          <ul className="kl-tools">
            {TOOLS.map(t => (
              <li key={t.code}>
                <Link href={t.href} className="kl-tool" data-trick={t.trick}>
                  <span className="kl-tool__top">
                    <span className="lab-label">{t.code}</span>
                    <span className="kl-tool__go" aria-hidden="true">Open →</span>
                  </span>
                  <span className="kl-tool__name">{t.name}</span>
                  <span className="kl-tool__desc">{t.desc}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="kl-sub kl-next"><span className="lab-soon">Soon</span> {NEXT.join(' · ')}</p>
        </div>
      </section>

      {/* ── Framework ── */}
      <section className="kl-st kl-st--l" data-stage="framework" id="framework" aria-labelledby="kl-fw">
        <div className="kl-panel" data-n="03">
          <header className="kl-sec__head">
            <span className="lab-label">03 · The Framework</span>
            <h2 id="kl-fw" className="kl-h2">The base form.</h2>
          </header>
          <div className="kl-fw">
            <div className="kl-fw__art">
              <div className="kl-fw__pair">
                <KThumb design={defaultDesign()} alt="The original K1N0 in 3D: black clay blocks with a pink centre and two lime front blocks over a black X, on cream" size={480} />
                <KThumb design={{ ...defaultDesign(), view: 'flat' }} alt="The flat K1N0: the same figure as a 2D vector mark" size={480} />
              </div>
              <Fold label="Its four parts">
                <ol className="kl-anatomy">
                  {ANATOMY.map(a => (
                    <li key={a.n}><span className="lab-label">{a.n}</span><strong>{a.name}</strong><span>{a.text}</span></li>
                  ))}
                </ol>
              </Fold>
            </div>
            <div className="kl-fw__side">
              <Fold label="Light rules">
                <h3 className="kl-h3">Light rules</h3>
                <dl className="kl-rules">
                  <div><dt>Keep</dt><dd><Zt>K1N0 stays recognisable: seven head blocks, one X.</Zt></dd></div>
                  <div><dt>Prefer</dt><dd>Clay 3D, pixel art, neon, high contrast.</dd></div>
                  <div><dt>Open</dt><dd>Colours, textures, effects, accessories and backgrounds. All of it.</dd></div>
                  <div><dt>CC0</dt><dd><Zt>K1N0 and its base files are public domain (</Zt><a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0 1.0<span className="lab-sr"> (opens in a new tab)</span></a>). Use them for anything, commercial work included. No permission or credit needed.</dd></div>
                </dl>
              </Fold>
              <h3 className="kl-h3">Base files</h3>
              <BaseDownloads />
            </div>
          </div>
          <figure className="kl-process" aria-labelledby="kl-process-cap">
            <ul className="kl-process__sheets">
              {PROCESS.map(p => (
                <li key={p.src}>
                  <a href={p.src} target="_blank" rel="noopener noreferrer" className="kl-process__sheet">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src.replace('.webp', '-960.webp')} srcSet={`${p.src.replace('.webp', '-640.webp')} 640w, ${p.src.replace('.webp', '-960.webp')} 960w, ${p.src} 1600w`} sizes="(max-width: 900px) 78vw, 400px" alt={p.alt} width={1600} height={1131} loading="lazy" decoding="async" />
                    <span className="lab-label">{p.n} · {p.name}<span className="lab-sr"> (opens the full sheet)</span></span>
                  </a>
                </li>
              ))}
            </ul>
            <figcaption id="kl-process-cap" className="kl-sub"><Zt>From pencil to chain. K1N0 was drawn by hand first, then measured block by block: the same numbers draw it in the contract.</Zt></figcaption>
          </figure>
        </div>
      </section>

      {/* ── Gallery ── */}
      <section className="kl-st kl-st--r" data-stage="gallery" id="gallery" aria-labelledby="kl-gal">
        <div className="kl-panel" data-n="04">
          <header className="kl-sec__head">
            <span className="lab-label">04 · Gallery Wall <span className="lab-soon">Opening soon</span></span>
            <h2 id="kl-gal" className="kl-h2">Made in the Lab.</h2>
            <p className="kl-sub">A public wall for every <Zt>K1N0</Zt> made by the community is coming.{ONCHAIN.open && ' The revealed ones will carry an On-chain badge.'}<br />Until then, start from one of these: pick one to open it in the editor.</p>
          </header>
          <SampleWall />
          <Link href="/kultura" className="kl-kultura">
            <span><strong>KULTURA</strong>{!KULTURA.open && <span className="lab-soon">Coming soon</span>}</span>
            <span><Zt>Another room, for the art of the people who hold a K1N0.</Zt></span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      {/* ── Mint flow ── */}
      <section className="kl-st kl-st--l" data-stage="mint" id="mint" aria-labelledby="kl-mint">
        {!ONCHAIN.open ? (
        <div className="kl-panel" data-n="05">
          <header className="kl-sec__head">
            <span className="lab-label">05 · On-chain <span className="lab-soon">Coming soon</span></span>
            <h2 id="kl-mint" className="kl-h2">Something is waking.</h2>
            <p className="kl-sub"><Zt>Every K1N0 sleeps until someone switches on a light. This part of the Lab is still in the dark, on purpose.</Zt></p>
          </header>
          <div className="kl-cta">
            <Link href="/reveal" className="lab-btn lab-btn--primary">Look into the dark <span aria-hidden="true">→</span></Link>
            <a href="https://x.com/OsayKancuno" className="lab-btn" target="_blank" rel="noopener noreferrer">Follow on X <span aria-hidden="true">↗</span><span className="lab-sr"> (opens in a new tab)</span></a>
          </div>
        </div>
        ) : (
        <div className="kl-panel" data-n="05">
          <header className="kl-sec__head">
            <span className="lab-label">05 · K1N0 Pass <MintSoon /></span>
            <h2 id="kl-mint" className="kl-h2">Your colours. A look that lives.</h2>
            <p className="kl-sub">{PASS_SUPPLY.toLocaleString('en')} <Zt>K1N0</Zt> to reveal, #{FIRST_REVEAL} to #{MAX_SUPPLY.toLocaleString('en')}, fully on-chain on Ethereum. #0 and #1 are the genesis, minted by the artist. A K1N0 Pass, {PASS.where} for {MINT_PRICE_ETH} ETH, becomes the one you design here. Yours to design, yours to keep changing.</p>
          </header>
          <ol className="kl-steps kl-steps--two">
            <li><span className="kl-steps__n">01</span><strong>Get a pass</strong><span>On OpenSea. Every pass is the same, and its number means nothing.</span></li>
            <li><span className="kl-steps__n">02</span><strong><Zt>Reveal your K1N0</Zt></strong><span>Four colours from the 16 below, each combination only once. One transaction, gas only: the light goes on, and it wakes.</span></li>
          </ol>
          <div className="kl-palette" role="img" aria-label={`The K1N0 palette, 16 colours: ${NAMES.join(', ')}`}>
            {K1N0.map(c => <i key={c} style={{ background: c }} title={c} />)}
          </div>
          <p className="kl-sub">A pass only reveals a <Zt>K1N0</Zt>. The <Zt>K1N0</Zt> then opens the rest: this side of the Lab is for the people who hold one. All of it is optional, and the tools need neither.</p>
          <div className="kl-cta">
            <Link href="/reveal" className="lab-btn lab-btn--primary"><span><Zt>K1N0 Pass</Zt></span> <span aria-hidden="true">→</span></Link>
            <a href={COLLECTION_URL} className="lab-btn" target="_blank" rel="noopener noreferrer"><span><Zt>See every K1N0 on OpenSea</Zt></span> <span aria-hidden="true">↗</span><span className="lab-sr"> (opens in a new tab)</span></a>
            <Link href="/mine" className="lab-btn"><span><Zt>Already hold a K1N0? Come in</Zt></span> <span aria-hidden="true">→</span></Link>
          </div>
        </div>
        )}
      </section>

      {/* ── How it works ── */}
      <section className="kl-st kl-st--r" data-stage="how" id="how" aria-labelledby="kl-how">
        <div className="kl-panel" data-n="06">
          <header className="kl-sec__head">
            <span className="lab-label">06 · How it works</span>
            <h2 id="kl-how" className="kl-h2">Five steps.</h2>
          </header>
          <ol className="kl-steps kl-steps--five">
            <li><span className="kl-steps__n">01</span><strong>Open a tool</strong><span>Start with the K Editor or Pixel Forge.</span></li>
            <li><span className="kl-steps__n">02</span><strong>Pick a start</strong><span><Zt>The original K1N0, a preset or a remix.</Zt></span></li>
            <li><span className="kl-steps__n">03</span><strong>Remix</strong><span>Colours, patterns, effects, motion.</span></li>
            <li><span className="kl-steps__n">04</span><strong>Export</strong><span>PNG, GLB, SVG, GIF, video or JSON to reload later.</span></li>
            <li><span className="kl-steps__n">05</span><strong>Share</strong><span>Post it on X and tag @OsayKancuno, or wear it next to your PFP with <Link href="/aura">Aura</Link>.</span></li>
          </ol>
          <div className="kl-cta">
            <Link href="/editor" className="lab-btn lab-btn--primary">Enter the Lab <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>
    </div>
  )
}
