// How cars drive: in their own lane on the right, one at a time through a junction, stopping for people, the 99 and each
// other. Only the ones near you exist. No drawing here, so tests can run it.
import { Line } from './bus-logic.js'
import { addTo, apart as away, wrap } from '../engine/maths.js'
import { darkOf, sunAt } from '../ground/daylight-logic.js'

export const KINDS = [
  { name: 'hatchback', long: 4.05, wide: 1.76, high: 1.5 },
  { name: 'sedan', long: 4.7, wide: 1.82, high: 1.44 },
  { name: 'suv', long: 4.65, wide: 1.88, high: 1.7 },
  { name: 'van', long: 5.1, wide: 1.98, high: 1.78 },
]
export const NEAR = 40,
  FAR = 300
const PULL = 2,
  BRAKE = 2.6,
  SLAM = 7,
  LOOK = 48,
  STEP = 1.5,
  EDGE = 1.5,
  KERB = 2.7 // metres a car pulls over to let the 99 past

/* ---------- Roads ---------- */
export class Roads {
  constructor(data) {
    this.lanes = data.lanes.map(([flat, limit, next, j, stop, inside, cross, hold, clear], k) => {
      const line = new Line(flat.flatMap((x, i) => (i % 2 ? [] : [[x, flat[i + 1]]])))
      // Most people here drive a little under the limit. The fast roads are kept down, so you can see what is coming.
      return {
        k,
        line,
        v: Math.min(15, (limit / 3.6) * 0.92),
        next,
        j,
        stop: Boolean(stop),
        inside,
        cross,
        hold,
        clear,
      }
    })
    this.links = new Map()
    // Somewhere to put a new car, every 15 m or so.
    this.spots = this.lanes.flatMap(l => {
      const out = []
      if (!l.inside && l.next.length)
        for (let s = 7 + this.clear(l); s < l.line.length - 14 - this.hold(l); s += 15)
          out.push({ ...l.line.at(s), lane: l, s })
      return out
    })
  }
  // Every road you can get to from the end of this one, with the shortest way through the junction.
  ways(lane) {
    if (lane.ways) return lane.ways
    const from = lane.line.at(lane.line.length).yaw,
      found = new Map(),
      go = (at, past, far) => {
        for (const k of at.next) {
          const to = this.lanes[k]
          if (past.includes(to)) continue
          const way = [...past, to],
            long = far + this.link(at, to).line.length
          if (to.inside) {
            if (way.length < 9) go(to, way, long + to.line.length)
          } else if (!(found.get(to)?.long <= long)) {
            const turn = Math.abs(wrap(to.line.at(0).yaw - from))
            found.set(to, { lanes: way, long, turn, odds: 1 + 2.2 * Math.max(0, Math.cos(turn)) })
          }
        }
      }
    go(lane, [], 0)
    const all = [...found.values()],
      on = all.filter(w => w.turn < 2.2)
    // No doubling back inside a junction, or you meet the car behind you. At a dead end there is nothing else to do.
    lane.ways = on.length ? on : all
    return lane.ways
  }
  // Every way through each junction, as points a metre apart.
  through(j) {
    if (!this.paths) {
      this.paths = new Map()
      const add = (j, line, from, to) => {
        for (let s = 0; s <= line.length; s += 1) addTo(this.paths, j, { ...line.at(s), from, to })
      }
      for (const l of this.lanes) {
        if (l.j < 0) continue
        if (l.inside) add(l.j, l.line, l, l)
        for (const k of l.next) {
          const to = this.lanes[k]
          to.start = l.j
          add(l.j, this.link(l, to).line, l, to)
        }
      }
    }
    return this.paths.get(j) ?? []
  }
  // The next two are worked out by build-cars.mjs and saved with the lanes.
  // How far before the end of a lane to wait, so nobody waits in the path of someone else going through.
  hold(lane) {
    if (lane.hold !== undefined) return lane.hold
    const paths = lane.j < 0 || lane.inside ? [] : this.through(lane.j).filter(p => p.from !== lane),
      most = Math.min(16, lane.line.length * 0.6)
    let back = 0
    for (let b = 0; b < most; b += 0.5)
      if (paths.some(p => away(p, lane.line.at(lane.line.length - b)) < 2.3)) back = b + 0.5
    lane.hold = back
    return back
  }
  // The same at the start: how far in the back of a car has to be before it is out of everyone's way.
  clear(lane) {
    if (lane.clear !== undefined) return lane.clear
    this.through(-1)
    const paths = lane.start === undefined ? [] : this.through(lane.start).filter(p => p.to !== lane),
      most = Math.min(16, lane.line.length * 0.6)
    let on = 0
    for (let b = 0; b < most; b += 0.5) if (paths.some(p => away(p, lane.line.at(b)) < 2.3)) on = b + 0.5
    lane.clear = on
    return on
  }
  // The curve from the end of one lane to the start of another.
  link(a, b) {
    const key = a.k * 10000 + b.k
    let l = this.links.get(key)
    if (l) return l
    const p = a.line.at(a.line.length),
      q = b.line.at(0),
      d = away(p, q),
      [px, pz] = [-Math.sin(p.yaw), -Math.cos(p.yaw)],
      [qx, qz] = [-Math.sin(q.yaw), -Math.cos(q.yaw)],
      turn = Math.abs(wrap(q.yaw - p.yaw)),
      pull = d * (turn > 2.5 ? 1.3 : 0.38),
      points = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10,
        [e, f, g, h] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
      points.push([
        e * p.x + f * (p.x + px * pull) + g * (q.x - qx * pull) + h * q.x,
        e * p.z + f * (p.z + pz * pull) + g * (q.z - qz * pull) + h * q.z,
      ])
    }
    const line = new Line(points),
      tight = turn < 0.12 ? 99 : line.length / turn
    l = { line, v: Math.min(a.v, b.v, Math.max(2.4, Math.sqrt(2.4 * tight))), j: a.j, link: true, stop: a.stop }
    this.links.set(key, l)
    return l
  }
}

