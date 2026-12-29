// Who has been here before. The start screen asks this at once, before Start saves anything, so it imports nothing.
// get is store.get: get(key, fallback).
const some = v => Boolean(v && typeof v === 'object' && Object.values(v).some(o => o && Object.keys(o).length))

// Start saves a name, even an empty one. The rest is for anyone whose name was cleared. Opening the page and leaving again
// saves a look and an empty rewind-progress, so neither of those counts.
export const played = get =>
  get('rewind-name', null) !== null ||
  get('rewind-shown', false) === true ||
  Boolean(get('rewind-wear', '')) ||
  some(get('rewind-progress', null))

// Whether the first day starts by itself. Someone with a link to a lobby came for a friend, so they start it if they like.
export const startsItself = (get, room) => !played(get) && !room

// What was everyone's from the start and now has to be earned. Whoever played before that keeps it.
export const keeps = get => (played(get) ? ['ubc-hoodie'] : [])

// This visit, as start.js found it: whether it is their first, and whether the first day is to start by itself. guide.js uses it.
export const visit = { first: false, day: false }
