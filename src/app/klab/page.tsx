import Link from 'next/link'
import { Zt } from '@/components/lab/Zt'
import { BaseDownloads, SampleWall } from '@/components/lab/LabLanding'
import LabStage from '@/components/lab/LabStage'
import { KThumb } from '@/components/lab/KArt'
import { defaultDesign } from '@/lib/lab/design'
import { K1N0, MAX_SUPPLY, MINT_PRICE_ETH, NAMES } from '@/lib/lab/onchain'
import { MintSoon } from '@/components/lab/MintSoon'
import { COLLECTION_URL } from '@/lib/lab/chain'
import { SHORT } from '@/lib/lab/manifesto'
import './landing.css'

const TOOLS = [
  { code: 'T.01', trick: 'editor', name: 'K Editor', href: '/editor', live: true, desc: 'Pick a part of K1N0 in 3D and change it: colours, gradients, patterns, neon, glitch, pixel. Export PNG, GLB, SVG.' },
  { code: 'T.02', trick: 'pixel', name: 'Pixel Forge', href: '/pixel', live: true, desc: 'Draw K1N0 pixel by pixel, then see it as 3D voxels. Fixed grids, the original colours or any colour. For export: pixel K1N0 are not minted.' },
  { code: 'T.03', trick: 'animate', name: 'Animation Bench', href: '/animate', live: true, desc: 'Loops for K1N0: glow, bounce, head wave, blink, a full turn, pixel rain. Export GIF or video.' },
  { code: 'T.04', trick: 'svg', name: 'SVG Suite', href: '/svg', live: true, desc: 'Render, clean and optimise the flat K1N0 as SVG. Download the base files of the framework.' },
  { code: 'T.05', trick: 'touch', name: 'Touch Field', href: '/touch', live: true, desc: 'Move your pointer over K1N0 and the blocks make way. Tune it, record it.' },
  { code: 'T.06', trick: 'wrap', name: 'Image Wrap', href: '/wrap', live: true, desc: 'Dress the black base of K1N0 in your picture, the X and the black blocks, like a design object. Its colours stay. Framed by you, in 3D.' },
  { code: 'T.07', trick: 'echo', name: 'Echo', href: '/echo', live: true, desc: 'K1N0 echoes the collections you carry: pick up to three, each lights a block of its head. From a wallet, read only, or by hand. Save the echo on your K1N0 for the gas only.' },
  { code: 'T.08', trick: 'aura', name: 'Aura', href: '/aura', live: true, desc: 'Keep your PFP: K1N0 stands next to it. A badge on a corner, a ring, a soft halo. PNG and SVG with a transparent background, made in your browser.' },
  { code: 'T.09', name: 'K Canvas', href: '/canvas', live: true, desc: 'Here the black base turns white: K1N0 in 3D becomes your canvas. Turn it, zoom on a part, paint right on it. Pressure-sensitive brushes, layers, blend modes, symmetry.' },
  { code: 'T.10', name: 'Prompt Lab', live: false, desc: 'Describe a K1N0 in words and get a design that follows the framework. Feed it your own JSON.' },
  { code: 'T.11', name: 'Gallery Wall', live: false, desc: 'A public wall of every K1N0 made in the Lab, with likes, downloads and sharing on X.' },
  { code: 'T.12', name: 'Template Vault', href: '#framework', live: true, desc: 'Base files, wireframe, pixel grid and starter designs to build from.' },
  { code: 'T.13', name: 'K Arcade', live: false, desc: 'Small games and experiments starring K1N0.' },
] as const