/* ---------- Traffic ---------- */
// Each moment, update(dt, around) moves everyone. `around` is what drivers can see:
//   you      { x, z }: cars live within FAR metres of this
//   people   [{ x, z, vx, vz }], everyone on foot or on wheels
//   bus      null, or { body: [{ x, z, yaw }], ahead: [{ x, z, yaw }] }: where the 99 is, and where it is about to be
//   want     how many cars there should be
//   hidden   (x, z) => true if you would not see a car appear there
// Is this person on the crossing, or walking up to it? crossing: its middle, and which way the road goes there.
function isCrossing(p, crossing) {
  const [fx, fz] = [-Math.sin(crossing.yaw), -Math.cos(crossing.yaw)],
    [x, z] = [p.x - crossing.x, p.z - crossing.z],
    along = Math.abs(x * fx + z * fz),
    side = x * -fz + z * fx,
    step = p.vx * -fz + p.vz * fx
  if (along >= 2.4) return false
  return Math.abs(side) < 4 || (Math.abs(side) < 8.5 && step * side < -0.4 * Math.abs(side))
}

export class Traffic {
  constructor(roads, random = Math.random) {
    this.roads = roads
    this.random = random
    this.cars = []
    this.wait = 0
    this.last = null
    this.id = 0
  }
  add(lane, s) {
    const kind = Math.floor(this.random() ** 1.3 * KINDS.length),
      car = {
        id: ++this.id,
        kind,
        long: KINDS[kind].long,
        colour: Math.floor(this.random() * 10),
        // pieces[0] is the road just left behind, so the back of the car still has somewhere to be.
        pieces: [null, lane],
        s,
        v: lane.v * 0.7,
        claim: null,
        came: 0,
        held: 0,
        brake: false,
        why: '',
        aside: 0, // metres right of its lane
        body: [{}, {}, {}],
      }
    this.plan(car)
    this.place(car)
    this.cars.push(car)
    return car
  }
  // Decide the way for the next stretch.
  plan(car) {
    let left = car.pieces[1].line.length - car.s
    for (let i = 2; i < car.pieces.length; i++) left += car.pieces[i].line.length
    while (left < 70) {
      const lane = car.pieces.at(-1)
      const ways = this.roads.ways(lane)
      if (!ways.length) return
      let pick = this.random() * ways.reduce((a, w) => a + w.odds, 0),
        i = 0
      while (i < ways.length - 1 && (pick -= ways[i].odds) > 0) i++
      let from = lane
      for (const to of ways[i].lanes) {
        const link = this.roads.link(from, to)
        car.pieces.push(link, to)
        left += link.line.length + to.line.length
        from = to
      }
    }
  }
  // The spot d metres in front of the bumper, or behind it.
  at(car, d, out = {}) {
    let i = 1,
      s = car.s + d
    if (s < 0 && car.pieces[0]) return car.pieces[0].line.at(car.pieces[0].line.length + s, out)
    while (s > car.pieces[i].line.length && i < car.pieces.length - 1) s -= car.pieces[i++].line.length
    if (s < 0) {
      // Nothing behind a car that has just appeared, so carry on straight back.
      car.pieces[i].line.at(0, out)
      out.x -= Math.sin(out.yaw) * s
      out.z -= Math.cos(out.yaw) * s
      return out
    }
    return car.pieces[i].line.at(s, out)
  }
  place(car) {
    this.at(car, -0.4, car.body[0])
    this.at(car, -car.long / 2, car.body[1])
    this.at(car, 0.4 - car.long, car.body[2])
    if (car.aside)
      for (const p of car.body) {
        p.x += Math.cos(p.yaw) * car.aside
        p.z -= Math.sin(p.yaw) * car.aside
      }
    car.x = car.body[1].x
    car.z = car.body[1].z
    car.yaw = Math.atan2(car.body[2].x - car.body[0].x, car.body[2].z - car.body[0].z)
  }

