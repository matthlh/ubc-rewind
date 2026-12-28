// The race down Main Mall: where it goes, what counts as passing a checkpoint, and who is ahead. No drawing here, so tests can run it.
import { wrap } from '../engine/maths.js'

// A line down the middle of Main Mall, from its north end. d is metres from the start line, going north. x and z are the map's.
const TOP = [-268.88, -378.41],
  WAY = Math.atan2(401.08, 743.31),
  SIN = Math.sin(WAY),
  COS = Math.cos(WAY),
  START = 822 // metres from TOP. The engineers' E is at 845
// Everyone faces this way at the start.
export const YAW = WAY
// Each has to be passed in order, and the last is the finish. None is near a work by an Indigenous artist or a building in
// quiet.js, and test/race.test.mjs keeps it that way.
export const GATES = [122, 242, 375, 504, 632, 745]
export const LENGTH = GATES.at(-1)
// The mall between its two rows of trees: that far to the left and to the right of the middle.
export const LEFT = -13.5,
  RIGHT = 15.5
// The paved ways either side of the grass, where the lines are painted.
export const LANES = [
  [-11.4, -6],
  [8, 13.8],
]
export const spotAt = (d, side = 0) => {
  const s = START - d
  return { x: TOP[0] + SIN * s + COS * side, z: TOP[1] + COS * s - SIN * side }
}
export const along = (x, z) => {
  const dx = x - TOP[0],
    dz = z - TOP[1]
  return { d: START - (dx * SIN + dz * COS), side: dx * COS - dz * SIN }
}
// Where the i-th person waits: two lanes, three abreast in each, then the next row back.
const ABREAST = [9.4, -7.2, 11, -8.8, 12.6, -10.4]
export const place = i => spotAt(-2 - Math.floor(i / 6) * 3, ABREAST[i % 6])

export const COUNT = 3, // seconds of 3, 2, 1
  GATHER = 15, // seconds friends have to join
  LONGEST = 600,
  LEAP = 12 // nobody covers this many metres between two frames without the map or a cheat

/* ---------- One person's run ---------- */
export const newRun = (x, z) => ({ t: 0, next: 0, ...along(x, z), fair: true, done: false, missed: false })
// One frame of it: you are now at (x, z), dt seconds later. Returns 'gate' or 'finish' when you have just passed one.
export function step(run, x, z, dt) {
  const { d, side } = run,
    now = along(x, z),
    leap = Math.hypot(now.d - d, now.side - side) > LEAP
  if (!run.done) run.t += dt
  run.d = now.d
  run.side = now.side
  if (leap) run.fair = false
  if (run.done) return ''
  const gate = GATES[run.next]
  run.missed = now.d > gate + 6
  if (leap || d >= gate || now.d < gate) return ''
  // Where exactly you crossed it, for which side of the trees that was and for the hundredths.
  const k = (gate - d) / (now.d - d),
    where = side + (now.side - side) * k
  if (where < LEFT - 1.5 || where > RIGHT + 1.5) return ''
  run.missed = false
  run.next++
  if (run.next < GATES.length) return 'gate'
  run.t -= dt * (1 - k)
  run.done = true
  return 'finish'
}

