// Moves the crowd. Every group slides along the paths on a timetable that costs next to nothing. Near you they become people
// who keep right, step around each other, players, trunks and lamp posts, and stop to talk, sit or queue. No drawing here.
//
// Where a group is depends on the clock and its trip alone, never on frames drawn or where you stand, so it is the same on
// every player's screen. Its people keep up with it, and only their last steps differ. Nothing here may use Math.random().
import { PACE } from './crowd-plan.js'
import { addTo, chance, clamp, length, mix, wrap } from '../engine/maths.js'

export const WALK = 0,
  TALK = 1,
  SIT = 2,
  QUEUE = 3,
  LEAVE = 4,
  ENTER = 5,
  LIMP = 6,
  GOTO = 7
const CELL = 8,
  X0 = -1500,
  Z0 = -1300,
  WIDE = 512,
  BUCKETS = 2048,
  BODY = 0.3,
  OUT = 1.4, // m/s through a door, at most
  EARLY = 1 / 60, // minutes before they set off that a group may be at the door
  LONGEST = 34, // minutes. Nobody is out for longer than this
  FULL = 0.9, // how much of the crowd's places the ones far off may fill
  LOST = 8 // metres from where they should be. Further than that, they are put back when you aren't looking

/* ---------- Walls and posts, in squares, for quick lookups ---------- */
export class Solid {
  constructor(walls) {
    const w = [],
      t = [],
      seen = new Set()
    for (const c of walls.cells.values()) {
      for (const { w: s, b } of c.walls)
        if (!seen.has(s)) {
          seen.add(s)
          w.push([
            Math.min(s.a.x, s.b.x) - 1,
            Math.max(s.a.x, s.b.x) + 1,
            Math.min(s.a.y, s.b.y) - 1,
            Math.max(s.a.y, s.b.y) + 1,
            s.a.x,
            s.a.y,
            s.b.x,
            s.b.y,
            s.nx,
            s.nz,
            s.len,
          ])
        }
      for (const [x, z, r] of c.trunks) t.push([x - r - 2, x + r + 2, z - r - 2, z + r + 2, x, z, r])
    }
    this.walls = this.sort(w, 7)
    this.posts = this.sort(t, 3)
  }
  sort(list, n) {
    const start = new Int32Array(WIDE * WIDE + 1),
      each = f =>
        list.forEach((o, i) => {
          for (
            let a = Math.max(0, Math.floor((o[0] - X0) / CELL));
            a <= Math.min(WIDE - 1, Math.floor((o[1] - X0) / CELL));
            a++
          )
            for (
              let b = Math.max(0, Math.floor((o[2] - Z0) / CELL));
              b <= Math.min(WIDE - 1, Math.floor((o[3] - Z0) / CELL));
              b++
            )
              f(b * WIDE + a, i)
        })
    each(c => {
      start[c + 1]++
    })
    for (let i = 0; i < WIDE * WIDE; i++) start[i + 1] += start[i]
    const at = start.slice(),
      items = new Int32Array(start[WIDE * WIDE]),
      data = new Float32Array(list.length * n)
    each((c, i) => {
      items[at[c]++] = i
    })
    list.forEach((o, i) => {
      for (let k = 0; k < n; k++) data[i * n + k] = o[4 + k]
    })
    return { start, items, data }
  }
  cell(x, z) {
    const a = Math.floor((x - X0) / CELL),
      b = Math.floor((z - Z0) / CELL)
    return a < 0 || b < 0 || a >= WIDE || b >= WIDE ? -1 : b * WIDE + a
  }
  // Keep a body out of walls and off posts. Same rule as the player.
  push(p, posts = true) {
    const c = this.cell(p.x, p.z)
    if (c < 0) return
    for (let pass = 0; pass < 2; pass++) {
      const { start, items, data } = this.walls
      for (let k = start[c]; k < start[c + 1]; k++) {
        const i = items[k] * 7,
          ax = data[i],
          az = data[i + 1],
          dx = data[i + 2] - ax,
          dz = data[i + 3] - az,
          len = data[i + 6]
        const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (len * len))),
          ox = p.x - ax - dx * t,
          oz = p.z - az - dz * t,
          d = Math.sqrt(ox * ox + oz * oz)
        if (d >= BODY) continue
        const side = ox * data[i + 4] + oz * data[i + 5]
        if (side > -0.8) {
          const m = BODY - (side >= 0 ? d : -d)
          p.x += data[i + 4] * m
          p.z += data[i + 5] * m
        }
      }
    }
    if (!posts) return
    const { start, items, data } = this.posts
    for (let k = start[c]; k < start[c + 1]; k++) {
      const i = items[k] * 3,
        dx = p.x - data[i],
        dz = p.z - data[i + 1],
        r = data[i + 2] + 0.24,
        d = dx * dx + dz * dz
      if (d < r * r) {
        const l = Math.sqrt(d) || 0.01
        p.x += (dx / l) * (r - l)
        p.z += (dz / l) * (r - l)
      }
    }
  }
  // Is there space to stand here?
  clear(x, z, r = 0.5) {
    const c = this.cell(x, z)
    if (c < 0) return false
    const w = this.walls,
      t = this.posts
    for (let k = w.start[c]; k < w.start[c + 1]; k++) {
      const i = w.items[k] * 7,
        d = w.data,
        dx = d[i + 2] - d[i],
        dz = d[i + 3] - d[i + 1],
        u = Math.max(0, Math.min(1, ((x - d[i]) * dx + (z - d[i + 1]) * dz) / (d[i + 6] * d[i + 6])))
      if (length(x - d[i] - dx * u, z - d[i + 1] - dz * u) < r) return false
    }
    for (let k = t.start[c]; k < t.start[c + 1]; k++) {
      const i = t.items[k] * 3
      if (length(x - t.data[i], z - t.data[i + 1]) < r + t.data[i + 2]) return false
    }
    return true
  }
}

