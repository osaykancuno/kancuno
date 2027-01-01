// The mark of THE K.LAB since 2027-01-01: the seven blocks of the phone menu lying on a whole X, which shows its
// shoulders, the V of its fork and its legs. Same numbers as public/klab/logo.svg, here with no ground: it stands on
// the Lab's black. Not the K4NCUN0 logo: that one is K1N0 #0, the artist's own piece. size is its height.
export default function LabMark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg width={(size * 24) / 31} height={size} viewBox="0 3.825 24 31" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M12 20.64L12.87 19.77L13.184 19.894A1.5 1.5 0 0 0 13.737 20L17.75 20A2 2 0 0 0 19.75 18L19.75 15.67A0.12 0.12 0 0 1 19.955 15.585L21.758 17.388A1 1 0 0 1 21.758 18.802L15.96 24.6L21.758 30.398A1 1 0 0 1 21.758 31.812L19.212 34.358A1 1 0 0 1 17.798 34.358L12 28.56L6.202 34.358A1 1 0 0 1 4.788 34.358L2.242 31.812A1 1 0 0 1 2.242 30.398L8.04 24.6L2.242 18.802A1 1 0 0 1 2.242 17.388L4.045 15.585A0.12 0.12 0 0 1 4.25 15.67L4.25 18A2 2 0 0 0 6.25 20L10.263 20A1.5 1.5 0 0 0 10.816 19.894L11.13 19.77Z" fill="#fff6dc" />
      <rect x="5.25" y="4" width="6" height="4" rx="1" fill="#fff6dc" />
      <rect x="12.75" y="4" width="6" height="4" rx="1" fill="#fff6dc" />
      <rect x="1.5" y="9.5" width="6" height="4" rx="1" fill="#fff6dc" />
      <rect x="9" y="9.5" width="6" height="4" rx="1" fill="#fc98ca" />
      <rect x="16.5" y="9.5" width="6" height="4" rx="1" fill="#fff6dc" />
      <rect x="5.25" y="15" width="6" height="4" rx="1" fill="#c8f04a" />
      <rect x="12.75" y="15" width="6" height="4" rx="1" fill="#c8f04a" />
    </svg>
  )
}