  update(dt, around) {
    const { you, want, hidden = () => true } = around
    const fresh = !this.last || away(you, this.last) > 60
    this.last = { x: you.x, z: you.z }
    this.cars = this.cars.filter(c => {
      if (c.done || away(c, you) > FAR) return false
      // Nobody sees the end of a long queue go home.
      return !(c.held > 25 && hidden(c.x, c.z))
    })
    if (fresh || (this.wait -= dt) <= 0) {
      this.wait = 0.35
      const extra = this.cars.length - want
      if (extra > 1) this.cars = this.cars.filter((c, i) => i || !hidden(c.x, c.z))
      for (let n = fresh ? want : 1; n > 0 && this.cars.length < want; n--) this.arrive(around, fresh)
    }
    for (const car of this.cars) this.look(car, around)
    for (const car of this.cars) this.pullOver(car, around.bus, dt)
    for (const car of this.cars) this.drive(car, dt)
  }
  // The 99 keeps to the clock and brakes for nobody. Whoever it is coming up behind stops at the side until it is past,
  // unless they are already going through a junction: then they are soon out of its way.
  pullOver(car, bus, dt) {
    const reach = car.aside ? KERB + 1 : 2.2,
      blocks = p => car.body.some(c => away(c, p) < reach) && Math.cos(p.yaw - car.yaw) > 0.8,
      over =
        Boolean(bus) &&
        away(car, bus.body[0]) < 80 &&
        (car.aside > 0 || !car.claim) &&
        (bus.ahead.some(blocks) || bus.body.some(blocks))
    if (over) {
      car.gap = 0
      car.why = 'bus'
    }
    car.aside = over ? Math.min(KERB, car.aside + 2.4 * dt) : Math.max(0, car.aside - 1.5 * dt)
  }
  arrive({ you, bus, hidden = () => true }, fresh) {
    const { spots } = this.roads
    for (let n = 0; n < 60; n++) {
      const p = spots[Math.floor(this.random() * spots.length)],
        d = away(p, you)
      if (d > FAR - 20 || d < (fresh ? NEAR : 130) || (!fresh && d < 230 && !hidden(p.x, p.z))) continue
      if (this.cars.some(c => away(c, p) < 16) || bus?.body.some(b => away(b, p) < 24)) continue
      if (bus?.ahead.some(b => away(b, p) < 12)) continue
      return this.add(p.lane, p.s)
    }
    return null
  }

