// Your own timetable: checking what was typed, putting a day in order, and the walk from each class to the next.
// No drawing here, so it can be tested without a browser. A timetable says where a person will be and when, so it is kept
// only in this browser, through engine/store.js. Nothing in this file, or in phone-timetable.js, sends it anywhere.
import { closest } from '../buildings/campus.js'
import { sayTime } from '../crowd/crowd-plan.js'
import { WALK } from '../people/pace.js'

export const KEY = 'rewind-timetable',
  DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], // 0 is Sunday, as game.clock.day
  WEEK = [1, 2, 3, 4, 5, 6, 0], // the order they are shown in
  MOST = 40, // classes kept
  LABEL = 40, // letters in a label
  // Guessed: an ordinary walk for an adult, in m/s, about 5 km/h. Not measured on campus. See docs/BUILDING.md.
  REAL_WALK = 1.4,
  SPARE = 2, // minutes to spare, or fewer, is tight
  REACH = 18 // metres from a door that counts as being there. More than THERE in waypoint-logic.js, so the walk moves on first

/* ---------- What was typed ---------- */
// '9', '9:30', '0930', '9.30', '2:30 pm' and '14:30' are all times. Gives minutes since midnight, or null.
export function readTime(text) {
  if (typeof text === 'number') return Number.isInteger(text) && text >= 0 && text < 1440 ? text : null
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?\s*([ap])?\.?m?\.?$/i.exec(String(text ?? '').trim())
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0),
    half = m[3]?.toLowerCase()
  if (half) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (half === 'p' ? 12 : 0)
  }
  return h > 23 || min > 59 ? null : h * 60 + min
}
// What a time box on a page wants: '09:30'.
export const boxTime = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
export const sayClass = c => `${sayTime(c.start)} to ${sayTime(c.end)}`
const clean = text =>
  String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LABEL)

// One class as typed: { days: [1, 3, 5], start, end, place, label }. start and end may be text. places is the game's own list
// of buildings, each with an id and a name. Gives { ok: true, entry } tidied, or { ok: false, why } in words a player can read.
export function tidy(typed, places) {
  const days = [...new Set((typed?.days ?? []).map(Number))].filter(d => Number.isInteger(d) && d >= 0 && d < 7),
    start = readTime(typed?.start),
    end = readTime(typed?.end),
    place = places.find(p => p.id === typed?.place)
  if (!place) return { ok: false, why: 'Pick a building from the list.' }
  if (!days.length) return { ok: false, why: 'Pick at least one day.' }
  if (start === null) return { ok: false, why: 'The start time is not a time. Try 9:30 or 2:00 pm.' }
  if (end === null) return { ok: false, why: 'The end time is not a time. Try 10:50 or 3:20 pm.' }
  if (end <= start) return { ok: false, why: 'The class ends before it starts.' }
  return {
    ok: true,
    entry: {
      days: days.sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b)),
      start,
      end,
      place: place.id,
      label: clean(typed.label),
    },
  }
}
// The classes already in the list that this one runs into, on a day they share. `but` is the place in the list being edited.
export const clashes = (list, entry, but = -1) =>
  list.filter(
    (c, i) => i !== but && c.start < entry.end && entry.start < c.end && c.days.some(d => entry.days.includes(d)),
  )

// Adds a class, or changes the one at `at`. Gives { ok, list } or { ok: false, why }. The list given is never changed.
export function put(list, typed, places, at = -1) {
  const t = tidy(typed, places)
  if (!t.ok) return t
  const hit = clashes(list, t.entry, at)[0]
  if (hit)
    return {
      ok: false,
      why: `That is at the same time as ${hit.label || nameOf(places, hit.place)}, ${sayClass(hit)}.`,
    }
  if (at < 0 && list.length >= MOST) return { ok: false, why: `That is the most classes this keeps: ${MOST}.` }
  const next = [...list]
  if (at >= 0 && at < next.length) next[at] = t.entry
  else next.push(t.entry)
  return { ok: true, list: next }
}
export const without = (list, at) => list.filter((_, i) => i !== at)
export const nameOf = (places, id) => places.find(p => p.id === id)?.name ?? 'A building that is gone'

/* ---------- Kept in this browser, and nowhere else ---------- */
// What was saved can be old or changed by hand, so every class is checked again. Ones that no longer make sense are left out.
export function load(store, places) {
  const saved = store.get(KEY, [])
  let list = []
  for (const c of Array.isArray(saved) ? saved.slice(0, MOST * 2) : []) {
    const next = put(list, c, places)
    if (next.ok) list = next.list
  }
  return list
}
export const save = (store, list) => store.set(KEY, list.slice(0, MOST))
// null is what the store keeps for nothing at all: no class, day or building is left behind.
export const clear = store => store.set(KEY, null)

/* ---------- A day ---------- */
// The classes on one day of the week, earliest first. Each keeps `at`, its place in the whole list, for editing.
export const onDay = (list, day) =>
  list
    .map((c, at) => ({ ...c, at }))
    .filter(c => c.days.includes(day))
    .sort((a, b) => a.start - b.start || a.end - b.end)
// The class that is on, or the next one today. minutes is the time since midnight. Null when the day is over.
export function nextClass(list, day, minutes) {
  const c = onDay(list, day).find(c => c.end > minutes)
  return c ? { ...c, on: c.start <= minutes, in: Math.max(0, c.start - minutes) } : null
}

