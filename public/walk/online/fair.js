// What a friend's browser says when it runs the lobby. A server of ours can be trusted to send sensible things. Someone
// else's browser might not, so only messages we know, with sensible values in them, get through.
import { cleanWear } from '../people/costumes.js'
import { cleanChosen } from '../people/look-logic.js'
import { fits } from '../people/pairs-logic.js'
import { MOST } from './ping.js'
import { isAhead } from '../crowd/clock-logic.js'
import { unpack, unpackPlace, unpackTeams, unpackTurns } from '../play/volley-logic.js'
import { isYear } from './rewind-logic.js'
import { clean, line } from './words.js'

const number = v => typeof v === 'number' && Math.abs(v) < 1e6, // also false for NaN
  id = v => Number.isSafeInteger(v) && v >= 0,
  ids = v => (Array.isArray(v) ? v.filter(id).slice(0, 100) : []),
  word = v => typeof v === 'string' && /^[a-z-]{0,16}$/.test(v),
  name = v => clean(line(v, 24)),
  list = (v, most) => (Array.isArray(v) ? v.slice(0, most) : [])
// The parts of a look someone chose, or nothing at all if there are none worth keeping.
const chosen = v => cleanChosen(v) && { chosen: cleanChosen(v) }
const NO = ['gone', 'locked', 'full', 'kicked', 'ended']

const KNOWN = {
  room: m =>
    id(m.id) && {
      id: m.id,
      name: name(m.name),
      room: m.room,
      open: false,
      seats: id(m.seats) ? m.seats : 0,
      voice: ['relay', 'direct'].includes(m.voice) ? m.voice : false,
      ...rules(m),
    },
  rules: m => rules(m),
  who: m =>
    id(m.id) && {
      id: m.id,
      name: name(m.name),
      look: id(m.look) ? m.look % 100000 : 0,
      ...chosen(m.chosen),
      wear: cleanWear(m.wear),
      voice: m.voice === true,
    },
  bye: m => id(m.id) && { id: m.id },
  wear: m => id(m.id) && { id: m.id, wear: cleanWear(m.wear) },
  look: m => id(m.id) && id(m.look) && { id: m.id, look: m.look % 100000, ...chosen(m.chosen) },
  all: m => ({
    people: list(m.people, 100).filter(
      p =>
        Array.isArray(p) && id(p[0]) && p.slice(1, 5).length === 4 && p.slice(1, 5).every(number) && word(p[5] ?? ''),
    ),
  }),
  say: m => id(m.id) && { id: m.id, text: clean(line(m.text, 140)) },
  do: m =>
    id(m.id) &&
    word(m.k) &&
    Array.isArray(m.n) &&
    m.n.length < 20000 &&
    m.n.every(number) &&
    fits(m.k, m.n) &&
    (m.k !== 'volley' || unpack(m.n)) &&
    (m.k !== 'turns' || unpackTurns(m.n)) &&
    (m.k !== 'court' || unpackPlace(m.n)) &&
    (m.k !== 'teams' || unpackTeams(m.n)) && { id: m.id, k: m.k, n: m.n, to: id(m.to) ? m.to : 0 },
  shut: m => ({
    mutes: ids(m.mutes),
    blocks: list(m.blocks, 100)
      .filter(b => id(b?.ref))
      .map(b => ({ ref: b.ref, name: name(b.name) })),
  }),
  voice: m => id(m.id) && { id: m.id, on: m.on === true },
  talk: m => id(m.id) && { id: m.id, on: m.on === true },
  ping: m => id(m.n) && { n: m.n },
  pings: m => ({
    of: list(m.of, 100).filter(p => Array.isArray(p) && p.length === 2 && p.every(id) && p[1] <= MOST),
  }),
  ice: m => ({ servers: servers(m.servers), hidden: m.hidden === true, failed: m.failed === true }),
  rtc: m => id(m.from) && word(m.k) && typeof m.s === 'string' && { from: m.from, k: m.k, s: m.s.slice(0, 7000) },
  no: m => ({ why: NO.includes(m.why) ? m.why : 'ended' }),
  unsaid: m => ({ why: m.why === 'hushed' ? 'hushed' : 'slow' }),
  told: m => ({ no: word(m.no) ? m.no : 'nobody' }),
}
const rules = m => ({
  host: id(m.host) ? m.host : 0,
  locked: m.locked === true,
  year: isYear(m.year) ? m.year : 0,
  ahead: isAhead(m.ahead) ? m.ahead : 0,
  now: id(m.now) ? m.now : 0, // timeNow() where the host is
  hushed: ids(m.hushed),
})
// Where to look for a way to another browser: only the kinds of address that are for that.
export const servers = v =>
  list(v, 8)
    .map(s => ({
      urls: list([s?.urls].flat(), 8).filter(u => typeof u === 'string' && /^(stun|turns?):[\w.:?=[\]-]+$/.test(u)),
      ...(typeof s?.username === 'string' && typeof s.credential === 'string'
        ? { username: s.username, credential: s.credential }
        : {}),
    }))
    .filter(s => s.urls.length)

// Gives a function that takes the text of a message and gives back what is fit to use, or null.
export function fair(most = 40) {
  const here = new Set()
  return raw => {
    let m
    try {
      m = JSON.parse(raw)
    } catch {
      return null
    }
    const good = Object.hasOwn(KNOWN, m?.t) && KNOWN[m.t](m)
    if (!good) return null
    if (m.t === 'who') {
      if (here.size >= most && !here.has(m.id)) return null // more people than there are seats
      here.add(m.id)
    }
    if (m.t === 'bye') here.delete(m.id)
    return { t: m.t, ...good }
  }
}