  // How much clear road there is, and why it ends.
  look(car, { people, bus }) {
    const see = Math.min(LOOK, 9 + (car.v * car.v) / (2 * BRAKE) + car.v),
      road = [],
      close = o => Math.abs(o.x - car.x) < see + 8 && Math.abs(o.z - car.z) < see + 8
    for (let d = 0; d <= see; d += STEP) road.push(this.at(car, d))
    car.gap = Infinity
    car.asks = null
    car.why = ''
    const until = (gap, why) => {
      if (gap < car.gap) {
        car.gap = gap
        car.why = why
      }
    }
    const first = (x, z, wide) => {
      for (let i = 0; i < road.length; i++) if (Math.hypot(road[i].x - x, road[i].z - z) < wide) return i * STEP
      return Infinity
    }
    const folk = people.filter(close)
    for (const p of folk) {
      until(first(p.x, p.z, 1.75) - 2.2, 'person')
      // Someone stepping out: where they will be in a second counts too.
      if (Math.hypot(p.vx, p.vz) > 0.5) until(first(p.x + p.vx, p.z + p.vz, 1.5) - 2.4, 'person')
    }
    for (const o of this.cars) {
      if (o === car || !close(o)) continue
      const facing = Math.cos(o.yaw - car.yaw)
      for (const p of o.body) until(first(p.x, p.z, facing < -0.7 ? 1.3 : 1.65) - 2.4, 'car')
    }
    if (bus) for (const p of bus.body) if (close(p)) until(first(p.x, p.z, 2.3) - 2.6, 'bus')

    // The junction this car is already going through ends here. The next one has to wait until it is out.
    const mine = car.claim ? car.pieces.indexOf(car.claim.out) : 0
    let d = -car.s
    for (let i = 1; i < car.pieces.length && d < see + 16; i++) {
      const piece = car.pieces[i],
        end = d + piece.line.length
      for (const s of piece.cross ?? []) {
        if (d + s < 0.5 || d + s > see) continue
        const crossing = piece.line.at(s)
        if (folk.some(p => isCrossing(p, crossing))) until(d + s - 3.2, 'crossing')
      }
      if (piece.link && piece.j >= 0 && d > -0.5 && i >= mine) {
        // Whoever is behind another car waits their turn.
        const line = d - this.roads.hold(car.pieces[i - 1])
        if (line > see) break
        if (car.claim || car.gap < line + 2 || !this.enter(car, i, line, bus)) until(line - 0.4, 'junction')
        break
      }
      d = end
    }
  }
  // May this car go into the junction that starts at pieces[i], d metres ahead?
  enter(car, i, d, bus) {
    if (car.pieces[i].stop && !(car.came === car.pieces[i] && car.rest > 0.7)) {
      // A full stop first.
      if (d < 1.4 && car.v < 0.3) {
        if (car.came !== car.pieces[i]) car.rest = 0
        car.came = car.pieces[i]
      }
      return false
    }
    if (d > 7 + (car.v * car.v) / (2 * BRAKE)) return false
    // All the way through, up to the first lane that is a proper road again.
    // Each point knows how far along the way it is, so the part already driven is free again.
    const points = [],
      from = car.pieces[i - 1],
      { j } = car.pieces[i]
    let n = i,
      far = d
    const add = (line, a, b) => {
      for (let s = a; s < b; s += 1.2) points.push({ ...line.at(s), far: far + s - a })
      far += b - a
    }
    add(from.line, from.line.length - this.roads.hold(from), from.line.length)
    while (n < car.pieces.length && (car.pieces[n].link || car.pieces[n].inside)) {
      add(car.pieces[n].line, 0, car.pieces[n].line.length)
      n++
    }
    const out = car.pieces[n]
    if (out) add(out.line, 0, Math.min(out.line.length, 5))
    // A car from the same lane is only in the way if it is coming back the other way.
    const against = list => list.some(a => points.some(b => away(a, b) < 2.5 && Math.cos(a.yaw - b.yaw) < -0.3))
    const meets = (list, r, gone = -Infinity) => list.some(a => (a.far ?? 0) > gone && points.some(b => away(a, b) < r))
    if (bus && (meets(bus.body, 3) || meets(bus.ahead, 3.2))) return false
    let free = true
    for (const o of this.cars) {
      if (o === car) continue
      // No room to get out on the far side: stay out, or everybody is stuck.
      if (out && o.pieces[1] === out && o.s - o.long < car.long + 2 + this.roads.clear(out) && o.v < 2) return false
      if (out && o.claim?.out === out && o.v < 1 && o.pieces[1] !== o.claim.from) return false
      if (
        o.claim?.j === j &&
        (o.claim.from === from ? against(o.claim.points) : meets(o.claim.points, 2.5, o.claim.gone - o.long - 1))
      )
        free = false
    }
    car.asks = { j, from, points }
    if (!free) return false
    // Whoever has waited much longer goes first.
    for (const o of this.cars)
      if (o.asks?.j === j && o !== car && o.held > car.held + 5 && o.asks.from !== from && meets(o.asks.points, 2.5))
        return false
    car.claim = { j, from, points, out, gone: 0 }
    car.asks = null
    return true
  }

