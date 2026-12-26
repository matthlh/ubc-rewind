// When classes change, who leaves which building, and the way they walk. No drawing here, so it can be tested without a browser.
// Everything follows from the time and a fixed seed, so two people standing in the same place see much the same crowd.

/* ---------- Vancouver time ---------- */
// Times are minutes since 1970 on a Vancouver wall clock: `t % 1440` is the time of day.
const zone = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Vancouver',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
})
let shiftAt = NaN,
  shift = 0
export function vancouver(ms) {
  const quarter = Math.floor(ms / 9e5)
  if (quarter !== shiftAt) {
    const p = Object.fromEntries(zone.formatToParts(quarter * 9e5).map(x => [x.type, Number(x.value)]))
    shift = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - quarter * 9e5
    shiftAt = quarter
  }
  return (ms + shift) / 6e4
}
export const localTime = (y, m, d, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min) / 6e4
export const weekday = day => (day + 4) % 7 // 0 is Sunday
const date = day => {
  const d = new Date(day * 864e5)
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]
}
const dayOf = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5)
export const sayTime = t => {
  const m = Math.floor(((t % 1440) + 1440) % 1440),
    h = Math.floor(m / 60)
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

/* ---------- The university year ---------- */
const nth = (y, m, wd, n) => {
  const first = dayOf(y, m, 1)
  return first + ((wd - weekday(first) + 7) % 7) + (n - 1) * 7
}
const onWeekday = d => d + (weekday(d) === 6 ? 2 : weekday(d) === 0 ? 1 : 0)
function easter(y) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    h = (19 * a + b - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
    l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    n = h + l - 7 * m + 114
  return dayOf(y, Math.floor(n / 31), (n % 31) + 1)
}
const holidays = new Map()
function daysOff(y) {
  if (!holidays.has(y))
    holidays.set(
      y,
      new Set([
        onWeekday(dayOf(y, 1, 1)),
        nth(y, 2, 1, 3),
        easter(y) - 2,
        easter(y) + 1,
        dayOf(y, 5, 24) - ((weekday(dayOf(y, 5, 24)) + 6) % 7),
        onWeekday(dayOf(y, 7, 1)),
        nth(y, 8, 1, 1),
        nth(y, 9, 1, 1),
        onWeekday(dayOf(y, 9, 30)),
        nth(y, 10, 1, 2),
        onWeekday(dayOf(y, 11, 11)),
        onWeekday(dayOf(y, 12, 25)),
        onWeekday(dayOf(y, 12, 26)) + (weekday(dayOf(y, 12, 25)) % 6 ? 0 : 1),
      ]),
    )
  return holidays.get(y)
}
// How full classes are, 0 to 1. Checked against the UBC Vancouver academic calendar for 2026/27, and close for other years.
export function season(day) {
  const [y, m, d] = date(day),
    md = m * 100 + d
  if (daysOff(y).has(day) || md >= 1223 || md <= 101) return { classes: 0, name: 'holiday' }
  const firstMonday = nth(y, 2, 1, 3)
  if ((md >= 1109 && md <= 1111) || (day >= firstMonday && day < firstMonday + 5)) return { classes: 0, name: 'break' }
  if ((day > nth(y, 9, 1, 1) && md <= 1207) || (md >= 105 && md <= 412)) return { classes: 1, name: 'term' }
  if ((md > 412 && md < 428) || md > 1207) return { classes: 0.4, name: 'exams' }
  if (md >= 510 && md <= 814) return { classes: 0.55, name: 'summer' }
  return { classes: 0, name: 'break' }
}

/* ---------- Class changes ---------- */
// UBC lectures run 50 or 80 minutes and stop ten minutes before the next slot. Mondays, Wednesdays and Fridays are mostly
// 50-minute classes on the hour. Tuesdays and Thursdays are mostly 80-minute ones, with a few labs still ending at :50.
const MWF = [
  [530, 0.35],
  [590, 0.75],
  [650, 0.97],
  [710, 1],
  [770, 0.9],
  [830, 0.95],
  [890, 1.05],
  [950, 0.8],
  [1010, 0.6],
  [1070, 0.32],
]
const TTH = [
  [530, 0.1],
  [560, 0.55],
  [590, 0.1],
  [650, 0.97],
  [710, 0.14],
  [740, 1],
  [770, 0.12],
  [830, 0.96],
  [890, 0.2],
  [920, 0.95],
  [950, 0.12],
  [1010, 0.68],
  [1070, 0.14],
  [1100, 0.22],
]
const cache = new Map()
export function changesOn(day) {
  if (!cache.has(day)) {
    if (cache.size > 40) cache.clear()
    const wd = weekday(day),
      k = season(day).classes
    cache.set(
      day,
      wd === 0 || wd === 6 || !k
        ? []
        : (wd % 2 ? MWF : TTH).map(([at, size]) => ({ at: day * 1440 + at, size: size * k })),
    )
  }
  return cache.get(day)
}
const LET_OUT = 3.2 // minutes for a building to empty
const eased = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))
// How much of the wave is walking right now: up fast, then thinning, and gone after a quarter of an hour.
export const swell = u => (u <= 0 || u >= 13.5 ? 0 : eased(u / 3) * (1 - eased((u - 4) / 9.5)))
export function wave(t) {
  let v = 0
  for (const c of changesOn(Math.floor(t / 1440))) v = Math.max(v, Math.min(1, c.size) * swell(t - c.at))
  return v
}
// The next change worth watching. Outside class hours, that is 2:50 or so on the next day with classes.
export function nextChange(t) {
  const day = Math.floor(t / 1440),
    today = changesOn(day).find(c => c.at > t && c.size >= 0.3)
  if (today) return today
  for (let d = day + 1; d < day + 200; d++) {
    const list = changesOn(d)
    if (list.length) return list.reduce((a, b) => (b.size > a.size ? b : a))
  }
  return null
}
// Everyday comings and goings, 0 to 1, whatever the classes are doing.
const HOURS = [
  0.12, 0.07, 0.04, 0.03, 0.03, 0.05, 0.12, 0.3, 0.65, 0.9, 1, 1, 1, 1, 1, 1, 0.95, 0.85, 0.7, 0.55, 0.45, 0.36, 0.27,
  0.18,
]
export function bustle(t) {
  const day = Math.floor(t / 1440),
    h = (t - day * 1440) / 60,
    i = Math.floor(h),
    f = h - i,
    wd = weekday(day),
    s = season(day)
  return (
    (HOURS[i] * (1 - f) + HOURS[(i + 1) % 24] * f) *
    (s.name === 'holiday' ? 0.4 : wd === 0 ? 0.42 : wd === 6 ? 0.48 : s.name === 'break' ? 0.5 : 0.5 + 0.5 * s.classes)
  )
}
export function sayMoment(t) {
  const day = Math.floor(t / 1440),
    wd = weekday(day),
    hour = (t % 1440) / 60,
    s = season(day),
    list = changesOn(day)
  const last = list.findLast(c => c.at <= t && c.size >= 0.1),
    ago = last ? t - last.at : 99,
    next = list.find(c => c.at > t && c.size >= 0.3)
  if (ago < 3.5) return 'classes just let out'
  if (ago < 8) return 'everyone is changing class'
  if (ago < 13.5) return 'the last few are running late'
  if (hour < 5 || hour >= 23) return 'campus is asleep, mostly'
  if (wd === 0 || wd === 6) return 'a quiet weekend'
  if (s.name === 'holiday') return 'a quiet holiday'
  if (s.name === 'break') return 'no classes today'
  if (next && hour < 8) return 'early, before class'
  return next
    ? `classes are in until ${sayTime(next.at)}`
    : hour < 18.5
      ? 'classes are done for the day'
      : 'a quiet evening'
}