export const clock = t => {
  const tenths = Math.round(t * 10)
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`
}
export const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

/* ---------- Your best run, to race against ---------- */
export const EVERY = 0.25 // seconds between the points kept
const FAST = 45 // nobody is this quick, so a time under it is a broken save
// One long list of whole numbers: metres along, metres to the side and the way you faced, each made whole by these.
const WHOLE = [10, 10, 100]
export class Trail {
  constructor(list = []) {
    this.list = list
  }
  // Call every frame. It keeps a point when the next one is due.
  add(t, d, side, yaw) {
    if (t >= (this.list.length / 3) * EVERY && this.list.length < (LONGEST / EVERY) * 3)
      this.list.push(...[d, side, wrap(yaw)].map((v, i) => Math.round(v * WHOLE[i])))
  }
  get long() {
    return this.list.length / 3
  }
  point(i) {
    i = Math.max(0, Math.min(this.long - 1, i)) * 3
    return WHOLE.map((w, j) => this.list[i + j] / w)
  }
  at(t) {
    const i = Math.floor(t / EVERY),
      k = Math.min(1, t / EVERY - i),
      [d, side, yaw] = this.point(i),
      b = this.point(i + 1)
    return { d: d + (b[0] - d) * k, side: side + (b[1] - side) * k, yaw: yaw + wrap(b[2] - yaw) * k }
  }
  // When it was this far along, or null if it never was.
  when(d) {
    for (let i = 1; i < this.long; i++) {
      const a = this.point(i - 1)[0],
        b = this.point(i)[0]
      if (b >= d) return (i - 1 + (b > a ? Math.max(0, (d - a) / (b - a)) : 0)) * EVERY
    }
    return null
  }
}
// What was saved, or null if it is nothing we can use.
export function readBest(v) {
  const { t, trail } = v ?? {}
  if (!Number.isFinite(t) || t < FAST || t > LONGEST) return null
  const good = Array.isArray(trail) && trail.length > 60 && trail.length % 3 === 0 && trail.every(Number.isFinite)
  return { t, trail: good ? new Trail(trail) : null }
}

/* ---------- Racing friends ---------- */
// What players in a lobby tell each other, all numbers. race is any whole number, and keeps two races apart.
//   race-call  race, left          a race starts in this many seconds, and you can come. Said again every second
//   race-at    race, d, next       I am in it, and this is how far I have got
//   race-end   race, t             I finished, in this time
//   race-out   race                I left it
export const newRace = (random = Math.random) => 1 + Math.floor(random() * 4999)
const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high,
  within = (v, low, high) => Number.isFinite(v) && v >= low && v <= high
const FIT = {
  'race-call': ([left]) => within(left, 0, GATHER + 1) && { left },
  'race-at': ([d, next]) => within(d, -5000, 5000) && whole(next, 0, GATES.length) && { d, next },
  'race-end': ([t]) => within(t, FAST, LONGEST) && { t },
  'race-out': () => ({}),
}
// Someone else's browser says these, so only sensible ones count.
export function heard(k, n) {
  if (!Object.hasOwn(FIT, k) || !Array.isArray(n) || !whole(n[0], 1, 4999)) return null
  const rest = FIT[k](n.slice(1))
  return rest ? { k, race: n[0], ...rest } : null
}
// Everyone in one race, you included. Each person times themselves from their own "Go", so a slow connection costs nobody.
export class Field {
  constructor(race, me) {
    this.race = race
    this.all = new Map()
    this.at(me, 0, 0)
  }
  at(id, d, next) {
    const r = this.all.get(id)
    if (!r) this.all.set(id, { id, d, next, t: null, out: false })
    else if (r.t === null && !r.out) Object.assign(r, { d, next })
  }
  end(id, t) {
    this.at(id, LENGTH, GATES.length)
    const r = this.all.get(id)
    if (!r.out) r.t ??= t
  }
  out(id) {
    const r = this.all.get(id)
    if (r && r.t === null) r.out = true
  }
  // Where someone lines up. Everyone works it out the same way, so no two people get one spot.
  slot(id) {
    return [...this.all.values()]
      .filter(r => !r.out)
      .map(r => r.id)
      .sort((a, b) => a - b)
      .indexOf(id)
  }
  // First to last: finished, by time, then by how far they have got, then whoever left. Metres past a checkpoint you
  // missed don't count.
  order() {
    const got = r => Math.min(r.d, GATES[r.next] ?? LENGTH)
    return [...this.all.values()].sort(
      (a, b) =>
        a.out - b.out || (a.t === null) - (b.t === null) || (a.t === null ? got(b) - got(a) : a.t - b.t) || a.id - b.id,
    )
  }
  rank(id) {
    return this.order().findIndex(r => r.id === id) + 1
  }
  get going() {
    return [...this.all.values()].filter(r => r.t === null && !r.out).length
  }
}