/* ---------- The way between two buildings ---------- */
// net is the Network in crowd-plan.js, made from campuses/<id>.paths.json: the same paths the students in the game walk.
// Between two buildings it tries every pair of doors and keeps the shortest. Null if a building has no door on the paths,
// or no path joins them. metres is along the paths; line is how the points go, as [x, z, x, z, ...].
export function wayBetween(net, from, to) {
  const out = net.doors.filter(d => d.building === from),
    into = net.doors.filter(d => d.building === to)
  if (!out.length || !into.length) return null
  if (from === to) return { metres: 0, line: [out[0].x, out[0].z], door: out[0], from: out[0] }
  let best = null
  for (const b of into)
    for (const a of out) {
      const w = net.walk(a.node, b.node)
      if (w && !(best?.metres <= w.metres)) best = { ...w, door: b, from: a }
    }
  if (!best) return null
  const line = []
  for (const n of best.nodes) line.push(net.x[n], net.z[n])
  return { metres: best.metres, line, door: best.door, from: best.from }
}
// The way from where you stand to a building: from the point on the paths nearest you, to whichever of its doors is
// nearest along them. Null if you are more than `most` metres from any path, or there is no way.
export function wayFrom(net, x, z, to, most = 60) {
  let start = -1,
    least = most
  for (let n = 0; n < net.count; n++) {
    const d = Math.hypot(net.x[n] - x, net.z[n] - z)
    if (d < least) {
      least = d
      start = n
    }
  }
  if (start < 0) return null
  let best = null
  for (const door of net.doors) {
    if (door.building !== to) continue
    const w = net.walk(start, door.node)
    if (w && !(best?.metres <= w.metres)) best = { ...w, door }
  }
  if (!best) return null
  const line = [x, z]
  for (const n of best.nodes) line.push(net.x[n], net.z[n])
  return { metres: best.metres + least, line, door: best.door }
}
// Minutes to walk it, at a real pace (a guess, see REAL_WALK) and at the pace you walk in the game.
export const realMinutes = metres => metres / REAL_WALK / 60
export const gameSeconds = metres => metres / WALK

// Every change of class on a day: from one class to the next, how far, how long it takes and how long there is.
// state: 'ok', 'tight' (SPARE minutes or fewer to spare), 'late' (the walk is longer than the gap) or 'lost' (no way found).
export function legs(net, list, day) {
  const classes = onDay(list, day),
    out = []
  for (let i = 1; i < classes.length; i++) {
    const a = classes[i - 1],
      b = classes[i],
      gap = b.start - a.end,
      way = wayBetween(net, a.place, b.place)
    if (!way) {
      out.push({ from: a, to: b, gap, way: null, metres: null, walk: null, spare: null, state: 'lost' })
      continue
    }
    const walk = realMinutes(way.metres),
      spare = gap - walk
    out.push({
      from: a,
      to: b,
      gap,
      way,
      metres: way.metres,
      walk,
      spare,
      state: spare < 0 ? 'late' : spare <= SPARE ? 'tight' : 'ok',
    })
  }
  return out
}
// One line about a change, for the phone.
export function sayLeg(leg) {
  const gap = `${leg.gap} min between classes`
  if (leg.state === 'lost') return `No path found on the map. ${gap}.`
  if (!leg.metres) return `Same building. ${gap}.`
  const walk = Math.max(1, Math.round(leg.walk)),
    far = `${Math.round(leg.metres / 10) * 10} m, about ${walk} min at a real walk. ${gap}.`
  return leg.state === 'late' ? `Not enough time: ${far}` : leg.state === 'tight' ? `Tight: ${far}` : far
}

/* ---------- Walking it ---------- */
// A metre outside a door. The doors on the paths are in the wall itself, and showing the way to a spot inside a building
// leads to its main door instead, which can be round the other side.
export function outside(b, door) {
  const w = b.walls.reduce((p, q) => (closest(q, door.x, door.z).d < closest(p, door.x, door.z).d ? q : p))
  return { x: door.x + w.nx, z: door.z + w.nz }
}
// The stops of a day's walk, in order: the door to reach for each class, where the mark goes. The first class has no walk
// to it, so it gets its building's main door. Any door of the building counts as getting there. A class whose building has
// no door on the paths is left out.
export function stopsOf(net, list, day, places) {
  const classes = onDay(list, day),
    ways = legs(net, list, day),
    out = []
  classes.forEach((c, i) => {
    const way = i ? ways[i - 1].way : null,
      door =
        way?.door ??
        net.doors.find(d => d.building === c.place && d.main) ??
        net.doors.find(d => d.building === c.place)
    if (!door) return
    out.push({
      place: c.place,
      name: nameOf(places, c.place),
      label: c.label,
      start: c.start,
      x: door.x,
      z: door.z,
      doors: net.doors.filter(d => d.building === c.place),
      // Only from the stop before it, and only if that one was not left out.
      line: way && out.at(-1)?.place === classes[i - 1].place ? way.line : null,
    })
  })
  return out
}
// A walk through those stops. step(x, z) is called as you move: it gives the stop you just reached, or null.
// next is the stop you are heading for, or null once you have been to them all.
export function tour(stops, from = 0) {
  let i = Math.max(0, Math.min(from, stops.length))
  return {
    get next() {
      return stops[i] ?? null
    },
    get left() {
      return stops.length - i
    },
    get done() {
      return i >= stops.length
    },
    step(x, z) {
      const s = stops[i]
      if (!s) return null
      let near = Math.hypot(s.x - x, s.z - z) <= REACH
      for (let d = 0; !near && d < (s.doors?.length ?? 0); d++)
        near = Math.hypot(s.doors[d].x - x, s.doors[d].z - z) <= REACH
      if (!near) return null
      i++
      return s
    },
  }
}
