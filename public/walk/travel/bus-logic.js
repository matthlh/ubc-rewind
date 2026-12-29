// How the 99 drives: along its real route, slower in corners, stopping where it really stops. No drawing here, so tests can run it.
// One loop is worked out in advance and takes LOOP seconds. Where the bus is depends only on the real time everyone in a server
// shares, so it is in the same place on every screen. It waits for nobody: cars and people keep out of its way.
import { wrap } from '../engine/maths.js'

export const LENGTH = 18.2,
  JOINT = 10.4
const CRUISE = 9.4,
  PULL = 1,
  BRAKE = 1.5,
  GRIP = 1.3,
  STEP = 2,
  LAYOVER = 90,
  DWELL = 17,
  STOP_AND_LIGHTS = 42
export const LOOP = 600 // seconds from one bus to the next. What driving and stopping leave over, it is off campus

const headingOf = (dx, dz) => Math.atan2(-dx, -dz)

// A polyline you can walk along by distance.
export class Line {
  constructor(points) {
    this.points = points
    this.run = [0]
    for (let i = 1; i < points.length; i++)
      this.run.push(this.run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    this.length = this.run.at(-1)
  }
  at(s, out = {}) {
    const { run, points } = this
    s = Math.max(0, Math.min(this.length, s))
    let lo = 0,
      hi = run.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (run[mid] <= s) lo = mid
      else hi = mid
    }
    const k = (s - run[lo]) / (run[hi] - run[lo] || 1),
      [ax, az] = points[lo],
      [bx, bz] = points[hi]
    out.x = ax + (bx - ax) * k
    out.z = az + (bz - az) * k
    out.yaw = headingOf(bx - ax, bz - az)
    return out
  }
  // How far along the nearest point is, and how far off the line you are.
  find(x, z, from = 0, to = this.length) {
    let best = { s: from, d: Infinity }
    for (let i = 1; i < this.points.length; i++) {
      if (this.run[i] < from || this.run[i - 1] > to) continue
      const [ax, az] = this.points[i - 1],
        [bx, bz] = this.points[i],
        dx = bx - ax,
        dz = bz - az,
        k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))),
        d = Math.hypot(ax + dx * k - x, az + dz * k - z)
      if (d < best.d) best = { s: this.run[i - 1] + k * (this.run[i] - this.run[i - 1]), d }
    }
    return best
  }
}

// In to campus, round the loop and out again, as one road.
export function routeOf(data) {
  const line = new Line([...data.in.line, ...data.out.line]),
    turn = new Line(data.in.line).length
  const stop = ([x, z], from, to, more) => ({ s: Math.min(line.length, line.find(x, z, from, to).s + 5), ...more })
  return {
    line,
    stops: [
      stop(data.in.stops[0], 0, turn, { name: 'Wesbrook Mall', wait: STOP_AND_LIGHTS }),
      stop(data.in.stops[1], 0, turn + 20, { name: 'UBC Exchange', wait: DWELL, last: true }),
      stop(data.out.stops[0], turn, line.length, { name: 'UBC Exchange', wait: LAYOVER, loop: true }),
      stop(data.out.stops[1], turn, line.length, { name: 'Wesbrook Mall', wait: DWELL }),
    ],
    limits: limitsOf(line),
  }
}
// The most speed each stretch allows, worked backwards so it brakes before a corner and not in it.
function limitsOf(line) {
  const n = Math.ceil(line.length / STEP) + 1,
    v = new Float32Array(n),
    a = {},
    b = {}
  for (let i = 0; i < n; i++) {
    const bend = Math.abs(wrap(line.at(i * STEP + 7, a).yaw - line.at(i * STEP - 7, b).yaw)) / 14
    v[i] = Math.min(CRUISE, Math.max(2.8, Math.sqrt(GRIP / Math.max(bend, 1e-4))))
  }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * BRAKE * STEP))
  return v
}

export const newBus = () => ({ s: LENGTH, v: 0, wait: 0, stop: null, served: null, gone: false })
// One moment of driving.
export function drive(bus, route, dt) {
  if (bus.gone) return
  if (bus.wait > 0) {
    bus.wait -= dt
    if (bus.wait <= 0) {
      bus.served = bus.stop
      bus.stop = null
    }
    return
  }
  const next = route.stops.find(t => t !== bus.served && t.s > bus.s - 0.5),
    toStop = next ? next.s - bus.s : Infinity,
    want = Math.min(route.limits[Math.round(bus.s / STEP)] ?? CRUISE, Math.sqrt(2 * BRAKE * Math.max(0, toStop - 0.15)))
  bus.v = want > bus.v ? Math.min(want, bus.v + PULL * dt) : Math.max(want, bus.v - BRAKE * 1.7 * dt)
  bus.s += bus.v * dt
  if (next && toStop < 0.4 && bus.v < 0.7) {
    bus.stop = next
    bus.wait = next.wait
    bus.v = 0
  }
  if (bus.s >= route.line.length) Object.assign(bus, { gone: true, v: 0 })
}

/* ---------- Where it is at a moment ---------- */
const TICK = 0.1 // seconds between the places written down
// How far along it is at every tick of a loop, or -1 while it is off campus.
export function timetable(route) {
  const bus = newBus(),
    at = new Float32Array(Math.round(LOOP / TICK) + 1)
  for (let i = 0; i < at.length; i++) {
    at[i] = bus.gone ? -1 : bus.s
    drive(bus, route, TICK / 2)
    drive(bus, route, TICK / 2)
  }
  return at
}
// Where it is at a time in seconds, and how fast it goes.
export function busAt(table, seconds, out = {}) {
  const t = (((seconds % LOOP) + LOOP) % LOOP) / TICK,
    i = Math.min(Math.floor(t), table.length - 2),
    [a, b] = [table[i], table[i + 1]]
  out.gone = a < 0 || b < 0
  out.s = out.gone ? LENGTH : a + (b - a) * (t - i)
  out.v = out.gone ? 0 : (b - a) / TICK
  return out
}
// The time to draw it at: dt on from the last frame, eased to the real time, so a clock that jitters or is put right by a
// moment doesn't shake whoever is aboard. Further out, it is simply the real time.
export function keepUp(at, real, dt) {
  const off = real - at - dt
  return Math.abs(off) > 2 ? real : at + Math.max(0, dt + off * (1 - Math.exp(-dt * 3)))
}

/* ---------- Seats ---------- */
// Metres right of the middle, and behind the front bumper. Windows first, on the left, where the first one has the best view.
const LEFT = [3.4, 4.26, 5.12, 5.98, 6.84, 7.7, 8.56],
  RIGHT = [3.4, 4.26, 7.7, 8.56]
export const SEATS = [0.98, 0.52].flatMap(x => [...LEFT.map(z => [-x, z]), ...RIGHT.map(z => [x, z])])
// The seat for someone: the one they have, unless someone who was here before them has it too, or else the first free one.
// taken: who has which, as a Map of id to place in SEATS.
export function seatFor(id, taken) {
  const others = [...taken].filter(([who]) => who !== id),
    mine = taken.get(id)
  if (mine !== undefined && !others.some(([who, seat]) => seat === mine && who < id)) return mine
  const free = SEATS.findIndex((_, i) => !others.some(([, seat]) => seat === i))
  return free < 0 ? id % SEATS.length : free
}
