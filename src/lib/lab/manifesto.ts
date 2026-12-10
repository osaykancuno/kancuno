// The K1N0 manifesto (from Osay's draft, adapted for the Lab's voice). One line per sentence.
// The landing shows SHORT and links to /manifesto (k1n0.art), which shows every stanza.

export interface Stanza { head: string; mark?: string; lines: string[] }

export const MANIFESTO: Stanza[] = [
  { head: 'A form in the dark', lines: ['K1N0 is an open character.', 'A form waiting in the dark.', 'Seven blocks for a head. An X for a body.', 'The rest is silence and shadow.'] },
  { head: 'Left empty on purpose', lines: ['It is incomplete by design.', 'Clear enough to be recognised.', 'Empty enough to take you in.', 'It does not ask to be explained.', 'It asks to be lived in.'] },
  { head: 'The light', lines: ['The light does not belong to K1N0.', 'It is the one each of us already carries.', 'An ember under ash.', 'A flame that has not found its shape.', 'K1N0 is only the space where that light can come out and be seen.'] },
  { head: 'Two breaths', mark: '1', lines: ['1 is the moment the light is chosen.', 'A star deciding to be born.', 'Open hands, letting go of what was held in the chest.'] },
  { head: 'Two breaths', mark: '0', lines: ['0 is the light waiting again.', 'Not an end. The absence of a gesture.', 'The form rests in the black, intact, like an eye closed until the next choice.'] },
  { head: 'What changes', lines: ['The form always stays the same.', 'What changes is whether, in that moment, someone chooses to make it shine.', 'By drawing it. Animating it. Minting it. Changing its look.'] },
  { head: 'No owner', lines: ['K1N0 has no owner.', 'No required story: everyone tells their own.', 'No set style: it takes the hand of whoever makes it.', 'It exists only in the gesture of the person using it.'] },
  { head: 'Light makes presence', lines: ['Without light it is only a silhouette.', 'With light it becomes presence.', 'But the light does not come from the form.', 'It comes from whoever is looking, and decides to let it out.'] },
  { head: 'The limit', lines: ['Change the colours, the texture, the shadows, the motion.', 'You are not decorating a character.', 'You are giving shape to your own light.', 'Every variation is valid while the form stays recognisable.', 'Past that line, K1N0 stops being K1N0.', 'It becomes a shadow that lost its name.'] },
  { head: 'CC0 is a condition', lines: ['CC0 is not a licence. It is a condition.', 'A form that keeps its light to itself becomes a closed object.', 'A form that lets it go lets everyone shine their own.', 'A flame that multiplies without being used up.'] },
  { head: 'A space to live in', lines: ['K1N0 is a space to live in.'] },
]

export const MANIFESTO_END = ['The light is already in you.', 'Light it. Let it go. Make it shine.']

export const SHORT = {
  head: 'A form in the dark.',
  lines: ['K1N0 is seven blocks and an X.', 'The light is not in the form.', 'It is in whoever makes it shine.', 'No owner. CC0. Every variation is valid while the form stays recognisable.'],
}

export const MANIFESTO_DESCRIPTION =
  'The K1N0 manifesto: a form left empty on purpose, with no owner, CC0. The light does not come from the shape. It comes from whoever lets it shine.'