/* ---------- The crowd ---------- */
const turnTo = (from, to, most) => from + clamp(wrap(to - from), -most, most)
// Every field is named here, and those with fractions start with one. That way the browser keeps all of them in one shape
// and can change numbers in place. Fields added later made hundreds of shapes and a third of a megabyte of rubbish a frame.
const FRACTION = 0.5
class Person {
  id = 0
  look = 0
  group = null
  slot = 0 // which of the group
  alive = false
  gone = false // to be cleared away this step
  // Where, and how they are moving. s is their own steering, w is shoves from outside, v is both.
  x = FRACTION
  y = FRACTION
  z = FRACTION
  yaw = FRACTION
  vx = FRACTION
  vz = FRACTION
  wx = FRACTION
  wz = FRACTION
  sx = FRACTION
  sz = FRACTION
  speed = FRACTION
  pace = FRACTION
  phase = FRACTION // of the stride
  tall = FRACTION
  d2 = FRACTION // from you, squared
  // Along the network: s metres down path e from point a, heading for the foot of the tree
  e = -1
  a = 0
  s = FRACTION
  went = FRACTION
  tree = null
  stop = -1
  goal = -1
  stage = 0 // as in their group, but it stays even until they walk on
  // What they are up to
  mode = WALK
  back = WALK // what they were doing when they fell
  then = WALK // what they do when they reach tx, tz
  until = FRACTION
  tx = FRACTION
  tz = FRACTION
  face = FRACTION
  spot = -1 // their place in the queue
  last = FRACTION // when they last steered
  mark = FRACTION // and when we last checked that they were getting anywhere
  stuck = FRACTION
  ghost = FRACTION
  jams = 0
  free = false // off before the rest of their group, so not kept back
  fresh = 0
  stagger = FRACTION
  hop = FRACTION
  fade = FRACTION
  leaving = false
  // For crowd.js
  pose = ''
  act = ''
  near = null
  called = ''
  dressed = 0
  row = 0
  gx = FRACTION
  gz = FRACTION
  rank = FRACTION
  keep = false
  waved = FRACTION
  pair = false // in an emote for two with you, and pairs.js says where they stand
  chat = FRACTION // a player is talking to them until then
  to = null // and this is who
  talking = false // they are the one who answers, not a friend who waits
}
// Which student this is, the same number on every screen: from their trip and their place in the group. Never 0.
export const idOf = (group, slot) => mix(group.seed, slot) >>> 2 || 1
// How someone has to bend their way this moment: to one side, slower, and pushed by (x, z). Kept to save making one each time.
const bend = { side: 0, slow: 1, x: 0, z: 0 }