  drive(car, dt) {
    if (car.came) car.rest = (car.rest ?? 0) + dt
    let want = car.pieces[1].v,
      d = -car.s
    // Slow down in time for a bend.
    for (let i = 1; i < car.pieces.length && d < LOOK; i++) {
      if (d > 0) want = Math.min(want, Math.sqrt(car.pieces[i].v ** 2 + 2 * BRAKE * d))
      d += car.pieces[i].line.length
    }
    want = Math.min(want, Math.sqrt(2 * BRAKE * Math.max(0, car.gap - 0.2)))
    const was = car.v
    car.v = want > car.v ? Math.min(want, car.v + PULL * dt) : Math.max(want, car.v - SLAM * dt)
    if (car.v < 0.05 && want < 0.05) car.v = 0
    // The lights come on for braking, not for lifting off a little.
    car.brake = car.v < 0.2 || was - car.v > 0.9 * dt
    car.held = car.v < 0.2 && car.why !== 'person' && car.why !== 'crossing' ? car.held + dt : 0
    car.s += car.v * dt
    while (car.s > car.pieces[1].line.length) {
      if (car.pieces.length < 3) {
        car.done = true
        break
      }
      car.s -= car.pieces[1].line.length
      car.pieces.shift()
      car.came = 0
      car.rest = 0
    }
    const { claim } = car
    if (claim) {
      claim.gone += car.v * dt
      const at = car.pieces.indexOf(claim.out)
      // Let go once the back bumper is out, or if something is in the way before even getting in.
      if (
        at < 1 ||
        (at === 1 && car.s > Math.min(car.long + EDGE + this.roads.clear(claim.out), claim.out.line.length - 0.5))
      )
        car.claim = null
      else if (
        car.pieces[1] === claim.from &&
        car.held > 2 &&
        car.s < claim.from.line.length - this.roads.hold(claim.from)
      )
        car.claim = null
    }
    this.plan(car)
    this.place(car)
  }
}

/* ---------- How many, and when it is dark ---------- */
// Cars for each kilometre of lane around you. busy and wave come from crowd-plan.js, both 0 to 1.
export const howMany = (km, busy, wave, most) => Math.min(most, Math.round(km * (0.3 + 4.2 * busy + 2.6 * wave)))
// 0 by day and 1 at night, from the real sun over campus. ms is a normal timestamp. The sums are in daylight-logic.js.
const sun = {}
export const darkness = ms => darkOf(sunAt(ms, sun).elevation)
