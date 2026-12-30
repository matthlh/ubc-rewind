// Which tab of Settings a setting is on.
const LOOKS = ['graphics', 'bright', 'Graphics', 'Season', 'Live weather'] // by id, or by name for those without one
export const tabOf = ({ id, name }) => (LOOKS.includes(id) || LOOKS.includes(name) ? 'graphics' : 'game')

// The Esc menu offers the first day until it has been finished once, and only while it can start. Settings keeps its own
// button for doing it again.
export const dayOffered = game => Boolean(game.guide?.ready) && !game.progress?.done.has('first-day')

// The small pictures of the menu's own entries, by id, drawn like the phone's. Pages that are apps bring theirs.
export const ICONS = {
  play: 'M8 5.5v13l10.5-6.5z',
  day: 'M6 21V4h11.5L15 8.5l2.5 4.5H6',
  quit: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  suggest: 'M4.5 5.5h15v10.5h-8L7 20v-4H4.5z',
  main: 'M13 4.5H5.5v15H13M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5',
}