export class Crowd {
  constructor(net, plan, solid, { most = 300, reach = 220, seen = () => false, event = () => {} } = {}) {
    Object.assign(this, { net, plan, solid, most, reach, seen, event })
    this.groups = []
    this.people = []
    this.spare = []
    this.heads = new Int16Array(BUCKETS)
    this.next = new Int16Array(1024)
    this.now = 0
    this.t = NaN
    this.turn = 0
    this.crowded = 0
    this.frame = 0
    this.tally = new Float32Array(Math.ceil(reach / 10) + 1)
    this.full = reach
    this.thin = 1
    this.minute = -1
    this.source = 0
    this.batch = []
    this.booked = new Map() // who is at each bench and stop, and when
    this.beside = new Map()
    this.players = []
    this.aim = { x: FRACTION, z: FRACTION }
    this.way = { x: FRACTION, z: FRACTION, pace: FRACTION, solid: true }
  }
  /* ----- groups on their timetable ----- */
  // A trip goes through stages: 0 on the way to a bench or a talk, 1 there, 2 on the way to a door or a stop, 3 waiting for
  // the bus, 4 on the way to the nearest building because it never came. Most trips are only stage 2.
  goal({ stage, bench, stop, goal }) {
    if (stage === 0 && bench >= 0) return this.plan.seats[bench].node
    return stop >= 0 && stage < 4 ? this.plan.halts[stop].node : this.net.doors[goal].node
  }
  begin(trip) {
    const door = this.net.doors[trip.door],
      { node } = door,
      group = Object.assign(trip, {
        stage: trip.bench >= 0 || trip.talk ? 0 : 2,
        tree: null,
        node,
        e: -1,
        s: 0,
        went: 0,
        clock: trip.start, // the time it is where it says it is
        // Seconds until the first of them is on the path.
        hold:
          Math.max(0, length(door.x - this.net.x[node], door.z - this.net.z[node]) - 0.85) / Math.min(trip.pace, OUT),
        wait: 0, // seconds left of a stay
        far: 0, // from you, when everyone was last put in their place
        first: 0, // how many are ahead of them in the queue
        live: 0,
        hidden: false,
        over: false,
        leaving: false,
        ring: false,
        rx: 0,
        rz: 0,
        booking: null,
      })
    this.setOff(group, trip.start + group.hold / 60)
    return group
  }
  // The next way, from the time t on. Everyone can tell from the trip when they will be at a bench or a stop.
  setOff(group, t) {
    const { net, plan } = this,
      goal = this.goal(group)
    group.tree = net.tree(goal)
    group.e = -1
    const bench = group.stage === 0 && group.bench >= 0
    if (!bench && !(group.stage === 2 && group.stop >= 0)) return
    let seconds = 0
    for (let n = group.node, e; (e = group.tree[n]) >= 0; n = net.other(e, n))
      seconds += net.len[e] / (group.pace * PACE[net.kind[e]])
    const since = t + seconds / 60
    group.booking = { seed: group.seed, size: group.size, since, leaves: since + this.stay(group) / 60 }
    addTo(this.booked, bench ? plan.seats[group.bench] : plan.halts[group.stop], group.booking)
  }
  // How many seconds they stay at the end of the way they are on.
  stay(group) {
    return group.stage < 2 ? group.dwell : 60 + (group.seed % 113)
  }
  // Is somebody on their bench when they get there?
  benchTaken({ bench, booking }) {
    return this.booked
      .get(this.plan.seats[bench])
      .some(b => b !== booking && b.since < booking.since && b.leaves > booking.since)
  }
  // How many are in the queue ahead of them.
  aheadOf({ stop, booking }) {
    let n = 0
    for (const b of this.booked.get(this.plan.halts[stop]) ?? [])
      if (b.leaves > this.t && (b.since < booking.since || (b.since === booking.since && b.seed < booking.seed)))
        n += b.size
    return n
  }
  // Brings a group to where it is at time t. In one step or in a hundred, it ends up in the same place.
  moveOn(group, t) {
    const { net } = this
    let seconds = (t - group.clock) * 60
    if (seconds <= 0 || group.over) return
    group.clock = t
    if (group.hold > 0) {
      const k = Math.min(seconds, group.hold)
      group.hold -= k
      seconds -= k
    }
    while (seconds > 0 && !group.over) {
      if (group.stage % 2) {
        const k = Math.min(seconds, group.wait)
        group.wait -= k
        seconds -= k
        if (group.wait > 0) return
        this.leaveStay(group)
        this.setOff(group, t - seconds / 60)
      }
      if (group.e < 0) {
        group.e = group.tree[group.node]
        group.s = 0
        if (group.e < 0) {
          this.arrived(group, t - seconds / 60)
          continue
        }
      }
      const pace = group.pace * PACE[net.kind[group.e]],
        left = net.len[group.e] - group.s,
        go = Math.min(left, pace * seconds)
      if (group.stage === 0 && group.talk && group.went + go >= group.talk) {
        const last = group.talk - group.went
        group.s += last
        group.went = group.talk
        seconds -= last / pace
        this.arrived(group)
        continue
      }
      group.s += go
      group.went += go
      seconds -= go / pace
      if (go >= left - 1e-4) {
        group.node = net.other(group.e, group.node)
        group.e = -1
      }
    }
  }
  // At the end of a way: stay a while, wait for the bus, or be done.
  arrived(group, t) {
    if (group.stage === 0 && group.bench >= 0 && this.benchTaken(group)) {
      group.stage = 2
      this.setOff(group, t)
    } else if (group.stage === 0 || (group.stage === 2 && group.stop >= 0)) {
      group.wait = this.stay(group)
      group.stage++
      if (group.stage === 3) group.first = this.aheadOf(group)
    } else group.over = true
  }
  leaveStay(group) {
    if (group.stage === 3) {
      group.goal = this.nextTo(group.stop)
      group.stop = -1
    }
    group.stage++
  }
  // The door nearest to a stop, but not right behind it. For when the bus never comes.
  nextTo(stop) {
    let best = this.beside.get(stop)
    if (best !== undefined) return best
    const { x, z } = this.plan.halts[stop]
    let far = Infinity
    best = 0
    this.net.doors.forEach((d, i) => {
      const k = length(d.x - x, d.z - z)
      if (k > 25 && k < far) {
        far = k
        best = i
      }
    })
    this.beside.set(stop, best)
    return best
  }
  spotOf(group, out) {
    const { net } = this
    if (group.e < 0) {
      out.x = net.x[group.node]
      out.z = net.z[group.node]
      return out
    }
    const o = net.other(group.e, group.node),
      k = group.s / net.len[group.e]
    out.x = net.x[group.node] + (net.x[o] - net.x[group.node]) * k
    out.z = net.z[group.node] + (net.z[o] - net.z[group.node]) * k
    return out
  }
  // Start over at a new time: every trip there would be by now, and how far it would have got.
  replan(t) {
    this.groups.length = 0
    this.batch.length = 0
    this.booked.clear()
    this.t = t
    this.minute = Math.floor(t) + 1
    this.source = 0
    // Every trip is known before anyone gets anywhere, or two groups could end up on one bench.
    const trips = []
    for (let m = Math.floor(t) - LONGEST; m <= Math.floor(t); m++) this.plan.departures(m, 0, undefined, trips)
    for (const trip of trips) this.begin(trip)
    for (const group of trips) {
      this.moveOn(group, t)
      if (!group.over) this.groups.push(group)
    }
    this.clearBookings()
  }
  // You are somewhere else, or it is another time. Everyone near you is put where they should be.
  reset(t, px, pz) {
    for (const person of this.people) this.drop(person)
    this.people.length = 0
    if (!(Math.abs(t - this.t) < 0.5)) this.replan(t)
    this.t = t
    this.tally.fill(0)
    const near = []
    for (const group of this.groups) {
      group.live = 0
      group.hidden = group.leaving = false
      if (group.start <= t) this.moveOn(group, t)
      this.spotOf(group, this.aim)
      const d = length(this.aim.x - px, this.aim.z - pz)
      if (group.start > t || d >= this.reach) continue
      group.far = d
      near.push(group)
      this.tally[Math.floor(d / 10)] += group.size
    }
    this.share()
    // The closest first, as there may not be room for everyone.
    for (const group of near.sort((a, b) => a.far - b.far))
      if (!group.over) {
        if (group.stage === 3) group.first = this.aheadOf(group)
        this.meet(group, px, pz)
        if (group.live) for (let i = 1; i <= group.live; i++) this.people.at(-i).fade = 1
      }
  }
  clearBookings() {
    for (const [place, list] of this.booked) {
      const left = list.filter(b => b.leaves > this.t)
      if (left.length) this.booked.set(place, left)
      else this.booked.delete(place)
    }
  }
  // Too many to draw? Show everyone close by, and thin out the ones further off.
  share() {
    const { tally, most } = this
    let sum = 0,
      all = 0,
      i = 0
    for (const n of tally) all += n
    while (i < tally.length && (i < 5 || sum + tally[i] < most * 0.74)) sum += tally[i++]
    this.crowded = all
    this.full = i * 10
    this.thin = all > sum ? Math.max(0, Math.min(1, (most * FULL - sum) / (all - sum))) : 1
    tally.fill(0)
  }

