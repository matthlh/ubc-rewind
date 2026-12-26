// How the 99 drives: along its real route, slower in corners, stopping where it really stops. No drawing here, so tests can run it.
export const LENGTH = 18.2,
  JOINT = 10.4
const CRUISE = 9.4,
  PULL = 1,
  BRAKE = 1.5,
  GRIP = 1.3,
  STEP = 2,
  LAYOVER = 45,
  DWELL = 17,
  STOP_AND_LIGHTS = 42,
  AWAY = 12

const headingOf = (dx, dz) => Math.atan2(-dx, -dz),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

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

export const newBus = (s = LENGTH) => ({ s, v: 0, wait: 0, stop: null, served: null, gone: 0, hail: false })
// One moment of driving. gap is the clear road ahead in metres. Returns how far it rolled.
export function drive(bus, route, dt, gap = Infinity) {
  if (bus.gone > 0) {
    bus.gone -= dt
    if (bus.gone <= 0) Object.assign(bus, newBus())
    return 0
  }
  if (bus.wait > 0) {
    bus.wait -= dt
    bus.v = 0
    if (bus.wait <= 0) {
      bus.served = bus.stop
      bus.stop = null
      bus.hail = false
    }
    return 0
  }
  const next = route.stops.find(t => t !== bus.served && t.s > bus.s - 0.5),
    toStop = next ? next.s - bus.s : Infinity
  // Someone aboard asked to get off here.
  const room = Math.min(toStop, Math.max(0, gap)),
    want = bus.hail
      ? 0
      : Math.min(route.limits[Math.round(bus.s / STEP)] ?? CRUISE, Math.sqrt(2 * BRAKE * Math.max(0, room - 0.15)))
  bus.v = want > bus.v ? Math.min(want, bus.v + PULL * dt) : Math.max(want, bus.v - BRAKE * 1.7 * dt)
  const step = bus.v * dt
  bus.s += step
  if (next && toStop < 0.4 && bus.v < 0.7) {
    bus.stop = next
    bus.wait = next.wait
    bus.v = 0
  } else if (bus.hail && bus.v < 0.05) {
    bus.stop = { name: 'the side of the road', s: bus.s }
    bus.wait = 6
  }
  if (bus.s >= route.line.length) Object.assign(bus, { gone: AWAY, v: 0 })
  return step
}

/* ---------- The race ---------- */
// It starts on University Boulevard, beside the golf course, and ends where the 99 lets everyone off.
export const RACE_FROM = [960, -156]
export function raceOf(route) {
  const end = route.stops.find(t => t.last),
    start = route.line.find(...RACE_FROM, 0, end.s).s
  return { start, end: end.s, length: end.s - start }
}
export const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
