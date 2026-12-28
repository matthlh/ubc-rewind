// Moves the crowd. Groups far from you slide along the paths and cost next to nothing. Near you they become people who
// keep right, step around each other, you, trunks and lamp posts, and stop to talk, sit or queue. No drawing here either.
import { PACE } from './crowd-plan.js'
import { chance, clamp, length, wrap } from './maths.js'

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
  BODY = 0.3

/* ---------- Walls and posts, in squares, for quick lookups ---------- */
export class Solid {
  constructor(walls) {
    const size = walls.size ?? 12,
      w = [],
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
const F = 0.5
class Person {
  id = 0
  look = 0
  group = null
  slot = 0 // which of the group
  alive = false
  gone = false // to be cleared away this step
  // Where, and how they are moving. s is their own steering, w is shoves from outside, v is both.
  x = F
  y = F
  z = F
  yaw = F
  vx = F
  vz = F
  wx = F
  wz = F
  sx = F
  sz = F
  speed = F
  pace = F
  phase = F // of the stride
  tall = F
  d2 = F // from you, squared
  // Along the network: s metres down path e from point a, heading for the foot of the tree
  e = -1
  a = 0
  s = F
  went = F
  tree = null
  stop = -1
  goal = -1
  stage = 0
  // What they are up to
  mode = WALK
  back = WALK // what they were doing when they fell
  then = WALK // what they do when they reach tx, tz
  until = F
  hold = F
  tx = F
  tz = F
  face = F
  spot = -1 // their seat or place in the queue at `held`
  held = ''
  last = F // when they last steered
  mark = F // and when we last checked that they were getting anywhere
  stuck = F
  ghost = F
  jams = 0
  fresh = 0
  stagger = F
  hop = F
  fade = F
  leaving = false
  // For crowd.js
  pose = ''
  act = ''
  near = null
  called = ''
  dressed = 0
  row = 0
  gx = F
  gz = F
  rank = F
  keep = false
  waved = F
  pair = false // in an emote for two with you, and pairs.js says where they stand
}
export class Crowd {
  constructor(net, plan, solid, { most = 300, reach = 220, seen = () => false, event = () => {} } = {}) {
    Object.assign(this, { net, plan, solid, most, reach, seen, event })
    this.groups = []
    this.people = []
    this.spare = []
    this.wanted = []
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
    this.taken = new Map()
    this.aim = { x: F, z: F }
    this.way = { x: F, z: F, pace: F, solid: true }
    this.serial = 0
  }
  /* ----- groups on rails ----- */
  // Point a group at its next stop. Returns false if the way there has not been worked out yet.
  aimAt(g, node, hurry) {
    const known = this.net.trees.get(node)
    if (known) {
      g.tree = known
      return true
    }
    if (hurry) {
      g.tree = this.net.tree(node)
      return true
    }
    this.wanted.push(node)
    return false
  }
  goal(g) {
    return g.stage === 0 && g.bench >= 0
      ? this.plan.seats[g.bench].node
      : g.stop >= 0
        ? this.plan.halts[g.stop].node
        : this.net.doors[g.goal].node
  }
  begin(p) {
    return Object.assign(p, {
      stage: p.bench >= 0 || p.talk ? 0 : 2,
      tree: null,
      node: this.net.doors[p.door].node,
      e: -1,
      s: 0,
      went: 0,
      clock: p.start,
      wait: 0,
      live: 0,
      hidden: false,
      over: false,
      stopped: false,
      met: false,
      leaving: false,
      front: -1, // how far the first of them has walked, once there is one
      ring: -1,
      rx: 0,
      rz: 0,
    })
  }
  // Slide a group along by some seconds without anyone watching.
  slide(g, seconds, hurry = false) {
    const { net } = this
    for (let guard = 0; seconds > 0 && guard < 600; guard++) {
      if (g.stage === 1) {
        const k = Math.min(seconds, g.wait)
        g.wait -= k
        seconds -= k
        if (g.wait > 0) return
        if (g.stopped) {
          g.over = true
          return
        }
        g.stage = 2
        g.tree = null
        g.e = -1
      }
      if (!g.tree && !this.aimAt(g, this.goal(g), hurry)) return
      if (g.e < 0) {
        g.e = g.tree[g.node]
        g.s = 0
        if (g.e < 0) {
          if (g.stage === 0) {
            g.stage = 1
            g.wait = g.dwell
          } else if (g.stop >= 0 && !g.stopped) {
            g.stage = 1
            g.wait = 150 + (g.seed % 240)
            g.stopped = true
          } else {
            g.over = true
            return
          }
          continue
        }
      }
      const pace = g.pace * PACE[net.kind[g.e]],
        left = net.len[g.e] - g.s,
        go = Math.min(left, pace * seconds)
      if (g.stage === 0 && g.talk && g.went + go >= g.talk) {
        g.s += g.talk - g.went
        g.went = g.talk
        g.stage = 1
        g.wait = g.dwell
        continue
      }
      g.s += go
      g.went += go
      seconds -= go / pace
      if (go >= left - 1e-4) {
        g.node = net.other(g.e, g.node)
        g.e = -1
      }
    }
  }
  spotOf(g, out) {
    const { net } = this
    if (g.e < 0) {
      out.x = net.x[g.node]
      out.z = net.z[g.node]
      return out
    }
    const o = net.other(g.e, g.node),
      k = g.s / net.len[g.e]
    out.x = net.x[g.node] + (net.x[o] - net.x[g.node]) * k
    out.z = net.z[g.node] + (net.z[o] - net.z[g.node]) * k
    return out
  }
  // Start over at a new time: everyone who would be out by now is put where they would have got to.
  reset(t, px, pz) {
    for (const p of this.people) this.drop(p)
    this.people.length = 0
    this.groups.length = 0
    this.batch.length = 0
    this.wanted.length = 0
    this.taken.clear()
    this.t = t
    this.minute = Math.floor(t) + 1
    this.source = 0
    for (let m = Math.floor(t) - 22; m <= Math.floor(t); m++)
      for (const p of this.plan.departures(m)) {
        if (t - p.start > (p.bench >= 0 ? 22 : 17)) continue
        const g = this.begin(p),
          door = this.net.doors[p.door]
        if (p.start > t) {
          this.groups.push(g)
          continue
        }
        // Ways nobody has asked for yet are only worth waiting for close by.
        const close = length(door.x - px, door.z - pz) < this.reach + 420
        if (!close && !this.net.trees.has(this.goal(g))) continue
        this.slide(g, (t - p.start) * 60, true)
        g.clock = t
        if (!g.over) this.groups.push(g)
      }
    this.tally.fill(0)
    for (const g of this.groups) {
      this.spotOf(g, this.aim)
      const d = length(this.aim.x - px, this.aim.z - pz)
      if (g.start <= t && d < this.reach) this.tally[Math.floor(d / 10)] += g.size
    }
    this.share()
    for (const g of this.groups)
      if (g.start <= t) {
        this.meet(g, px, pz)
        if (g.live) for (let i = 1; i <= g.live; i++) this.people.at(-i).fade = 1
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
    this.thin = all > sum ? Math.max(0, Math.min(1, (most * 0.92 - sum) / (all - sum))) : 1
    tally.fill(0)
  }

  /* ----- groups turning into people, and back ----- */
  meet(g, px, pz) {
    this.spotOf(g, this.aim)
    const d = length(this.aim.x - px, this.aim.z - pz)
    if (d >= this.reach) {
      g.hidden = false
      return
    }
    this.tally[Math.floor(d / 10)] += g.size
    if (g.live) return
    // Whoever was left out fades in far away, or turns up where you are not looking.
    const share = d < this.full ? 1 : this.thin
    if (g.hidden && (g.rank > share || d < 20 || (d < 85 && this.seen(this.aim.x, this.aim.z)))) return
    g.hidden = false
    if (g.rank > share || this.people.length + g.size > this.most) {
      g.hidden = true
      return
    }
    const door = this.net.doors[g.door],
      out = g.went < 0.01 && g.stage !== 1,
      r = chance(g.seed)
    g.live = g.size
    for (let i = 0; i < g.size; i++) {
      const p = this.spare.pop() ?? new Person()
      Object.assign(p, {
        id: ++this.serial,
        group: g,
        slot: i,
        e: g.e,
        a: g.node,
        s: g.s,
        tree: g.tree,
        went: g.went,
        pace: g.pace,
        mode: WALK,
        until: 0,
        stuck: 0,
        mark: this.now,
        ghost: 0,
        stagger: 0,
        hop: 0,
        spot: -1,
        wx: 0,
        wz: 0,
        vx: 0,
        vz: 0,
        speed: 0,
        sx: 0,
        sz: 0,
        jams: 0,
        near: null,
        last: this.now,
        alive: true,
        fade: out ? 1 : 0,
        leaving: false,
        phase: r() * 6,
        look: Math.floor(r() * 0x7fffffff),
        tall: 0.925 + r() * 0.13,
        pose: g.size === 1 && !g.hurry && r() < 0.24 ? 'phone' : '',
        waved: 0,
        pair: false,
        stop: g.stop,
        goal: g.goal,
        stage: g.stage === 1 ? (g.stopped ? 2 : 0) : g.stage,
      })
      if (p.pose) p.pace *= 0.86
      if (out) {
        p.mode = LEAVE
        p.until = this.now + i * 0.7
        const node = g.node,
          dx = door.x - this.net.x[node],
          dz = door.z - this.net.z[node],
          l = length(dx, dz) || 1
        p.x = door.x + (dx / l) * 0.35
        p.z = door.z + (dz / l) * 0.35
        p.yaw = Math.atan2(dx, dz)
      } else {
        this.ahead(p, 0)
        p.x = this.aim.x
        p.z = this.aim.z
        this.ahead(p, 1.5)
        p.yaw = Math.atan2(-(this.aim.x - p.x), -(this.aim.z - p.z))
        if (g.stage === 1) {
          this.arrive(p, true)
          if (p.mode === GOTO) {
            p.x = p.tx
            p.z = p.tz
            p.yaw = p.face
            p.mode = p.then
          }
          p.until = this.now + g.wait * (0.8 + r() * 0.4)
        } else {
          p.vx = -Math.sin(p.yaw) * p.pace
          p.vz = -Math.cos(p.yaw) * p.pace
          p.speed = p.pace
        }
        this.solid.push(p)
      }
      this.people.push(p)
    }
  }
  drop(p) {
    if (!p.alive) return
    p.alive = false
    if (p.spot >= 0) this.free(p)
    if (p.near) this.event(p, 'gone')
    const g = p.group
    p.group = null
    p.tree = null
    if (g && --g.live <= 0) g.over = true
    this.spare.push(p)
  }
  // Everyone in the group has walked out of range, so it goes back on rails.
  part(g) {
    let lead = null
    for (const p of this.people)
      if (p.group === g) {
        lead ??= p
        p.gone = true
      }
    if (!lead) {
      g.live = 0
      return
    }
    if (lead.mode === WALK && lead.tree) {
      g.e = lead.e
      g.node = lead.a
      g.s = lead.s
      g.tree = lead.tree
      g.went = lead.went
      g.stage = lead.stage
      g.stop = lead.stop
      g.goal = lead.goal
      g.stopped = false
      g.clock = this.t
    } else g.over = true
    for (let i = this.people.length - 1; i >= 0; i--) {
      const p = this.people[i]
      if (p.group !== g) continue
      p.group = null
      this.remove(i)
    }
    g.live = 0
    g.hidden = false
  }
  // Has the whole group gone out of range, or become one too many, far off?
  watch(g, me) {
    let away = true,
      dim = true,
      d2 = 0
    for (const p of this.people)
      if (p.group === g) {
        if (p.d2 < (this.reach + 12) ** 2 || p.mode === LIMP) away = false
        if (p.fade > 0 || p.mode !== WALK) dim = false
        d2 = Math.max(d2, p.d2)
      }
    const d = Math.sqrt(d2)
    if (d < this.reach) this.tally[Math.floor(d / 10)] += g.live
    if (away) return this.part(g)
    if (dim && g.leaving) {
      g.leaving = false
      this.part(g)
      g.hidden = true
      return
    }
    const extra = d > Math.max(110, this.full + 15) && g.rank > this.thin * 1.2 + 0.03
    if (extra !== Boolean(g.leaving)) {
      g.leaving = extra
      for (const p of this.people) if (p.group === g) p.leaving = extra
    }
  }
  remove(i) {
    const p = this.people[i],
      last = this.people.pop()
    if (i < this.people.length) this.people[i] = last
    this.drop(p)
  }

  /* ----- seats and queues ----- */
  take(key, most) {
    let bits = this.taken.get(key) ?? 0
    for (let i = 0; i < most; i++)
      if (!(bits & (1 << i))) {
        this.taken.set(key, bits | (1 << i))
        return i
      }
    return -1
  }
  free(p) {
    const bits = this.taken.get(p.held) ?? 0
    this.taken.set(p.held, bits & ~(1 << p.spot))
    p.spot = -1
  }
  // A person has reached the bench, the bus stop, or the place where the group stops to talk.
  arrive(p, placed = false) {
    const g = p.group,
      wait = g.dwell * (0.85 + 0.3 * ((p.id % 7) / 7))
    if (p.stage === 0 && g.talk && p.e >= 0) {
      // Stand in a ring beside the path, out of everyone's way.
      const n = this.net,
        e = p.e,
        o = n.other(e, p.a),
        len = n.len[e],
        dx = (n.x[o] - n.x[p.a]) / len,
        dz = (n.z[o] - n.z[p.a]) / len,
        s = Math.min(len, p.s),
        bx = n.x[p.a] + dx * s,
        bz = n.z[p.a] + dz * s
      if (g.ring < 0) {
        g.ring = 0
        g.rx = bx
        g.rz = bz
        for (const side of [1, -1])
          for (const off of [n.w[e] / 2 + 0.9, n.w[e] / 2 + 0.2, 0.6])
            if (!g.ring && this.solid.clear(bx - dz * off * side, bz + dx * off * side, 1)) {
              g.rx = bx - dz * off * side
              g.rz = bz + dx * off * side
              g.ring = 1
            }
      }
      const a = (p.slot / g.size) * Math.PI * 2 + (g.seed % 6),
        r = 0.42 + g.size * 0.08
      p.tx = g.rx + Math.sin(a) * r
      p.tz = g.rz + Math.cos(a) * r
      p.face = a
      p.then = TALK
      p.mode = GOTO
      p.until = this.now + (placed ? 0 : 6)
      p.hold = wait
      return
    }
    if (p.stage === 0 && g.bench >= 0) {
      const b = this.plan.seats[g.bench],
        spot = this.take(`b${g.bench}`, 3)
      if (spot < 0) {
        this.goOn(p)
        return
      }
      p.held = `b${g.bench}`
      p.spot = spot
      const off = [-0.55, 0.55, 0][spot]
      p.tx = b.x + Math.cos(b.turn) * off
      p.tz = b.z - Math.sin(b.turn) * off
      p.face = b.turn + Math.PI
      p.then = SIT
      p.mode = GOTO
      p.until = this.now + (placed ? 0 : 5)
      p.hold = wait
      return
    }
    if (p.stop < 0) return this.goOn(p)
    const h = this.plan.halts[p.stop],
      spot = this.take(`t${p.stop}`, 10)
    if (spot < 0) {
      this.divert(p)
      return
    }
    p.held = `t${p.stop}`
    p.spot = spot
    this.queueAt(p, h)
    p.then = QUEUE
    p.mode = GOTO
    p.until = this.now + (placed ? 0 : 14)
    p.hold = 60 + (p.id % 9) * 14
  }
  queueAt(p, h) {
    const back = 0.9 + p.spot * 0.78,
      wob = ((p.spot * 37) % 10) / 10 - 0.5
    p.tx = h.x - Math.cos(h.turn) * back - Math.sin(h.turn) * (0.5 + wob * 0.25)
    p.tz = h.z + Math.sin(h.turn) * back - Math.cos(h.turn) * (0.5 + wob * 0.25)
    p.face = Math.atan2(-Math.cos(h.turn), Math.sin(h.turn)) + wob * 0.5
  }
  goOn(p) {
    p.stage = 2
    if (p.spot >= 0) this.free(p)
    p.tree = this.net.tree(p.stop >= 0 ? this.plan.halts[p.stop].node : this.net.doors[p.goal].node)
    this.join(p)
  }
  // The bus never came, or the queue was hopeless. Walk to the nearest busy building instead.
  divert(p) {
    if (p.spot >= 0) this.free(p)
    let best = 0,
      far = Infinity
    for (let i = 0; i < this.net.doors.length; i++) {
      const d = this.net.doors[i],
        k = length(d.x - p.x, d.z - p.z)
      if (k > 25 && k < far && this.net.trees.has(d.node)) {
        far = k
        best = i
      }
    }
    p.stop = -1
    p.goal = best
    p.stage = 2
    p.tree = this.net.tree(this.net.doors[best].node)
    this.join(p)
  }
  // Pick the path up again from wherever you are standing.
  join(p) {
    const { net } = this
    // Close to the path they left, so carry on from there.
    if (p.e < 0 && p.tree[p.a] >= 0) {
      p.e = p.tree[p.a]
      p.s = 0
    } else if (p.e >= 0 && p.tree[p.a] !== p.e) {
      const o = net.other(p.e, p.a)
      if (p.tree[o] === p.e || p.tree[o] >= 0) {
        p.s = Math.max(0, net.len[p.e] - p.s)
        p.a = o
        if (p.tree[o] !== p.e) {
          p.e = p.tree[o]
          p.s = 0
        }
      }
    }
    p.mode = WALK
    p.mark = this.now
    p.stuck = 0
    p.ghost = this.now + 2.5
  }

  /* ----- steering ----- */
  // Where someone should be `far` metres further along their way, keeping right and beside their friends.
  ahead(p, far) {
    const { net } = this,
      g = p.group
    let e = p.e,
      a = p.a,
      s = p.s + far
    if (e < 0) {
      this.aim.x = net.x[a]
      this.aim.z = net.z[a]
      return
    }
    for (let i = 0; i < 40; i++) {
      if (s <= net.len[e]) break
      const o = net.other(e, a),
        n = p.tree[o]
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
    let lane = road ? half * 0.82 : half * g.lane
    if (g.size > 1) {
      const row = Math.max(1, Math.min(g.size, Math.floor((half * 2) / 0.74) + 1))
      lane = Math.max(-half, Math.min(half, lane - ((row - 1) / 2 - (p.slot % row)) * 0.74))
      if (lane + 0 > half - 0.01 && row > 1) lane = half - (row - 1 - (p.slot % row)) * 0.74
    }
    if (this.now < p.ghost) lane = 0
    this.aim.x = net.x[a] + dx * s - dz * lane
    this.aim.z = net.z[a] + dz * s + dx * lane
  }
  // How far behind the front row this person walks when the path is too narrow to go side by side.
  behind(p) {
    const g = p.group
    if (g.size < 2 || p.e < 0) return 0
    const half = Math.max(0.05, this.net.w[p.e] / 2 - 0.4),
      row = Math.max(1, Math.min(g.size, Math.floor((half * 2) / 0.74) + 1))
    return Math.floor(p.slot / row) * 0.95
  }
  steer(p, h, me) {
    if (p.mode === LIMP) return
    if (p.stagger > 0) p.stagger -= h
    if (p.chat > this.now) return this.listen(p, h)
    if (p.mode === TALK || p.mode === SIT || p.mode === QUEUE) return this.stand(p, h)
    const { way } = this
    way.pace = p.pace
    way.solid = true
    const going =
      p.mode === LEAVE
        ? this.leave(p, way)
        : p.mode === ENTER
          ? this.enter(p, way)
          : p.mode === GOTO
            ? this.approach(p, way)
            : this.follow(p, way)
    if (going) this.weave(p, h, me, way)
  }
  // You are talking to them, so they stop and turn to you. Whatever they were waiting for waits too.
  listen(p, h) {
    const fading = Math.exp(-h * 5)
    p.vx = p.wx
    p.vz = p.wz
    p.wx *= fading
    p.wz *= fading
    p.sx = p.sz = 0
    if (p.mode !== SIT && !p.pair) p.yaw = turnTo(p.yaw, Math.atan2(p.x - this.px, p.z - this.pz), h * 6)
    if (Math.abs(p.vx) + Math.abs(p.vz) > 0.05) this.solid.push(p, false)
    p.mark = this.now
    p.until += h
  }
  // Someone who is free to talk stays with you for this many seconds, and so do the friends they are walking with.
  chat(p, seconds) {
    if (p.mode !== WALK && p.mode !== TALK && p.mode !== SIT && p.mode !== QUEUE) return false
    for (const q of this.people)
      if (q === p || (q.group === p.group && q.mode === WALK && length(q.x - p.x, q.z - p.z) < 5))
        q.chat = this.now + seconds
    return true
  }
  // Standing about: talking, sitting or queueing. A shove moves them, and then they shuffle back.
  stand(p, h) {
    const fading = Math.exp(-h * 5),
      shoved = Math.abs(p.wx) + Math.abs(p.wz) > 0.05
    p.vx = p.wx
    p.vz = p.wz
    p.wx *= fading
    p.wz *= fading
    p.yaw = turnTo(p.yaw, p.face, h * 5)
    if (shoved) this.solid.push(p, false)
    if (p.mode === QUEUE) {
      const taken = this.taken.get(p.held) ?? 0
      if (p.spot > 0 && !(taken & (1 << (p.spot - 1)))) {
        this.free(p)
        p.spot = this.take(p.held, 10)
        this.queueAt(p, this.plan.halts[p.stop])
      }
    }
    if (p.mode !== SIT) {
      const dx = p.tx - p.x,
        dz = p.tz - p.z,
        d = length(dx, dz)
      if (d > (p.mode === QUEUE ? 0.15 : 0.5)) {
        const pace = p.mode === QUEUE ? Math.min(0.8, d * 2) : 0.7
        p.vx += (dx / d) * pace
        p.vz += (dz / d) * pace
      }
    }
    if (this.now <= p.until) return
    if (p.mode === QUEUE) {
      if (this.now > p.until + 160) this.divert(p)
      else if (!this.seen(p.x, p.z)) p.gone = true
    } else {
      p.wx = p.wz = 0
      this.goOn(p)
    }
  }
  // These four say which way someone wants to go and how fast, or false when there is nowhere to go this time.
  leave(p, way) {
    if (this.now < p.until) {
      p.vx = p.vz = 0
      return false
    }
    const dx = this.net.x[p.a] - p.x,
      dz = this.net.z[p.a] - p.z,
      d = length(dx, dz)
    if (d < 0.5 || this.now > p.until + 12) {
      p.tree ??= this.net.trees.get(this.goal(p.group)) ?? null
      if (p.tree) {
        p.mode = WALK
        p.mark = this.now
      }
      p.vx *= 0.5
      p.vz *= 0.5
      return false
    }
    way.x = dx / d
    way.z = dz / d
    way.solid = d < 0.7
    way.pace = Math.min(way.pace, 1.4)
    return true
  }
  enter(p, way) {
    const { net } = this,
      door = net.doors[p.goal],
      nx = door.x - net.x[p.a],
      nz = door.z - net.z[p.a],
      l = length(nx, nz) || 1,
      dx = door.x + (nx / l) * 0.5 - p.x,
      dz = door.z + (nz / l) * 0.5 - p.z,
      d = length(dx, dz)
    if (d < 0.3 || this.now > p.until) {
      p.gone = true
      return false
    }
    way.x = dx / d
    way.z = dz / d
    way.solid = false
    way.pace = Math.min(way.pace, 1.4)
    return true
  }
  approach(p, way) {
    const dx = p.tx - p.x,
      dz = p.tz - p.z,
      d = length(dx, dz)
    if (d < 0.18 || this.now > p.until) {
      p.mode = p.then
      p.until = this.now + p.hold
      if (p.then === SIT) {
        p.x = p.tx
        p.z = p.tz
      }
      p.vx = p.vz = p.wx = p.wz = 0
      return false
    }
    way.x = dx / d
    way.z = dz / d
    way.pace = Math.min(1.1, 0.3 + d * 1.4)
    way.solid = p.then !== SIT
    return true
  }
  follow(p, way) {
    const { net } = this
    // Where along the path are we?
    if (p.e < 0) {
      p.e = p.tree ? p.tree[p.a] : -1
      p.s = 0
      if (p.e < 0) return this.finish(p)
    }
    for (let k = 0; k < 4; k++) {
      const o = net.other(p.e, p.a),
        len = net.len[p.e],
        dx = (net.x[o] - net.x[p.a]) / len,
        dz = (net.z[o] - net.z[p.a]) / len,
        s = (p.x - net.x[p.a]) * dx + (p.z - net.z[p.a]) * dz
      if (s > p.s) {
        p.went += Math.min(s, len) - p.s
        p.s = Math.min(s, len)
      }
      if (s < len - 0.35) break
      p.a = o
      p.s = 0
      p.e = p.tree[o]
      if (p.e < 0) return this.finish(p)
    }
    const g = p.group
    if (p.stage === 0 && g.talk && p.went >= g.talk) {
      this.arrive(p)
      return false
    }
    this.ahead(p, 0.9 + p.pace * 0.6)
    const dx = this.aim.x - p.x,
      dz = this.aim.z - p.z,
      d = length(dx, dz) || 0.01
    way.x = dx / d
    way.z = dz / d
    way.pace *= PACE[net.kind[p.e]]
    // Stay level with the front of the group.
    if (g.size > 1) {
      if (!p.slot) g.front = p.went
      else way.pace *= clamp(1 + ((g.front < 0 ? p.went : g.front) - this.behind(p) - p.went) * 0.5, 0.6, 1.45)
    }
    if (this.now - p.mark > 1.6) this.unstick(p)
    return true
  }
  // Not getting anywhere? Ignore posts and people for a moment and get back to the middle of the path.
  unstick(p) {
    if (Math.abs(p.went - p.stuck) < 0.5) {
      p.ghost = this.now + 2.2
      p.jams++
    } else p.jams = 0
    p.stuck = p.went
    p.mark = this.now
    if (p.jams > 5 && !this.seen(p.x, p.z)) {
      p.jams = 0
      this.ahead(p, 0)
      p.x = this.aim.x
      p.z = this.aim.z
    }
  }
  // The way they want to go, bent around whoever and whatever is in it.
  weave(p, h, me, { x: wx, z: wz, pace, solid }) {
    // Other people. Step right for someone coming the other way, and around anyone slower.
    const ghost = this.now < p.ghost
    let side = 0,
      slow = 1,
      px = 0,
      pz = 0
    const cx = Math.floor(p.x / 2.5),
      cz = Math.floor(p.z / 2.5)
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (let q = this.heads[bucket(cx + i, cz + j)]; q >= 0; q = this.next[q]) {
          const o = this.people[q]
          if (o === p || !o) continue
          const dx = o.x - p.x,
            dz = o.z - p.z,
            d2 = dx * dx + dz * dz
          if (d2 > 6.8 || d2 < 1e-6) continue
          const d = Math.sqrt(d2),
            f = dx * wx + dz * wz,
            l = dz * wx - dx * wz,
            friend = o.group === p.group
          if (d < 0.52) {
            px -= (dx / d) * (0.52 - d) * 4
            pz -= (dz / d) * (0.52 - d) * 4
          }
          if (friend || ghost || f < 0.1) continue
          if (Math.abs(l) < 0.62) {
            const toward = o.vx * wx + o.vz * wz,
              k = (1 - f / 2.7) * (1 - Math.abs(l) / 0.8)
            if (toward < -0.2) side += k * 1.5
            else if (toward < pace - 0.15) {
              side += (l > 0 ? -1 : 1) * k * 1.3
              if (f < 1.1) slow = Math.min(slow, Math.max(0.25, toward / pace + 0.15))
            }
          }
        }
    // You. They go around, and stop short if you are right in the way.
    if (me) {
      const dx = me.x - p.x,
        dz = me.z - p.z,
        d = length(dx, dz)
      if (d < 3.2 && d > 0.01) {
        const f = dx * wx + dz * wz,
          l = dz * wx - dx * wz
        if (d < 0.62) {
          px -= (dx / d) * (0.62 - d) * 9
          pz -= (dz / d) * (0.62 - d) * 9
          this.event(p, 'bump')
        } else if (f > 0 && Math.abs(l) < 0.75) {
          side += (l > 0.05 ? -1 : 1) * (1 - f / 3.4) * 2.2
          if (f < 1.3) {
            slow = Math.min(slow, 0.35)
            if (me.speed < 0.4) this.event(p, 'blocked')
          }
        }
        if (me.speed > 7.5 && d < 2.2) this.event(p, 'runby')
      }
    }
    // Trunks and posts just ahead.
    if (solid && !ghost) {
      const t = this.solid.posts,
        c = this.solid.cell(p.x, p.z)
      if (c >= 0)
        for (let k = t.start[c]; k < t.start[c + 1]; k++) {
          const i = t.items[k] * 3,
            dx = t.data[i] - p.x,
            dz = t.data[i + 1] - p.z,
            f = dx * wx + dz * wz
          if (f > 0 && f < 1.9) {
            const l = dz * wx - dx * wz,
              r = t.data[i + 2] + 0.42
            if (Math.abs(l) < r) side += (l > 0 ? -1 : 1) * (1 - Math.abs(l) / (r + 0.2)) * 1.6
          }
        }
    }
    side = clamp(side, -1.3, 1.3)
    let gx = wx - wz * side,
      gz = wz + wx * side
    const gl = length(gx, gz) || 1
    if (p.stagger > 0) slow *= 0.25
    gx = (gx / gl) * pace * slow + px
    gz = (gz / gl) * pace * slow + pz
    const k = 1 - Math.exp(-h * 5)
    // p.wx and p.wz are shoves from outside, which fade.
    if (p.fresh === p.id) {
      p.sx += (gx - p.sx) * k
      p.sz += (gz - p.sz) * k
    } else {
      p.fresh = p.id
      p.sx = p.vx || gx * 0.5
      p.sz = p.vz || gz * 0.5
    }
    p.vx = p.sx + p.wx
    p.vz = p.sz + p.wz
    const fading = Math.exp(-h * 4)
    p.wx *= fading
    p.wz *= fading
    const v = length(p.sx, p.sz)
    if (v > 0.2) p.yaw = turnTo(p.yaw, Math.atan2(-p.sx, -p.sz), h * (p.stagger > 0 ? 1.5 : 5.5))
    if (solid) this.solid.push(p, !ghost)
  }
  finish(p) {
    const g = p.group
    if ((p.stage === 0 && g.bench >= 0) || p.stop >= 0) {
      this.arrive(p)
      return false
    }
    p.mode = ENTER
    p.until = this.now + 5
    return false
  }

  /* ----- every frame ----- */
  step(dt, t, me) {
    this.now += dt
    this.frame++
    const { people, groups } = this
    if (!(Math.abs(t - this.t) < 0.5) || (me && length(me.x - (this.px ?? me.x), me.z - (this.pz ?? me.z)) > 60)) {
      this.px = me.x
      this.pz = me.z
      this.reset(t, me.x, me.z)
      this.event(null, 'reset')
    }
    this.t = t
    this.px = me.x
    this.pz = me.z
    // Next minute's walkers, a few buildings at a time, so no frame has to do them all.
    if (this.minute <= Math.floor(t) + 1) {
      const n = this.plan.sources.length
      this.plan.departures(this.minute, this.source, this.source + 12, this.batch)
      this.source += 12
      if (this.source >= n) {
        for (const p of this.batch) {
          groups.push(this.begin(p))
          this.wanted.push(this.goal(p))
        }
        this.batch.length = 0
        this.source = 0
        this.minute++
      }
    }
    // At most one new way to work out per frame.
    while (this.wanted.length) {
      const n = this.wanted.pop()
      if (!this.net.trees.has(n)) {
        this.net.tree(n)
        break
      }
    }
    // Groups on rails get looked at about once a second.
    for (let k = Math.min(groups.length, Math.ceil(groups.length / 50)); k > 0; k--) {
      if (this.turn >= groups.length) {
        this.turn = 0
        this.share()
      }
      const g = groups[this.turn]
      if (g.start <= t) {
        if (g.live) this.watch(g, me)
        else if (!g.over) {
          // A group that has yet to set off waits for its route, then starts at the door.
          if (g.went === 0 && g.stage !== 1 && !g.tree) {
            if (this.aimAt(g, this.goal(g), false)) g.clock = t
          }
          if (g.tree || g.stage === 1) {
            if (!g.met) {
              g.met = true
              g.clock = t
              this.meet(g, me.x, me.z)
            }
            if (!g.live) {
              this.slide(g, (t - g.clock) * 60)
              g.clock = t
              if (!g.over) this.meet(g, me.x, me.z)
            }
          }
        }
      }
      if (g.over && !g.live) {
        groups[this.turn] = groups.at(-1)
        groups.pop()
      } else this.turn++
    }
    this.heads.fill(-1)
    for (let i = 0; i < people.length; i++) {
      const p = people[i],
        b = bucket(Math.floor(p.x / 2.5), Math.floor(p.z / 2.5))
      this.next[i] = this.heads[b]
      this.heads[b] = i
    }
    for (let i = 0; i < people.length; i++) {
      const p = people[i],
        dx = p.x - me.x,
        dz = p.z - me.z
      p.d2 = dx * dx + dz * dz
      const every = p.d2 < 625 ? 1 : p.d2 < 3600 ? 3 : 8
      if ((p.id + this.frame) % every === 0) {
        const h = Math.min(0.25, this.now - p.last)
        p.last = this.now
        if (h > 0) this.steer(p, h, p.d2 < 16 ? me : null)
      }
      if (p.mode === LIMP) continue
      p.x += p.vx * dt
      p.z += p.vz * dt
      const v = length(p.vx, p.vz)
      p.speed += (v - p.speed) * Math.min(1, dt * 8)
      p.phase += p.speed * dt * 3.1
      if (p.leaving ? p.fade > 0 : p.fade < 1) p.fade = clamp(p.fade + (p.leaving ? -dt : dt) * 0.5)
      if (p.hop > 0) p.hop = Math.max(0, p.hop - dt)
    }
    for (let i = people.length - 1; i >= 0; i--)
      if (people[i].gone) {
        people[i].gone = false
        this.remove(i)
      }
  }
  // Knocked by someone. Weak ones only make them stumble.
  nudge(p, vx, vz) {
    if (p.mode === SIT || p.mode === LIMP) return
    p.wx += vx
    p.wz += vz
    const v = length(p.wx, p.wz)
    if (v > 5) {
      p.wx *= 5 / v
      p.wz *= 5 / v
    }
    p.stagger = Math.max(p.stagger, 0.9)
  }
  fall(p) {
    if (p.spot >= 0) this.free(p)
    if (p.mode !== LIMP) p.back = p.mode
    p.mode = LIMP
    p.vx = p.vz = p.wx = p.wz = p.sx = p.sz = p.speed = 0
  }
  rise(p, x, z) {
    p.x = x
    p.z = z
    p.mode = WALK
    p.stagger = 0.6
    if (!p.tree || p.back === TALK || p.back === SIT || p.back === QUEUE || p.back === GOTO) {
      if (p.stop >= 0) this.divert(p)
      else this.goOn(p)
    } else this.join(p)
  }
}
const bucket = (x, z) => ((Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0) % BUCKETS