  /* ----- groups turning into people, and back ----- */
  meet(group, px, pz) {
    this.spotOf(group, this.aim)
    const d = length(this.aim.x - px, this.aim.z - pz)
    if (d >= this.reach) {
      group.hidden = false
      return
    }
    this.tally[Math.floor(d / 10)] += group.size
    if (group.live) return
    // Whoever was left out fades in far away, or turns up where you are not looking.
    const share = d < this.full ? 1 : this.thin
    if (group.hidden && (group.rank > share || d < 20 || (d < 40 && this.seen(this.aim.x, this.aim.z)))) return
    group.hidden = false
    // The last places are kept for people close by, or two players side by side would see different ones left out.
    const room = d < this.full ? this.most : this.most * FULL
    if (group.rank > share || this.people.length + group.size > room) {
      group.hidden = true
      return
    }
    this.turnIntoPeople(group)
  }
  turnIntoPeople(group) {
    const justLeft = group.hold > 0 || group.start > this.t,
      r = chance(group.seed)
    group.live = group.size
    for (let i = 0; i < group.size; i++) {
      const person = this.spare.pop() ?? new Person()
      Object.assign(person, {
        id: idOf(group, i),
        group,
        slot: i,
        pace: group.pace,
        until: 0,
        ghost: 0,
        stagger: 0,
        hop: 0,
        jams: 0,
        near: null,
        last: this.now,
        alive: true,
        gone: false,
        fade: justLeft ? 1 : 0,
        leaving: false,
        phase: r() * 6,
        look: Math.floor(r() * 0x7fffffff),
        tall: 0.925 + r() * 0.13,
        pose: group.size === 1 && !group.hurry && r() < 0.24 ? 'phone' : '',
        waved: 0,
        pair: false,
        chat: 0,
        to: null,
      })
      this.place(person)
      this.people.push(person)
    }
  }
  // Puts someone where their group's timetable has them.
  place(person) {
    const { group } = person,
      { stage, stop, goal, tree } = group,
      back = Math.min(this.behind(group, group.e, person.slot), group.s),
      stays = stage % 2
    Object.assign(person, {
      stop,
      goal,
      tree,
      stage: stage - stays,
      mode: WALK,
      spot: -1,
      stuck: 0,
      mark: this.now,
      free: false,
    })
    Object.assign(person, { e: group.e, a: group.node, s: group.s - back, went: group.went - back })
    person.vx = person.vz = person.wx = person.wz = person.sx = person.sz = person.speed = 0
    if (group.hold > 0 || group.start > this.t) return this.comeOut(person)
    this.along(person, 0)
    person.x = this.aim.x
    person.z = this.aim.z
    if (stays) {
      this.arrive(person)
      person.x = person.tx
      person.z = person.tz
      person.yaw = person.face
      this.settled(person)
    } else {
      this.along(person, 1.5)
      person.yaw = Math.atan2(-(this.aim.x - person.x), -(this.aim.z - person.z))
      person.vx = -Math.sin(person.yaw) * person.pace
      person.vz = -Math.cos(person.yaw) * person.pace
      person.speed = person.pace
    }
    if (person.mode !== SIT) this.solid.push(person)
  }
  // At the door, about to walk to the nearest path. The others in the group follow one after the other.
  comeOut(person) {
    const { group } = person,
      door = this.net.doors[group.door],
      dx = this.net.x[group.node] - door.x,
      dz = this.net.z[group.node] - door.z,
      l = length(dx, dz) || 1,
      seconds = (this.t - group.start) * 60 - person.slot * 0.7, // since this one left
      out = Math.min(Math.max(0, seconds) * Math.min(group.pace, OUT), Math.max(0, l - 0.85)) - 0.35
    person.mode = LEAVE
    person.until = this.now - Math.min(0, seconds)
    person.x = door.x + (dx / l) * out
    person.z = door.z + (dz / l) * out
    person.yaw = Math.atan2(-dx, -dz)
  }
  drop(person) {
    if (!person.alive) return
    person.alive = false
    if (person.near) this.event(person, 'gone')
    const group = person.group
    person.group = person.tree = person.to = null
    if (group) group.live--
    if (group && person.gone && !group.live) group.over = true
    this.spare.push(person)
  }
  // Everyone in the group has walked out of range, so only its timetable is left.
  part(group) {
    for (let i = this.people.length - 1; i >= 0; i--) {
      if (this.people[i].group !== group) continue
      this.people[i].group = null
      this.remove(i)
    }
    group.live = 0
    group.hidden = false
  }
  // Has the whole group gone out of range, or become one too many, far off?
  watch(group) {
    let away = true,
      dim = true,
      d2 = 0
    for (const person of this.people)
      if (person.group === group) {
        if (person.d2 < (this.reach + 12) ** 2 || person.mode === LIMP) away = false
        if (person.fade > 0 || person.mode !== WALK) dim = false
        d2 = Math.max(d2, person.d2)
      }
    const d = Math.sqrt(d2)
    if (d < this.reach) this.tally[Math.floor(d / 10)] += group.live
    if (away) return this.part(group)
    if (dim && group.leaving) {
      group.leaving = false
      this.part(group)
      group.hidden = true
      return
    }
    // A lower graphics level can leave more people than there is room for. Then the ones to go are picked closer by too.
    const over = this.people.length > this.most * FULL || group.leaving,
      edge = this.full + 15,
      extra = d > (over ? edge : Math.max(110, edge)) && group.rank > this.thin * 1.2 + 0.03
    if (extra !== Boolean(group.leaving)) {
      group.leaving = extra
      for (const person of this.people) if (person.group === group) person.leaving = extra
    }
  }
  remove(i) {
    const person = this.people[i],
      last = this.people.pop()
    if (i < this.people.length) this.people[i] = last
    this.drop(person)
  }

