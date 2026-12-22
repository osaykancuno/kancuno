'use client'
// K PAINT: what the paint weighs on-chain, how the NFT shows it, and saving it on a K1N0.
import { Zt } from '../Zt'
import { Section } from '../controls'
import { fitsOnChain, MAX_TOTAL_BYTES, paintGas, PAINT_DENSITY } from '@/lib/lab/paint/onchain'
import { KPAINT, txUrl } from '@/lib/lab/chain'
import type { Source } from './shared'
import type { OnChainPaint } from './useOnChainPaint'

export function OnChainPanel({ paint, src, ready, pixelGrid, setPixelGrid, openNft }: {
  paint: OnChainPaint; src: Source; ready: boolean; pixelGrid: boolean; setPixelGrid: (on: boolean) => void; openNft: () => void
}) {
  const { stats, chainPainted, saving, savedHash, chainError, confirmClay, setConfirmClay, gasPrice, onChain } = paint
  return (
    <Section title="On-chain">
      <label className="lab-check"><input type="checkbox" checked={pixelGrid} onChange={e => setPixelGrid(e.target.checked)} /> Pixel grid: the on-chain pixels, on screen only</label>
      {stats ? (
        <dl className="kc-chain">
          <div><dt>Detail</dt><dd>{PAINT_DENSITY} px per block face</dd></div>
          <div><dt>Painted</dt><dd>{Math.round(stats.painted * 100)}% of the base</dd></div>
          <div><dt>Size</dt><dd>{stats.stale ? 'Measured when you lift the pen…' : stats.bytes ? `${(stats.bytes + stats.image).toLocaleString('en')} bytes (paint ${stats.bytes.toLocaleString('en')}, image ${stats.image.toLocaleString('en')})` : 'Nothing yet: the clay'}</dd></div>
          {stats.bytes > 0 && !stats.stale && <div><dt>Gas</dt><dd>≈ {paintGas(stats.bytes + stats.image).toLocaleString('en')}{gasPrice ? ` · ≈ ${(Number(BigInt(paintGas(stats.bytes + stats.image)) * gasPrice) / 1e18).toFixed(5)} ETH today` : ''}</dd></div>}
        </dl>
      ) : <p className="lab-note">Paint a stroke to see its on-chain size.</p>}
      {stats && stats.bytes > 0 && !fitsOnChain(stats.bytes, stats.image) && (
        <p className="lab-error" role="alert"><Zt>{`Too detailed to save on-chain (${MAX_TOTAL_BYTES.toLocaleString('en')} bytes at most). Simplify it a little: fewer tiny marks, more flat areas.`}</Zt></p>
      )}
      <button type="button" className="lab-btn lab-btn--sm" onClick={openNft} disabled={!ready}><Zt>See it as the NFT</Zt></button>
      {!KPAINT.live ? (
        <p className="lab-note"><Zt>Saving K PAINT on a K1N0 comes with the next update of THE K.LAB. Only its holder can save it, for the gas only, and can go back to the clay at any time.</Zt></p>
      ) : src.id === null ? (
        <p className="lab-note"><Zt>To save it on-chain, pick one of your K1N0 in the K1N0 panel.</Zt></p>
      ) : (
        <>
          <div className="lab-row kc-layerbar">
            <button type="button" className="lab-btn lab-btn--primary" aria-disabled={!!saving || !ready || !!stats?.stale || undefined} onClick={() => onChain('paint')}><Zt>{`Save on K1N0 #${src.id}`}</Zt></button>
            {chainPainted !== false && chainPainted !== null && !confirmClay && <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" aria-disabled={!!saving || undefined} onClick={() => setConfirmClay(true)}>Back to the clay</button>}
            {chainPainted !== false && chainPainted !== null && confirmClay && (
              <>
                <button type="button" className="lab-btn lab-btn--sm" onClick={() => onChain('clay')}>Yes, the clay</button>
                <button type="button" className="lab-btn lab-btn--sm lab-btn--ghost" onClick={() => setConfirmClay(false)}>Keep the paint</button>
              </>
            )}
          </div>
          <p className="lab-note"><Zt>{chainPainted === true ? 'This K1N0 has K PAINT on-chain: saving replaces it.' : 'Only its holder can save it, for the gas only, and can go back to the clay at any time.'}</Zt></p>
          <p className="lab-status" role="status">{saving}</p>
          {savedHash && <p className="lab-note"><a href={txUrl(savedHash)} target="_blank" rel="noreferrer">See the transaction</a></p>}
          {chainError && <p className="lab-error" role="alert">{chainError}</p>}
        </>
      )}
    </Section>
  )
}
