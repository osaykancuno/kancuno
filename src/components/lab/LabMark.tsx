// The mark of THE K.LAB: the flat K1N0 logo (public/klab/logo.svg), framed tight for the header.
// Not the K4NCUN0 logo: that one is K1N0 #0, the artist's own piece.
const LAB_MARK_SHAPES = (
  <>
    <path d="M340 505 L620 705 M620 505 L340 705" stroke="#0f0d0a" strokeWidth="76" strokeLinecap="round" />
    <rect x="370" y="221" width="105" height="96" rx="12" fill="#0f0d0a" />
    <rect x="485" y="221" width="105" height="96" rx="12" fill="#0f0d0a" />
    <rect x="312" y="317" width="105" height="96" rx="12" fill="#0f0d0a" />
    <rect x="427" y="317" width="106" height="96" rx="12" fill="#fc98ca" />
    <rect x="543" y="317" width="105" height="96" rx="12" fill="#0f0d0a" />
    <rect x="370" y="413" width="105" height="96" rx="12" fill="#c8f04a" />
    <rect x="485" y="413" width="105" height="96" rx="12" fill="#c8f04a" />
  </>
)

export default function LabMark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="180 182 600 600" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect x="180" y="182" width="600" height="600" rx="112" fill="#fff6dc" />
      {LAB_MARK_SHAPES}
    </svg>
  )
}
