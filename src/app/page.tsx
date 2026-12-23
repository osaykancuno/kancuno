import Experience from '@/components/experience/Experience'
import { KULTURA } from '@/lib/kultura/open'
import { ONCHAIN, PASS } from '@/lib/lab/chain'

export default function Home() {
  return (
    <>
      {/* Plain-text summary for screen readers, search engines and AI crawlers:
          the 3D experience shows one chapter at a time. */}
      <section className="sr-only" aria-label="Summary">
        <h1>Osay Kancuno (K4NCUN0), artist and builder on-chain</h1>
        <p>
          Osay Kancuno (K4NCUN0, @OsayKancuno on X) is an artist and builder on-chain.
          He made <a href="https://k1n0.art">THE K.LAB</a>.
          His motto: &quot;Culture belongs to the people who create it.&quot;
        </p>
        <h2>THE K.LAB</h2>
        <p>
          <a href="https://k1n0.art">THE K.LAB</a> (k1n0.art) is an open creative lab around K1N0, an open character with no owner, public domain under CC0: one symbol, infinite variations.
          Tools in the browser (K Editor, Pixel Forge, Animation Bench, SVG Suite, Touch Field, Image Wrap, Echo, Aura, K Canvas, Focus) to create, remix and animate your own K1N0,
          let it echo the collections you carry or wear it next to your PFP, with no wallet needed.{' '}
          {ONCHAIN.open ? (
            <>
              Optional K1N0 Pass ({PASS.where}), revealed in the Lab: 8,361 K1N0 (#2 to #8,362) fully on-chain on Ethereum. #0 and #1 are the genesis, minted by the artist. Each has four colours of its own that never change,
              and a look its holder keeps changing for the gas only, kept on-chain with its story.
              The collection is on OpenSea: <a href="https://opensea.io/collection/k1n0">opensea.io/collection/k1n0</a>.
            </>
          ) : 'K1N0 on-chain is coming soon; the date will be announced on X.'}{' '}
          <a href="https://k1n0.art/kultura">KULTURA</a>{KULTURA.open ? '' : ', coming soon,'} is a room in 3D for the art of the people who hold a K1N0, open for everyone to look at.
        </p>
        <h2>Side quests</h2>
        <p>
          Side quests, on-chain and off-chain.
          Side quest 001, off-chain, live: <a href="https://jamverse.kancuno.com/">JAMVERSE</a>, a live music universe in 3D.
          Make a full song alone or jam it with friends in real time: every part (drums, bass, chords, melody, texture, voice)
          is a ring you can step into. It includes a step sequencer, piano roll, song arranger and mixer, and exports WAV, stems or MIDI.
          Free, in the browser.
        </p>
        <p>
          Side quest 002, on-chain, live: <a href="https://notfungibleavatars.party/">Not Fungible Avatars</a>, a pixel-art party game with its own collection on Ethereum.
          Somebody pulled the rug at the party: run through six places in first person, pick them out of a crowd of look-alikes and mint the one you caught.
          Up to 10,000 Avatars, one per run on THE WALL ARCADE by SuperRare; traits, picture and live show are entirely on-chain. Nobody is fungible.
          Mint window: 27 November to 24 December 2026, midnight Lisbon time.
        </p>
        <h2>Community work</h2>
        <p>
          He also makes games, tools and video for the communities he belongs to, as a holder.
        </p>
        <p>
          Osay Kancuno is a member and holder of THE100 in The Normies community,
          with Normie #8362 as on-chain PFP, and builds community tools for The Normies.
          He is the creator of <a href="https://8362coffee.com/">8362 Coffee</a>, a real-world coffee brand tied to Normie #8362,
          and founder of Normies Yacht Club (normiesyachtclub.com), pixel-art yachts that live entirely on Ethereum,
          each one born from a burned Normie.
        </p>
        <p>
          Osay Kancuno is also a JPEG Frens holder who contributes to the community: he made{' '}
          <a href="https://rug-city-test.fly.dev/">GRAND THEFT JPEG</a>, a multiplayer city game where you play as your own Fren,
          and he creates FRENS AFTER DARK, a video mini-series for JPEG Frens, now in its second season, on its own YouTube
          channel: <a href="https://www.youtube.com/@FRENSAFTERDARK">FRENS AFTER DARK on YouTube</a>.
        </p>
        <p>
          At NFC, Osay Kancuno is a holder who contributes to the community, and one of the
          &quot;People of the Wall&quot; at NFC 2027 (NFC Summit, Lisbon, 27-29 May 2027,
          Unicorn Factory): his name, K4NCUN0, is painted on the event&apos;s wall at Panel #33, category Builders.{' '}
          <a href="https://onthewall.nfcsummit.com/people/k4ncun0">See the wall profile</a>.
        </p>
        <p>
          Contact: X @OsayKancuno.
        </p>
      </section>
      <Experience />
    </>
  )
}
