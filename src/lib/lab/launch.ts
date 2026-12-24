// The dates of the launch, in one place. Empty until the artist decides them: every text then says that the date
// will be announced on X. Written here, they appear in the "Coming soon" room, in the questions of the pass page
// and in llms.txt. Times in UTC, like '2027-02-05T17:00Z'.
export interface Phase {
  name: string
  /** who can get a pass in it: 'open to everyone', 'for the people on the list' */
  who: string
  from: string
  to?: string
  /** how many passes for each wallet */
  each?: number
}
export const LAUNCH: { reveal: string; phases: Phase[]; open: boolean } = {
  reveal: '', // when the reveal opens: the same moment as `launch` in KLabRenderer4 (update 6)
  phases: [], // the phases of the pass on OpenSea, in order: the pass is sold before the reveal opens
  open: false, // true with the first push after the reveal has opened: KULTURA opens, and the texts say so
}

/** '5 February 2027, 17:00 UTC' */
export const when = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${d.toISOString().slice(11, 16)} UTC`
}
const X = 'The date will be announced on X, by @OsayKancuno.'
/** The answers to "when", as far as it is decided */
export const saleWhen = () => LAUNCH.phases.map(p => `${p.name}, ${p.who}: ${p.to ? `from ${when(p.from)} to ${when(p.to)}` : `from ${when(p.from)}`}${p.each ? `, up to ${p.each} for each wallet` : ''}.`).join(' ') || X
export const revealWhen = () => (LAUNCH.open ? 'Now: the reveal is open.' : LAUNCH.reveal ? `From ${when(LAUNCH.reveal)}.` : X)
