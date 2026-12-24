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
export const LAUNCH: { reveal: string; phases: Phase[] } = {
  reveal: '', // when the reveal opens: the same moment as `launch` in KLabRenderer4 (update 6)
  phases: [], // the phases of the pass on OpenSea, in order
}

/** '5 February 2027, 17:00 UTC' */
export const when = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${d.toISOString().slice(11, 16)} UTC`
}
/** The answer to "when", as far as it is decided */
export const dates = (): string => {
  const sale = LAUNCH.phases.map(p => `${p.name}, ${p.who}: ${p.to ? `from ${when(p.from)} to ${when(p.to)}` : `from ${when(p.from)}`}${p.each ? `, up to ${p.each} for each wallet` : ''}.`).join(' ')
  return [sale, LAUNCH.reveal ? `The reveal opens on ${when(LAUNCH.reveal)}.` : ''].filter(Boolean).join(' ') || 'The date will be announced on X, by @OsayKancuno.'
}