/* ---------- Chance you can repeat ---------- */
export const mix = (a, b = 0, c = 0) => {
  let h =
    Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^
    Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^
    Math.imul(c + 0x165667b1, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}
export const chance = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/* ---------- The walking network ---------- */
export const PACE = [1, 1, 0.62, 1.1, 1, 1, 1] // speed on each kind of path
const COST = [1, 0.74, 1.2, 1, 1.3, 1.6, 1.4] // people drift towards the malls
export class Network {
  constructor(file) {
    this.kinds = file.kinds
    const n = (this.count = file.nodes.length / 2),
      m = (this.edges = file.edges.length / 4)
    this.x = new Float32Array(n)
    this.z = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      this.x[i] = file.nodes[i * 2] / 10
      this.z[i] = file.nodes[i * 2 + 1] / 10
    }
    this.a = new Int16Array(m)
    this.b = new Int16Array(m)
    this.w = new Float32Array(m)
    this.kind = new Uint8Array(m)
    this.len = new Float32Array(m)
    this.from = new Int32Array(n + 1)
    for (let e = 0; e < m; e++) {
      const [a, b, w, k] = [file.edges[e * 4], file.edges[e * 4 + 1], file.edges[e * 4 + 2], file.edges[e * 4 + 3]]
      this.a[e] = a
      this.b[e] = b
      this.w[e] = w / 10
      this.kind[e] = k
      this.len[e] = Math.max(0.05, Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]))
      this.from[a + 1]++
      this.from[b + 1]++
    }
    for (let i = 0; i < n; i++) this.from[i + 1] += this.from[i]
    this.out = new Int16Array(m * 2)
    const at = this.from.slice()
    for (let e = 0; e < m; e++) {
      this.out[at[this.a[e]]++] = e
      this.out[at[this.b[e]]++] = e
    }
    this.doors = file.doors.map(([node, building, main, x, z]) => ({ node, building, main, x: x / 10, z: z / 10 }))
    this.benches = file.benches
    this.stops = file.stops
    this.trees = new Map()
    this.far = new Float32Array(n)
    this.heap = new Int32Array(m * 2 + 2)
    this.rank = new Float32Array(m * 2 + 2)
  }
  other(e, n) {
    return this.a[e] === n ? this.b[e] : this.a[e]
  }
  // For every point, which path to take next to get to `goal`. -1 at the goal itself, or if there is no way.
  tree(goal) {
    let next = this.trees.get(goal)
    if (next) return next
    next = new Int16Array(this.count).fill(-1)
    const { far, heap, rank } = this
    let size = 0
    far.fill(Infinity)
    far[goal] = 0
    const push = (n, d) => {
      let i = size++
      while (i) {
        const p = (i - 1) >> 1
        if (rank[p] <= d) break
        heap[i] = heap[p]
        rank[i] = rank[p]
        i = p
      }
      heap[i] = n
      rank[i] = d
    }
    push(goal, 0)
    while (size) {
      const n = heap[0],
        d = rank[0],
        last = heap[--size],
        ld = rank[size]
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= size) break
        if (c + 1 < size && rank[c + 1] < rank[c]) c++
        if (rank[c] >= ld) break
        heap[i] = heap[c]
        rank[i] = rank[c]
        i = c
      }
      heap[i] = last
      rank[i] = ld
      if (d > far[n]) continue
      for (let k = this.from[n]; k < this.from[n + 1]; k++) {
        const e = this.out[k],
          o = this.other(e, n),
          c = Math.fround(d + this.len[e] * COST[this.kind[e]]) // rounded like `far`, or a tie is queued again and again
        if (c < far[o]) {
          far[o] = c
          next[o] = e
          push(o, c)
        }
      }
    }
    this.trees.set(goal, next)
    return next
  }
  walk(start, goal) {
    const t = this.tree(goal),
      out = [start]
    let metres = 0,
      n = start
    while (n !== goal) {
      const e = t[n]
      if (e < 0) return null
      metres += this.len[e]
      n = this.other(e, n)
      out.push(n)
    }
    return { nodes: out, metres }
  }
}