// phase = where K1N0 stands on its way from sketch to chain while the row is hovered (stage.ts)
const MODEL = [
  { layer: 'Off-chain', phase: '0.15', role: 'The Lab', text: 'Create and experiment. Open to everyone, no wallet, no gas. Every tool and every export.' },
  { layer: 'Bridge', phase: '0.5', role: 'Mint this K1N0', text: 'An optional button on every creation. Nothing changes if you never press it.' },
  { layer: 'On-chain', phase: '0.9', role: 'K1N0', text: `Your K1N0 in 3D on Ethereum, four colours that are yours alone, and a look you keep changing. ${MAX_SUPPLY.toLocaleString('en')} in all.` },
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

      {/* ── Hero ── */}
      <section className="kl-st kl-st--l kl-hero" data-stage="hero" aria-labelledby="kl-title">
        <div className="kl-hero__copy">
          <p className="lab-label kl-eyebrow">THE K.LAB · open to everyone · CC0</p>
          <h1 id="kl-title" className="kl-hero__title">
            <span>One symbol.</span>
            <span>Infinite variations.</span>
          </h1>
          <p className="kl-lead">
            <Zt>K1N0 is an open character: seven blocks, one X, no owner.</Zt>
            <br />Take it, remix it, animate it and make it yours, with tools that run in the browser.
            <br />CC0, no wallet needed. Mint yours on-chain only if you want.
          </p>
          <div className="kl-cta">
            <Link href="/editor" className="lab-btn lab-btn--primary">Enter the Lab <span aria-hidden="true">→</span></Link>
            <a href="#framework" className="lab-btn lab-btn--ghost">Get the base files</a>
          </div>
          <p className="kl-prompt lab-label" aria-hidden="true">&gt; Culture belongs to the people who create it_</p>
        </div>
        <p className="kl-hint"><Zt>{`Around it, ${MAX_SUPPLY.toLocaleString('en')} K1N0, each with colours of its own. Move your pointer over the field.`}</Zt></p>
        <a href="#manifesto" className="kl-down lab-label">Scroll into the Lab <span aria-hidden="true">↓</span></a>
      </section>

      {/* ── Manifesto (short) ── */}
      <section className="kl-st kl-st--r" data-stage="manifesto" id="manifesto" aria-labelledby="kl-man">
        <div className="kl-panel">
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
        <div className="kl-panel">
          <header className="kl-sec__head">
            <span className="lab-label">01 · What is THE K.LAB</span>
            <h2 id="kl-what" className="kl-h2">A lab, not a protocol.</h2>
          </header>
          <div className="kl-two">
            <div className="kl-text">
              <p><Zt>K1N0 is a simple, strong figure: seven blocks for a head, an X for a body.</Zt></p>
              <p>Nobody owns it. It is <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0<span className="lab-sr"> (opens in a new tab)</span></a>: public domain: anyone can use, remix and sell it, with no permission needed.</p>
              <p>The figure stays the same; every version tells a new story.</p>
              <p>Keep it recognisable, then make it yours.</p>
              <p>It lives in 3D and in a flat version for vector files.</p>
              <p>Every tool runs in your browser. Your pictures and files are never uploaded.</p>
              <p>Creation is off-chain and needs no wallet. Minting is an option, never a requirement.</p>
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
        <div className="kl-panel">
          <header className="kl-sec__head">
            <span className="lab-label">02 · Tools</span>
            <h2 id="kl-tools" className="kl-h2">The suite.</h2>
          </header>
          <ul className="kl-tools">
            {TOOLS.map(t => {
              const inner = (
                <>
                  <span className="kl-tool__top">
                    <span className="lab-label">{t.code}</span>
                    {t.live ? <span className="lab-live">Live</span> : <span className="lab-soon">Soon</span>}
                  </span>
                  <span className="kl-tool__name">{t.name}</span>
                  <span className="kl-tool__desc">{t.desc}</span>
                  {t.live && <span className="kl-tool__go" aria-hidden="true">Open →</span>}
                </>
              )
              return (
                <li key={t.code}>
                  {'href' in t && t.live ? (
                    <Link href={t.href} className="kl-tool" data-trick={'trick' in t ? t.trick : undefined}>{inner}</Link>
                  ) : (
                    <div className="kl-tool kl-tool--soon">{inner}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* ── Framework ── */}
      <section className="kl-st kl-st--l" data-stage="framework" id="framework" aria-labelledby="kl-fw">
        <div className="kl-panel">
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
              <ol className="kl-anatomy">
                {ANATOMY.map(a => (
                  <li key={a.n}><span className="lab-label">{a.n}</span><strong>{a.name}</strong><span>{a.text}</span></li>
                ))}
              </ol>
            </div>
            <div className="kl-fw__side">
              <h3 className="kl-h3">Light rules</h3>
              <dl className="kl-rules">
                <div><dt>Keep</dt><dd><Zt>K1N0 stays recognisable: seven head blocks, one X.</Zt></dd></div>
                <div><dt>Prefer</dt><dd>Clay 3D, pixel art, neon, high contrast.</dd></div>
                <div><dt>Open</dt><dd>Colours, textures, effects, accessories and backgrounds. All of it.</dd></div>
                <div><dt>CC0</dt><dd><Zt>K1N0 and its base files are public domain (</Zt><a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0 1.0<span className="lab-sr"> (opens in a new tab)</span></a>). Use them for anything, commercial work included. No permission or credit needed.</dd></div>
              </dl>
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
                    <img src={p.src} alt={p.alt} width={1600} height={1131} loading="lazy" decoding="async" />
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
        <div className="kl-panel">
          <header className="kl-sec__head">
            <span className="lab-label">04 · Gallery Wall <span className="lab-soon">Opening soon</span></span>
            <h2 id="kl-gal" className="kl-h2">Made in the Lab.</h2>
            <p className="kl-sub">A public wall for every <Zt>K1N0</Zt> made by the community is coming. Minted pieces will carry an On-chain badge.<br />Until then, start from one of these: click one to open it in the editor.</p>
          </header>
          <SampleWall />
        </div>
      </section>

      {/* ── Mint flow ── */}
      <section className="kl-st kl-st--l" data-stage="mint" id="mint" aria-labelledby="kl-mint">
        <div className="kl-panel">
          <header className="kl-sec__head">
            <span className="lab-label">05 · Mint · K1N0 <MintSoon /></span>
            <h2 id="kl-mint" className="kl-h2">Your colours. A look that lives.</h2>
            <p className="kl-sub">{MAX_SUPPLY.toLocaleString('en')} <Zt>K1N0</Zt> in all, {MINT_PRICE_ETH} ETH each, fully on-chain on Ethereum. Yours to design, yours to keep changing.</p>
          </header>
          <ol className="kl-steps kl-steps--four">
            <li><span className="kl-steps__n">01</span><strong>Create</strong><span><Zt>Make your K1N0 in any tool of the Lab. No wallet needed.</Zt></span></li>
            <li><span className="kl-steps__n">02</span><strong>Four colours</strong><span>The background, the centre block and the two front blocks, from the 16 below; the X and four blocks stay black. Each combination can be minted once.</span></li>
            <li><span className="kl-steps__n">03</span><strong><Zt>Mint this K1N0</Zt></strong><span>Pick your number or press Random. The Lab checks the rules while you design, so you know before paying that it can be minted and its colours are still available.</span></li>
            <li><span className="kl-steps__n">04</span><strong>Give it a look</strong><span>An effect for each colour, the speed, the view; the colours stay as minted. Gas only, as often as you like. Or let it echo up to three collections you carry. Anyone can propose a look with a link; only the holder saves it. Every look stays in its story. The next holder adds theirs.</span></li>
          </ol>
          <div className="kl-palette" role="img" aria-label={`The K1N0 palette, 16 colours: ${NAMES.join(', ')}`}>
            {K1N0.map(c => <i key={c} style={{ background: c }} title={c} />)}
          </div>
          <p className="kl-sub">Minting is optional. The Lab works fully without it. Nobody votes on your <Zt>K1N0</Zt>.</p>
          <div className="kl-cta">
            <a href={COLLECTION_URL} className="lab-btn lab-btn--primary" target="_blank" rel="noopener noreferrer"><span><Zt>See every K1N0 on OpenSea</Zt></span> <span aria-hidden="true">↗</span><span className="lab-sr"> (opens in a new tab)</span></a>
            <Link href="/mine" className="lab-btn"><span><Zt>Already hold a K1N0? Change its look</Zt></span> <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="kl-st kl-st--r" data-stage="how" id="how" aria-labelledby="kl-how">
        <div className="kl-panel">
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