  /* ----- seats and queues ----- */
  // A person has reached the bench, the bus stop, or the place where the group stops to talk.
  arrive(person) {
    const { group } = person
    this.moveOn(group, this.t)
    // The others have been and gone, or the bench was full.
    if (group.stage > person.stage + 1) return this.goOn(person)
    if (person.stage) this.arriveAtStop(person)
    else if (group.bench < 0) this.arriveToTalk(person)
    else if (this.benchTaken(group)) this.goOn(person)
    else this.arriveAtBench(person)
  }
  // Take the last few steps, for so many seconds at most.
  settle(person, then, seconds) {
    person.then = then
    person.mode = GOTO
    person.until = this.now + seconds
  }
  // And there they are, until the group moves on.
  settled(person) {
    const { group, stage } = person
    this.moveOn(group, this.t)
    person.mode = person.then
    person.until =
      this.now + person.slot * 0.4 + (group.stage > stage + 1 ? 0 : group.stage > stage ? group.wait : this.stay(group))
    if (person.then === SIT) {
      person.x = person.tx
      person.z = person.tz
    }
    person.vx = person.vz = person.wx = person.wz = 0
  }
  // Stand in a ring beside the path, out of everyone's way.
  arriveToTalk(person) {
    const group = person.group
    if (!group.ring) this.placeRing(group)
    const a = (person.slot / group.size) * Math.PI * 2 + (group.seed % 6),
      r = 0.42 + group.size * 0.08
    person.tx = group.rx + Math.sin(a) * r
    person.tz = group.rz + Math.cos(a) * r
    person.face = a
    this.settle(person, TALK, 6)
  }
  // The middle of the ring: the first clear spot of a few beside the path, or on the path if there is none.
  placeRing(group) {
    const n = this.net,
      tree = n.tree(n.doors[group.goal]?.node ?? this.plan.halts[group.stop].node)
    let a = n.doors[group.door].node,
      e = tree[a],
      s = group.talk
    group.ring = true
    if (e < 0) {
      group.rx = n.x[a]
      group.rz = n.z[a]
      return
    }
    while (s > n.len[e]) {
      const next = n.other(e, a)
      if (tree[next] < 0) break
      s -= n.len[e]
      a = next
      e = tree[a]
    }
    const o = n.other(e, a),
      len = n.len[e],
      dx = (n.x[o] - n.x[a]) / len,
      dz = (n.z[o] - n.z[a]) / len,
      x = n.x[a] + dx * Math.min(len, s),
      z = n.z[a] + dz * Math.min(len, s)
    group.rx = x
    group.rz = z
    for (const side of [1, -1])
      for (const off of [n.w[e] / 2 + 0.9, n.w[e] / 2 + 0.2, 0.6]) {
        if (!this.solid.clear(x - dz * off * side, z + dx * off * side, 1)) continue
        group.rx = x - dz * off * side
        group.rz = z + dx * off * side
        return
      }
  }
  // Three fit on a bench. A fourth stands in front of the others.
  arriveAtBench(person) {
    const { x, z, turn } = this.plan.seats[person.group.bench],
      stands = person.slot > 2,
      off = stands ? 0 : [-0.55, 0.55, 0][person.slot],
      front = stands ? 1.1 : 0
    person.tx = x + Math.cos(turn) * off + Math.sin(turn) * front
    person.tz = z - Math.sin(turn) * off + Math.cos(turn) * front
    person.face = stands ? turn : turn + Math.PI
    this.settle(person, stands ? TALK : SIT, 5)
  }
  arriveAtStop(person) {
    person.spot = person.group.first + person.slot
    this.queueAt(person, this.plan.halts[person.stop])
    this.settle(person, QUEUE, 14)
  }
  // Ten in a line, and then another line beside it.
  queueAt(person, h) {
    const back = 0.9 + (person.spot % 10) * 0.78,
      wob = ((person.spot * 37) % 10) / 10 - 0.5,
      out = 0.5 + wob * 0.25 + Math.floor(person.spot / 10) * 0.8
    person.tx = h.x - Math.cos(h.turn) * back - Math.sin(h.turn) * out
    person.tz = h.z + Math.sin(h.turn) * back - Math.cos(h.turn) * out
    person.face = Math.atan2(-Math.cos(h.turn), Math.sin(h.turn)) + wob * 0.5
  }
  goOn(person) {
    if (person.stage) {
      person.goal = this.nextTo(person.stop)
      person.stop = -1
    }
    person.stage += 2
    person.tree = this.net.tree(person.stop >= 0 ? this.plan.halts[person.stop].node : this.net.doors[person.goal].node)
    this.join(person)
  }
  // Pick the path up again from wherever you are standing.
  join(person) {
    const { net } = this
    // Close to the path they left, so carry on from there.
    if (person.e < 0 && person.tree[person.a] >= 0) {
      person.e = person.tree[person.a]
      person.s = 0
    } else if (person.e >= 0 && person.tree[person.a] !== person.e) {
      const o = net.other(person.e, person.a)
      if (person.tree[o] === person.e || person.tree[o] >= 0) {
        person.s = Math.max(0, net.len[person.e] - person.s)
        person.a = o
        if (person.tree[o] !== person.e) {
          person.e = person.tree[o]
          person.s = 0
        }
      }
    }
    person.mode = WALK
    person.mark = this.now
    person.stuck = 0
    person.ghost = this.now + 2.5
  }