/* ---------- Who goes where ---------- */
const PEOPLE_PER_CHANGE = 3600,
  WALKS_A_MINUTE = 85
const HUBS = [
  [/Student Nest/, 9],
  [/UBC Life Building/, 5],
  [/Barber Learning/, 6],
  [/Koerner Library/, 4],
  [/Bookstore/, 2.5],
  [/Woodward Library/, 1.5],
  [/Aquatic Centre/, 1.5],
  [/Recreation Centre/, 1.5],
  [/Brock Hall/, 1.5],
  [/David Lam/, 1],
  [/Gateway Health/, 1.5],
  [/Chan Centre|Museum of Anthropology/, 0.6],
]
const LECTURES =
  /Buchanan(?! Tower)|Hebb|Hennings|Life Sciences Centre|Angus|Woodward Instructional|Scarfe|Swing Space|Geography|MacMillan|Forest Sciences|Earth Sciences|Mathematics|Klinck|Computer Science|Chemical and Bio|Civil and Mech|MacLeod|Wesbrook Building|Biological|Chemistry|Allard|Kenny|Friedman|Pharmaceutical|Orchard Commons|Neville/
export const TEACH = 0,
  HUB = 1,
  HOME = 2,
  BUS = 3
export class Plan {
  // places: building properties. stops: [x, z, turn, shelter, name] from the street file.
  constructor(net, places, stops = [], benches = []) {
    this.net = net
    const doorsOf = new Map(),
      list = (this.sources = [])
    net.doors.forEach((d, i) => {
      if (!doorsOf.has(d.building)) doorsOf.set(d.building, [])
      doorsOf.get(d.building).push(i)
    })
    for (const p of places) {
      const doors = doorsOf.get(p.id)
      if (!doors) continue
      const size = Math.min(26000, p.area || 0),
        hub = HUBS.find(([re]) => re.test(p.name))?.[1] ?? 0
      const s = {
        id: p.id,
        name: p.name,
        doors,
        x: net.doors[doors[0]].x,
        z: net.doors[doors[0]].z,
        teach: 0,
        hub,
        home: 0,
      }
      if ((/Academic/.test(p.use) && size > 700) || /Orchard Commons/.test(p.name))
        s.teach =
          (size / 1000) ** 0.85 *
          (LECTURES.test(p.name) ? 1.5 : 0.55) *
          (/Library|Comparative Medicine|Learning Centre/.test(p.name) ? 0.25 : 1)
      if (/StudentHousing|Commons/.test(p.use)) s.home = (size / 1000) ** 0.8
      else if (/Housing/.test(p.use)) s.home = (size / 1000) ** 0.8 * 0.3
      if (/Commercial|Athletics/.test(p.use)) s.hub ||= 0.8
      if (/Services|Administrative|Research/.test(p.use) && size > 1500) s.hub ||= 0.5
      if (s.teach || s.hub || s.home) list.push(s)
    }
    const sum = k => list.reduce((n, s) => n + s[k], 0) || 1
    this.total = { teach: sum('teach'), hub: sum('hub'), home: sum('home') }
    this.halts = net.stops.map(([node, i]) => ({
      node,
      i,
      x: stops[i][0],
      z: stops[i][1],
      turn: stops[i][2],
      pull: /UBC Exchange/.test(stops[i][4]) ? (/Unloading/.test(stops[i][4]) ? 0 : 3) : 0.5,
    }))
    this.seats = net.benches.map(([node, i]) => ({ node, i, x: benches[i][0], z: benches[i][1], turn: benches[i][2] }))
    this.odds = new Map()
  }
  // People coming out of a building in one minute.
  flow(s, minute) {
    const day = Math.floor(minute / 1440),
      i = this.sources.indexOf(s)
    let out = 0
    for (const c of changesOn(day)) {
      const u = minute - c.at
      if (u < -4 || u > 9) continue
      const fill = 0.55 + 0.9 * (mix(c.at, i, 5) / 4294967296)
      if (s.teach)
        out +=
          PEOPLE_PER_CHANGE *
          (s.teach / this.total.teach) *
          fill *
          c.size *
          (eased((u + 1) / LET_OUT) - eased(u / LET_OUT))
      // The other way: people heading in for the class about to start.
      const inward = eased((u + 3) / 8) - eased((u + 2) / 8)
      if (inward > 0)
        out +=
          PEOPLE_PER_CHANGE *
          0.36 *
          ((0.5 * s.hub) / this.total.hub + (0.5 * s.home) / this.total.home) *
          c.size *
          inward
    }
    const T = this.total,
      hour = (minute % 1440) / 60,
      late = hour > 19 || hour < 7
    out +=
      WALKS_A_MINUTE *
      bustle(minute) *
      (late
        ? (0.15 * s.teach) / T.teach + (0.4 * s.hub) / T.hub + (0.45 * s.home) / T.home
        : (0.42 * s.teach) / T.teach + (0.3 * s.hub) / T.hub + (0.28 * s.home) / T.home)
    return out
  }
  // Places of one kind, likelier the closer they are, as a running total to pick from.
  near(kind, i) {
    const key = kind * 4096 + i
    let run = this.odds.get(key)
    if (!run) {
      const from = this.sources[i],
        list = kind === BUS ? this.halts : this.sources
      let sum = 0
      run = Float32Array.from(list, o => {
        const d = Math.hypot(o.x - from.x, o.z - from.z),
          k = kind === TEACH ? o.teach : kind === HUB ? o.hub : kind === HOME ? o.home : o.pull
        return (sum += o === from || d > 600 ? 0 : k * Math.exp(-d / 230))
      })
      this.odds.set(key, run)
    }
    const total = run[run.length - 1]
    return total > 0 ? run : null
  }
  choose(kind, i, u) {
    const run = this.near(kind, i)
    if (!run) return -1
    const x = u * run[run.length - 1]
    let lo = 0,
      hi = run.length - 1
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (run[m] > x) hi = m
      else lo = m + 1
    }
    return lo
  }
  // Everyone setting off in one minute, as small groups. from and to let the work be spread over frames.
  departures(minute, from = 0, to = this.sources.length, into = []) {
    const day = Math.floor(minute / 1440),
      hour = (minute % 1440) / 60,
      change = changesOn(day).findLast(c => c.at <= minute + 3),
      ago = change ? minute - change.at : 99
    const rush = ago > -4 && ago < 6,
      night = hour > 19 || hour < 7,
      late = hour > 15.7
    for (let i = from; i < Math.min(to, this.sources.length); i++) {
      const s = this.sources[i],
        r = chance(mix(minute, i)),
        groups = Math.floor(this.flow(s, minute) / 1.62 + r())
      for (let k = 0; k < groups; k++) {
        const u = r(),
          size = u < 0.57 ? 1 : u < 0.85 ? 2 : u < 0.96 ? 3 : 4,
          pick = r()
        const toClass = (rush && !s.teach) || (rush && s.teach && ago < 1 && pick < 0.2)
        let kind = toClass
          ? TEACH
          : night
            ? pick < 0.72
              ? HOME
              : pick < 0.9
                ? HUB
                : BUS
            : late
              ? pick < 0.26
                ? TEACH
                : pick < 0.44
                  ? HUB
                  : pick < 0.74
                    ? HOME
                    : BUS
              : rush
                ? pick < 0.5
                  ? TEACH
                  : pick < 0.7
                    ? HUB
                    : pick < 0.86
                      ? HOME
                      : BUS
                : pick < 0.4
                  ? TEACH
                  : pick < 0.68
                    ? HUB
                    : pick < 0.9
                      ? HOME
                      : BUS
        let goal = this.choose(kind, i, r())
        if (goal < 0) goal = this.choose((kind = HOME), i, r())
        if (goal < 0) goal = this.choose((kind = HUB), i, r())
        if (goal < 0) continue
        const target = kind === BUS ? null : this.sources[goal],
          hurry = (toClass && ago > 2 && r() < 0.45) || r() < 0.03
        const p = {
          seed: mix(minute, i, k + 1),
          start: minute + r(),
          size: hurry ? 1 : size,
          door: s.doors[Math.floor(r() * s.doors.length)],
          goal: target ? target.doors[Math.floor(r() * target.doors.length)] : -1,
          stop: target ? -1 : goal,
          bench: -1,
          talk: 0,
          dwell: 0,
          pace: hurry ? 2.1 + r() * 0.7 : 1.2 + r() * 0.42 - (size - 1) * 0.03,
          lane: 0.12 + r() * 0.75,
          rank: r(),
          hurry,
        }
        const habit = r()
        if (!hurry && this.seats.length && habit < (rush || night ? 0.012 : 0.07)) {
          p.bench = this.bench(i, r())
          p.dwell = 180 + r() * 660
        } else if (!hurry && size > 1 && habit > (night ? 0.93 : 0.84)) {
          p.talk = 3.5 + r() * 9
          p.dwell = 50 + r() * (rush ? 130 : 260)
        }
        into.push(p)
      }
    }
    return into
  }
  bench(i, u) {
    const s = this.sources[i]
    s.benches ??= this.seats
      .map((b, k) => [k, Math.hypot(b.x - s.x, b.z - s.z)])
      .filter(b => b[1] < 260)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 40)
      .map(b => b[0])
    return s.benches.length ? s.benches[Math.floor(u * u * s.benches.length)] : -1
  }
}
