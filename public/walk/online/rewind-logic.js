// The rules of turning campus back to an earlier year. No page here: the server runs this too.
export const FIRST_YEAR = 1911 // when the oldest building on the map opened. A test checks it against the campus file

// The year it is at UBC, so players and servers in other time zones agree on New Year's Eve.
export const thisYear = (at = Date.now()) =>
  Number(new Date(at).toLocaleString('en-CA', { timeZone: 'America/Vancouver', year: 'numeric' }))

// A whole year that campus can be in.
export const yearIn = (year, latest = thisYear()) => Math.max(FIRST_YEAR, Math.min(latest, Math.round(year)))
export const isYear = year => Number.isInteger(year) && year === yearIn(year)

// Whoever walks by themselves, or runs the private lobby they are in.
export const mayRewind = lobby => !lobby?.id || lobby.hosting
// In a public lobby you can only rewind by leaving it for a private one. A guest in a private lobby has no way to.
export const mustLeave = lobby => !mayRewind(lobby) && lobby.open
export const HOLD = 2 // seconds to hold R before you leave. Long enough to read what is about to happen

// The year to tell the player about, or 0 when it is just today.
export const pastYear = ({ year, latest }) => (Math.round(year) < latest ? Math.round(year) : 0)

// Which way the years go when R is pressed: 0 stops them.
export const wayFrom = (way, year) => (way ? 0 : year > FIRST_YEAR ? -1 : 1)