  /* ----- steering ----- */
  // Where someone should be `far` metres further along their way, keeping right and beside their friends.
  along(person, far) {
    const { net } = this,
      group = person.group
    let e = person.e,
      a = person.a,
      s = person.s + far
    if (e < 0) {
      this.aim.x = net.x[a]
      this.aim.z = net.z[a]
      return
    }
    for (let i = 0; i < 40; i++) {
      if (s <= net.len[e]) break
      const o = net.other(e, a),
        n = person.tree[o]
      if (n < 0) {
        s = net.len[e]
        break
      }
      s -= net.len[e]
      a = o
      e = n
    }
    const o = net.other(e, a),
      dx = (net.x[o] - net.x[a]) / net.len[e],
      dz = (net.z[o] - net.z[a]) / net.len[e],
      half = Math.max(0.05, net.w[e] / 2 - 0.4),
      road = net.kind[e] === 4 || net.kind[e] === 5
    let lane = road ? half * 0.82 : half * group.lane
    if (group.size > 1) {
      const row = Math.max(1, Math.min(group.size, Math.floor((half * 2) / 0.74) + 1))
      lane = Math.max(-half, Math.min(half, lane - ((row - 1) / 2 - (person.slot % row)) * 0.74))
      if (lane + 0 > half - 0.01 && row > 1) lane = half - (row - 1 - (person.slot % row)) * 0.74
    }
    if (this.now < person.ghost) lane = 0
    this.aim.x = net.x[a] + dx * s - dz * lane
    this.aim.z = net.z[a] + dz * s + dx * lane
  }
  // How far behind the front row someone walks when the path is too narrow to go side by side.
  behind(group, e, slot) {
    if (group.size < 2 || e < 0) return 0
    const half = Math.max(0.05, this.net.w[e] / 2 - 0.4),
      row = Math.max(1, Math.min(group.size, Math.floor((half * 2) / 0.74) + 1))
    return Math.floor(slot / row) * 0.95
  }
  steer(person, h) {
    if (person.mode === LIMP) return
    if (person.stagger > 0) person.stagger -= h
    if (person.chat > this.now) return this.listen(person, h)
    if (person.mode === TALK || person.mode === SIT || person.mode === QUEUE) return this.stand(person, h)
    const { way } = this
    way.pace = person.pace
    way.solid = true
    const going =
      person.mode === LEAVE
        ? this.leave(person, way)
        : person.mode === ENTER
          ? this.enter(person, way)
          : person.mode === GOTO
            ? this.approach(person, way)
            : this.follow(person, way)
    if (going) this.weave(person, h, way)
  }
  // A player is talking to them, so they stop and turn that way. Whatever they were waiting for waits too.
  listen(person, h) {
    const fading = Math.exp(-h * 5)
    person.vx = person.wx
    person.vz = person.wz
    person.wx *= fading
    person.wz *= fading
    person.sx = person.sz = 0
    if (person.mode !== SIT && !person.pair)
      person.yaw = turnTo(person.yaw, Math.atan2(person.x - person.to.x, person.z - person.to.z), h * 6)
    if (Math.abs(person.vx) + Math.abs(person.vz) > 0.05) this.solid.push(person, false)
    person.mark = this.now
    person.until += h
  }
  // Someone who is free to talk stays with a player for this many seconds, and so do the friends they are walking with.
  // to: that player, as anything with an x and z that follow them.
  chat(person, seconds, to = this.players[0]) {
    if (person.mode !== WALK && person.mode !== TALK && person.mode !== SIT && person.mode !== QUEUE) return false
    for (const q of this.people)
      if (q === person || (q.group === person.group && q.mode === WALK && length(q.x - person.x, q.z - person.z) < 5))
        Object.assign(q, { chat: this.now + seconds, to, talking: q === person })
    return true
  }
  // Standing about: talking, sitting or queueing. A shove moves them, and then they shuffle back.
  stand(person, h) {
    const fading = Math.exp(-h * 5),
      shoved = Math.abs(person.wx) + Math.abs(person.wz) > 0.05
    person.vx = person.wx
    person.vz = person.wz
    person.wx *= fading
    person.wz *= fading
    person.yaw = turnTo(person.yaw, person.face, h * 5)
    if (shoved) this.solid.push(person, false)
    if (person.mode === QUEUE && person.spot !== person.group.first + person.slot) {
      person.spot = person.group.first + person.slot
      this.queueAt(person, this.plan.halts[person.stop])
    }
    if (person.mode !== SIT) {
      const dx = person.tx - person.x,
        dz = person.tz - person.z,
        d = length(dx, dz)
      if (d > (person.mode === QUEUE ? 0.15 : 0.5)) {
        const pace = person.mode === QUEUE ? Math.min(0.8, d * 2) : 0.7
        person.vx += (dx / d) * pace
        person.vz += (dz / d) * pace
      }
    }
    if (this.now <= person.until) return
    person.wx = person.wz = 0
    this.goOn(person)
  }
  // These four say which way someone wants to go and how fast, or false when there is nowhere to go this time.
  leave(person, way) {
    if (this.now < person.until) {
      person.vx = person.vz = 0
      return false
    }
    const dx = this.net.x[person.a] - person.x,
      dz = this.net.z[person.a] - person.z,
      d = length(dx, dz)
    if (d < 0.5 || this.now > person.until + 12) {
      person.mode = WALK
      person.mark = this.now
      person.vx *= 0.5
      person.vz *= 0.5
      return false
    }
    way.x = dx / d
    way.z = dz / d
    way.solid = d < 0.7
    way.pace = Math.min(way.pace, OUT)
    return true
  }
  enter(person, way) {
    const { net } = this,
      door = net.doors[person.goal],
      nx = door.x - net.x[person.a],
      nz = door.z - net.z[person.a],
      l = length(nx, nz) || 1,
      dx = door.x + (nx / l) * 0.5 - person.x,
      dz = door.z + (nz / l) * 0.5 - person.z,
      d = length(dx, dz)
    if (d < 0.3 || this.now > person.until) {
      person.gone = true
      return false
    }
    way.x = dx / d
    way.z = dz / d
    way.solid = false
    way.pace = Math.min(way.pace, 1.4)
    return true
  }
  approach(person, way) {
    const dx = person.tx - person.x,
      dz = person.tz - person.z,
      d = length(dx, dz)
    if (d < 0.18 || this.now > person.until) {
      this.settled(person)
      return false
    }
    way.x = dx / d
    way.z = dz / d
    way.pace = Math.min(1.1, 0.3 + d * 1.4)
    way.solid = person.then !== SIT
    return true
  }
  follow(person, way) {
    const { net } = this
    // Where along the path are we?
    if (person.e < 0) {
      person.e = person.tree ? person.tree[person.a] : -1
      person.s = 0
      if (person.e < 0) return this.finish(person)
    }
    for (let k = 0; k < 4; k++) {
      const o = net.other(person.e, person.a),
        len = net.len[person.e],
        dx = (net.x[o] - net.x[person.a]) / len,
        dz = (net.z[o] - net.z[person.a]) / len,
        s = (person.x - net.x[person.a]) * dx + (person.z - net.z[person.a]) * dz
      if (s > person.s) {
        person.went += Math.min(s, len) - person.s
        person.s = Math.min(s, len)
      }
      if (s < len - 0.35) break
      person.went += len - person.s
      person.a = o
      person.s = 0
      person.e = person.tree[o]
      if (person.e < 0) return this.finish(person)
    }
    const group = person.group
    if (person.stage === 0 && group.talk && person.went >= group.talk) {
      this.arrive(person)
      return false
    }
    this.along(person, 0.9 + person.pace * 0.6)
    const dx = this.aim.x - person.x,
      dz = this.aim.z - person.z,
      d = length(dx, dz) || 0.01
    way.x = dx / d
    way.z = dz / d
    way.pace *= PACE[net.kind[person.e]]
    // Keep up with the timetable, and don't run ahead of it.
    this.moveOn(group, this.t)
    const late = group.went - this.behind(group, person.e, person.slot) - person.went
    if (late > 0) person.free = false
    way.pace *= clamp(1 + late * 0.5, person.free ? 1 : 0.5, 1.45)
    if (this.now - person.mark > 1.6) this.unstick(person, person.free ? 0 : late)
    return true
  }
  // Not getting anywhere? Ignore posts and people for a moment and get back to the middle of the path.
  unstick(person, late) {
    if (Math.abs(person.went - person.stuck) < 0.5) {
      person.ghost = this.now + 2.2
      person.jams++
    } else person.jams = 0
    person.stuck = person.went
    person.mark = this.now
    const { group } = person
    if (group.over || (person.jams < 6 && Math.abs(late) < LOST) || this.seen(person.x, person.z)) return
    this.spotOf(group, this.aim)
    if (!this.seen(this.aim.x, this.aim.z)) {
      person.jams = 0
      this.place(person)
    }
  }
  // Other people. Step right for someone coming the other way, and around anyone slower.
  roundPeople(person, way, ghost) {
    const cx = Math.floor(person.x / 2.5),
      cz = Math.floor(person.z / 2.5)
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (let q = this.heads[bucket(cx + i, cz + j)]; q >= 0; q = this.next[q]) {
          const other = this.people[q]
          if (other && other !== person) this.roundPerson(person, other, way, ghost)
        }
  }
  roundPerson(person, other, { x: wx, z: wz, pace }, ghost) {
    const dx = other.x - person.x,
      dz = other.z - person.z,
      d2 = dx * dx + dz * dz
    if (d2 > 6.8 || d2 < 1e-6) return
    const d = Math.sqrt(d2),
      ahead = dx * wx + dz * wz,
      left = dz * wx - dx * wz
    if (d < 0.52) {
      bend.x -= (dx / d) * (0.52 - d) * 4
      bend.z -= (dz / d) * (0.52 - d) * 4
    }
    if (other.group === person.group || ghost || ahead < 0.1 || Math.abs(left) >= 0.62) return
    const toward = other.vx * wx + other.vz * wz,
      k = (1 - ahead / 2.7) * (1 - Math.abs(left) / 0.8)
    if (toward < -0.2) bend.side += k * 1.5
    else if (toward < pace - 0.15) {
      bend.side += (left > 0 ? -1 : 1) * k * 1.3
      if (ahead < 1.1) bend.slow = Math.min(bend.slow, Math.max(0.25, toward / pace + 0.15))
    }
  }
  // A player. They go around, and stop short if someone is right in the way.
  roundPlayer(person, me, { x: wx, z: wz }) {
    const dx = me.x - person.x,
      dz = me.z - person.z,
      d = length(dx, dz)
    if (d >= 3.2 || d <= 0.01) return
    const ahead = dx * wx + dz * wz,
      left = dz * wx - dx * wz
    if (d < 0.62) {
      bend.x -= (dx / d) * (0.62 - d) * 9
      bend.z -= (dz / d) * (0.62 - d) * 9
      this.event(person, 'bump')
    } else if (ahead > 0 && Math.abs(left) < 0.75) {
      bend.side += (left > 0.05 ? -1 : 1) * (1 - ahead / 3.4) * 2.2
      if (ahead < 1.3) bend.slow = Math.min(bend.slow, 0.35)
      if (ahead < 1.3 && me.speed < 0.4) this.event(person, 'blocked')
    }
    if (me.speed > 7.5 && d < 2.2) this.event(person, 'runby')
  }
  // Trunks and posts just ahead.
  roundPosts(person, { x: wx, z: wz }) {
    const { posts } = this.solid,
      cell = this.solid.cell(person.x, person.z)
    if (cell < 0) return
    for (let k = posts.start[cell]; k < posts.start[cell + 1]; k++) {
      const i = posts.items[k] * 3,
        dx = posts.data[i] - person.x,
        dz = posts.data[i + 1] - person.z,
        ahead = dx * wx + dz * wz
      if (ahead <= 0 || ahead >= 1.9) continue
      const left = dz * wx - dx * wz,
        reach = posts.data[i + 2] + 0.42
      if (Math.abs(left) < reach) bend.side += (left > 0 ? -1 : 1) * (1 - Math.abs(left) / (reach + 0.2)) * 1.6
    }
  }
  // The way they want to go, bent around whoever and whatever is in it.
  weave(person, h, way) {
    const { x: wx, z: wz, pace, solid } = way,
      ghost = this.now < person.ghost
    bend.side = bend.x = bend.z = 0
    bend.slow = 1
    this.roundPeople(person, way, ghost)
    for (const player of this.players) this.roundPlayer(person, player, way)
    if (solid && !ghost) this.roundPosts(person, way)
    const side = clamp(bend.side, -1.3, 1.3),
      slow = person.stagger > 0 ? bend.slow * 0.25 : bend.slow
    let gx = wx - wz * side,
      gz = wz + wx * side
    const gl = length(gx, gz) || 1
    gx = (gx / gl) * pace * slow + bend.x
    gz = (gz / gl) * pace * slow + bend.z
    const k = 1 - Math.exp(-h * 5)
    // p.wx and p.wz are shoves from outside, which fade.
    if (person.fresh === person.id) {
      person.sx += (gx - person.sx) * k
      person.sz += (gz - person.sz) * k
    } else {
      person.fresh = person.id
      person.sx = person.vx || gx * 0.5
      person.sz = person.vz || gz * 0.5
    }
    person.vx = person.sx + person.wx
    person.vz = person.sz + person.wz
    const fading = Math.exp(-h * 4)
    person.wx *= fading
    person.wz *= fading
    const v = length(person.sx, person.sz)
    if (v > 0.2)
      person.yaw = turnTo(person.yaw, Math.atan2(-person.sx, -person.sz), h * (person.stagger > 0 ? 1.5 : 5.5))
    if (solid) this.solid.push(person, !ghost)
  }
  finish(person) {
    if (person.stage === 0 || person.stop >= 0) {
      this.arrive(person)
      return false
    }
    person.mode = ENTER
    person.until = this.now + 5
    return false
  }

