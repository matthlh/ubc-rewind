// What a group of players shares and someone arriving late still has to be told: things that were picked up, lines drawn on
// the walls, rides that were left somewhere, and where the E is. Nothing here is written to disk. rooms.js passes on what people do, and asks this first.
import { AWAY, couldBe, FASTEST, ITEMS } from '../play/items-logic.js'
import { Ink, LASTS, long, MOST, refuse, unpack } from '../play/marker-logic.js'
import { DRIES, HOME, need, PACE, passes, PLACES, stands, STAY } from '../play/carry-logic.js'
import { apart as far } from '../engine/maths.js'
import { LEFT_MOST, packLeft, unpackLeft } from '../travel/rides-logic.js'
import { atCourt, unpack as unpackVolley, unpackTeams, unpackTurns } from '../play/volley-logic.js'

const FORGET = 600 // seconds an empty group is kept, so a dropped connection does not wipe everything
const COATS = 40 // more paint than there is
// What people do to the things everyone shares.
export const SHARED = new Set([
  'grab',
  'throw',
  'catch',
  'kick',
  'rest',
  'home',
  'lift',
  'heave',
  'e',
  'paint',
  'park',
  'unpark',
])
const said = (id, k, n) => ({ t: 'do', id, k, n, to: 0 })

export class Props {
  // paths: gives the campus's Ways, or null while there are none.
  constructor(now = () => Date.now() / 1000, paths = () => null) {
    Object.assign(this, { now, paths })
    this.groups = new Map()
  }
  // Everything one group shares. key is whatever says who can see whom.
  of(key) {
    if (!this.groups.has(key))
      this.groups.set(key, {
        here: new Set(),
        items: new Map(), // place in ITEMS: { by } while held, { x, y, z, from, at } once let go, and fly, how it was thrown
        ink: new Map(), // person: Ink
        lines: [], // { n, at, by }
        rides: [], // bikes, scooters and boards someone left, as unpackLeft gives them, the oldest first
        e: { ...HOME, up: false, at: -Infinity, ok: HOME, paint: -1, painted: -Infinity },
        hands: new Map(), // person: which place at the E
        empty: 0,
      })
    return this.groups.get(key)
  }
  // Someone arrived. Returns what they missed, and nothing at all if nothing is out of place.
  enter(key, me) {
    const now = this.now()
    for (const [k, g] of this.groups) if (!g.here.size && now - g.empty > FORGET) this.groups.delete(k)
    const g = this.of(key),
      out = [],
      { e } = g
    g.here.add(me.id)
    for (const [i, s] of g.items) {
      if (s.by) out.push(said(s.by, 'grab', [i]))
      else if (now - s.at < AWAY) out.push(said(0, 'rest', [i, s.x, s.y, s.z, now - s.at]))
      else g.items.delete(i)
    }
    g.lines = g.lines.filter(l => now - l.at < LASTS)
    const lines = g.lines.filter(l => !me.hidden?.has(l.by)) // not by anyone they blocked
    if (lines.length)
      out.push(
        said(
          0,
          'lines',
          lines.flatMap(l => [Math.round(now - l.at), ...l.n]),
        ),
      )
    if (e.up || now - e.at < STAY) out.push(said(0, 'e', [e.x, e.z, e.turn, e.up ? 1 : 0, now - e.at]))
    if (e.paint >= 0 && now - e.painted < DRIES) out.push(said(0, 'paint', [e.paint, now - e.painted]))
    for (const [id, i] of g.hands) out.push(said(id, 'lift', [i]))
    if (g.rides.length) out.push(said(0, 'rides', g.rides.flatMap(packLeft)))
    return out
  }
  // Someone left. Returns what everyone else has to know.
  leave(key, me) {
    const g = this.of(key),
      out = []
    g.here.delete(me.id)
    g.ink.delete(me.id)
    if (!g.here.size) g.empty = this.now()
    for (const [i, s] of g.items)
      if (s.by === me.id) {
        // It drops where they were. Below the ground means on it: the server does not know how high that is.
        g.items.set(i, { x: me.x, y: -99, z: me.z, from: 0, at: this.now() })
        out.push(said(0, 'rest', [i, me.x, -99, me.z, 0]))
      }
    if (g.hands.delete(me.id)) out.push(said(me.id, 'lift', [-1]), ...this.lower(g))
    return out
  }
  // Too few are left holding the E: it goes to the last place it was allowed to stand.
  lower(g) {
    if (!g.e.up || (g.hands.size && g.hands.size >= need(g.here.size))) return []
    Object.assign(g.e, { up: false, x: g.e.ok.x, z: g.e.ok.z, at: this.now() })
    return [said(0, 'e', [g.e.x, g.e.z, g.e.turn, 0, 0])]
  }
  // Someone did something. Returns { pass, back, all }: whether to pass it on, what to tell only them, and what to tell
  // everyone. n is already up to six plain numbers.
  act(key, me, k, n) {
    const does = this[`do_${k}`]
    return does ? does.call(this, this.of(key), me, n, this.now()) : { pass: true }
  }
  // Volleyball: only someone at the court can say what happened in the game there, or change the teams. Otherwise anyone in
  // the lobby could set the score from the other end of campus.
  do_volley(g, me, n) {
    return atCourt(me) && unpackVolley(n) ? { pass: true } : {}
  }
  do_turns(g, me, n) {
    return atCourt(me) && unpackTurns(n) ? { pass: true } : {}
  }
  do_teams(g, me, n) {
    return atCourt(me) && unpackTeams(n) ? { pass: true } : {}
  }
  held(g, me) {
    for (const [i, s] of g.items) if (s.by === me.id) return i
    return -1
  }
  do_grab(g, me, [i], now) {
    const item = ITEMS[i]
    if (!item) return {}
    const s = g.items.get(i),
      loose = s && !s.by && now - s.at < AWAY,
      at = loose ? s : { x: item[1], z: item[2] }
    if (s?.by && s.by !== me.id) return { back: [said(s.by, 'grab', [i]), said(0, 'lost', [i])] }
    // Something still in the air is wherever it is: only the start of the throw is known.
    if (far(at, me) > (loose && s.from ? 60 : 9) || this.held(g, me) >= 0) return { back: [said(0, 'lost', [i])] }
    g.items.set(i, { by: me.id })
    return { pass: true }
  }
  do_throw(g, me, [x, y, z, ...v], now) {
    const i = this.held(g, me)
    if (i < 0) return {}
    if (far({ x, z }, me) > 5 || Math.hypot(...v) > FASTEST + 6) {
      g.items.set(i, { x: me.x, y: -99, z: me.z, from: 0, at: now })
      return { all: [said(0, 'rest', [i, me.x, -99, me.z, 0])] }
    }
    g.items.set(i, { x, y, z, from: me.id, at: now, fly: { x, y, z, v, at: now, over: 0 } })
    return { pass: true }
  }
  // Something round, sent rolling with a foot.
  do_kick(g, me, [i, x, z, vx, vz], now) {
    const item = ITEMS[i],
      s = g.items.get(i)
    if (!item || s?.by || far({ x, z }, me) > 5 || Math.hypot(vx, vz) > 12) return {}
    if (!s && far({ x: item[1], z: item[2] }, { x, z }) > 3) return {}
    // A kick starts on the ground, and nobody here knows how high that is.
    g.items.set(i, { x, y: -99, z, from: me.id, at: now, fly: { x, y: Infinity, z, v: [vx, 0, vz], at: now, over: 0 } })
    return { pass: true }
  }
  // Out of the air. Whoever catches it says where on their own screen, because that is the flight they were judging. sx and
  // sz are where the throw began, so a late catch can't take the next one. The first to say so has it.
  do_catch(g, me, [i, x, y, z, sx, sz], now) {
    const s = g.items.get(i),
      lost = said(0, 'lost', [i])
    if (s?.by === me.id) return {}
    if (s?.by) return { back: [said(s.by, 'grab', [i]), lost] }
    if (!s?.fly || this.held(g, me) >= 0 || far({ x, z }, me) > 5 || !couldBe(s.fly, [x, y, z], [sx, sz], now))
      return { back: [lost] }
    g.items.set(i, { by: me.id })
    return { pass: true }
  }
  // Whoever threw it says where it stopped, once.
  do_rest(g, me, [i, x, y, z], now) {
    const s = g.items.get(i)
    if (!s || s.by || s.from !== me.id || far(s, { x, z }) > 150) return {}
    Object.assign(s, { x, y, z, from: 0, at: now })
    if (s.fly) s.fly.over = now
    return { pass: true }
  }
  // A guard took it off them, so it is back in its place.
  do_home(g, me, [i]) {
    if (g.items.get(i)?.by !== me.id) return {}
    g.items.delete(i)
    return { pass: true }
  }
  do_draw(g, me, n, now) {
    const i = this.held(g, me),
      piece = unpack(n)
    if (ITEMS[i]?.[0] !== 'marker' || refuse(piece, me.x, me.z) || piece.ink !== ITEMS[i][3]) return {}
    if (!g.ink.has(me.id)) g.ink.set(me.id, new Ink(now))
    if (!g.ink.get(me.id).use(long(piece), now)) return {}
    g.lines.push({ n, at: now, by: me.id })
    if (g.lines.length > MOST) g.lines.shift()
    return { pass: true }
  }
  do_lift(g, me, [i], now) {
    if (i < 0) {
      if (!g.hands.delete(me.id)) return {}
      return { pass: true, all: this.lower(g) }
    }
    if (!Number.isInteger(i) || i >= PLACES || far(this.where(g, now), me) > 8) return {}
    // The place they asked for, or the next free one.
    const taken = new Set([...g.hands].filter(([id]) => id !== me.id).map(([, p]) => p))
    if (taken.size >= PLACES) return {}
    while (taken.has(i)) i = (i + 1) % PLACES
    g.hands.set(me.id, i)
    return { all: [said(me.id, 'lift', [i])] }
  }
  where(g, now) {
    return g.e.up || now - g.e.at < STAY ? g.e : HOME
  }
  do_e(g, me, [x, z, turn, up], now) {
    const { e } = g,
      was = this.where(g, now),
      since = e.up ? now - e.at : 1,
      down = !up
    if (
      !g.hands.has(me.id) ||
      (up && g.hands.size < need([...g.here].filter(id => !me.hidden?.has(id)).length)) ||
      far(was, { x, z }) > PACE * since + 3 ||
      !passes(x, z) ||
      (down && !stands(x, z, this.paths()))
    )
      return { back: [said(0, 'e', [was.x, was.z, was.turn, e.up ? 1 : 0, 0])] }
    if (!e.up) e.ok = { x: was.x, z: was.z }
    Object.assign(e, { x, z, turn, up: !down, at: now })
    if (stands(x, z, this.paths())) e.ok = { x, z }
    return { pass: true }
  }
  // Someone got off, and left what they rode here. It can still roll a little without them.
  do_park(g, me, n) {
    const o = unpackLeft(n)
    if (!o || far(o, me) > 40) return {}
    g.rides = g.rides.filter(q => !o.from || q.from !== o.from)
    g.rides.push(o)
    if (g.rides.length <= LEFT_MOST) return { pass: true }
    const old = g.rides.shift()
    return { pass: true, all: [said(0, 'unpark', [old.x, old.z])] }
  }
  // Someone rode off on one.
  do_unpark(g, me, [x, z]) {
    if (!(far({ x, z }, me) < 12)) return {}
    g.rides = g.rides.filter(q => far(q, { x, z }) > 0.1)
    return { pass: true }
  }
  do_paint(g, me, [i], now) {
    if (!Number.isInteger(i) || i < 0 || i >= COATS || far(this.where(g, now), me) > 8) return {}
    Object.assign(g.e, { paint: i, painted: now })
    return { pass: true }
  }
}
