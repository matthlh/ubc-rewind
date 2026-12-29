// The rules for waiting while the server is full. There is no line to stand in and the server remembers nobody: everyone who
// waits asks now and then whether there is room, and the first to press Connect gets it. queue.js draws this.
export const FULL =
  'Campus is full. Walk around while you wait. When someone leaves, Connect lights up. First come, first served.'
export const ROOM = 'The main server has room.'
export const SORRY = 'sorry no server for queue :P' // on the first message

const EVERY = 15e3, // ms between asking, at least
  SPREAD = 5e3 // up to this much more, so a crowd that was turned away together does not ask together
export const gap = (random = Math.random()) => EVERY + SPREAD * random

// What the server's answer to /api/health means: 'full', 'room', or 'down' if it was no answer.
export const readHealth = health => (!health?.ok ? 'down' : health.full ? 'full' : 'room')

// '' is not waiting: playing, or trying to connect as usual. 'joining' is after Connect, until we hear how it went.
const NEXT = {
  '': { full: 'full' },
  full: { full: 'full', room: 'room' },
  room: { full: 'full', room: 'room', press: 'joining' },
  joining: { full: 'full', press: 'joining' },
}
// event: an answer from readHealth, 'press' for Connect, or 'in' once a lobby has let us in.
export const after = (state, event) => NEXT[state][event] ?? ''
// Asking goes on after there is room, since someone else may take it.
export const asks = state => state === 'full' || state === 'room'
export const textOf = state => (state === 'full' ? FULL : state ? ROOM : '')