  /* ----- every frame ----- */
  // others: the other players near you, as { x, z, speed } like me.
  step(dt, t, me, others = []) {
    this.players.length = 0
    this.players.push(me)
    for (const player of others) this.players.push(player)
    this.now += dt
    this.frame++
    if (!(Math.abs(t - this.t) < 0.5) || (me && length(me.x - (this.px ?? me.x), me.z - (this.pz ?? me.z)) > 60)) {
      this.px = me.x
      this.pz = me.z
      this.reset(t, me.x, me.z)
      this.event(null, 'reset')
    }
    this.t = t
    this.px = me.x
    this.pz = me.z
    this.nextMinute(t)
    this.lookAtGroups(t, me)
    this.sortPeople()
    for (const person of this.people) this.move(person, dt, me)
    for (let i = this.people.length - 1; i >= 0; i--) {
      if (!this.people[i].gone) continue
      this.remove(i)
    }
  }
  // The time jumped, so the next step works everything out again.
  startOver() {
    this.t = NaN
  }
  // Next minute's walkers, a few buildings at a time, so no frame has to do them all.
  nextMinute(t) {
    if (this.minute > Math.floor(t) + 1) return
    this.plan.departures(this.minute, this.source, this.source + 12, this.batch)
    this.source += 12
    if (this.source < this.plan.sources.length) return
    for (const trip of this.batch) this.groups.push(this.begin(trip))
    this.clearBookings()
    this.batch.length = 0
    this.source = 0
    this.minute++
  }
  // Groups get looked at about once a second.
  lookAtGroups(t, me) {
    const { groups } = this
    for (let k = Math.min(groups.length, Math.ceil(groups.length / 50)); k > 0; k--) {
      if (this.turn >= groups.length) {
        this.turn = 0
        this.share()
      }
      const group = groups[this.turn]
      this.lookAt(group, t, me)
      if (group.over && !group.live) {
        groups[this.turn] = groups.at(-1)
        groups.pop()
      } else this.turn++
    }
  }
  lookAt(group, t, me) {
    if (group.start > t + EARLY) return
    this.moveOn(group, t)
    if (group.stage === 3) group.first = this.aheadOf(group)
    if (group.live) this.watch(group)
    else if (!group.over) this.meet(group, me.x, me.z)
  }
  // Which 2.5 m square everyone is in, for finding who is close by.
  sortPeople() {
    this.heads.fill(-1)
    this.people.forEach((person, i) => {
      const b = bucket(Math.floor(person.x / 2.5), Math.floor(person.z / 2.5))
      this.next[i] = this.heads[b]
      this.heads[b] = i
    })
  }
  move(person, dt, me) {
    const dx = person.x - me.x,
      dz = person.z - me.z
    person.d2 = dx * dx + dz * dz
    // The further away, the less often they think.
    const every = person.d2 < 625 ? 1 : person.d2 < 3600 ? 3 : 8
    if ((person.id + this.frame) % every === 0) {
      const h = Math.min(0.25, this.now - person.last)
      person.last = this.now
      if (h > 0) this.steer(person, h)
    }
    if (person.mode === LIMP) return
    person.x += person.vx * dt
    person.z += person.vz * dt
    const v = length(person.vx, person.vz)
    person.speed += (v - person.speed) * Math.min(1, dt * 8)
    person.phase += person.speed * dt * 3.1
    if (person.leaving ? person.fade > 0 : person.fade < 1)
      person.fade = clamp(person.fade + (person.leaving ? -dt : dt) * 0.5)
    if (person.hop > 0) person.hop = Math.max(0, person.hop - dt)
  }
  // Knocked by someone. Weak ones only make them stumble.
  nudge(person, vx, vz) {
    if (person.mode === SIT || person.mode === LIMP) return
    person.wx += vx
    person.wz += vz
    const v = length(person.wx, person.wz)
    if (v > 5) {
      person.wx *= 5 / v
      person.wz *= 5 / v
    }
    person.stagger = Math.max(person.stagger, 0.9)
  }
  fall(person) {
    if (person.mode !== LIMP) person.back = person.mode
    person.mode = LIMP
    person.vx = person.vz = person.wx = person.wz = person.sx = person.sz = person.speed = 0
  }
  // On their feet again, and back to what they were doing.
  rise(person, x, z) {
    person.x = x
    person.z = z
    person.stagger = 0.6
    // Nobody sits back down next to whoever pushed them.
    if (person.back === SIT) {
      person.free = true
      this.goOn(person)
    } else if (person.back === TALK || person.back === QUEUE || person.back === GOTO) this.arrive(person)
    else this.join(person)
  }
}
const bucket = (x, z) => ((Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0) % BUCKETS
