// Every place with a name: buildings, art, landmarks, the beach and things to do. What the map writes down, finds and takes
// you to. also and words are what else to find it by: see map-names.js. A tucked place is only found by searching.
import { closest, inside } from '../buildings/campus.js'
import { LANDMARKS } from '../art/landmarks-data.js'
import { apart, within } from '../engine/maths.js'
import { beachPlaces, NAMES, OPEN, TO_DO } from './map-names.js'
import { doorstep } from './waypoint-logic.js'

let shared
export function placesOf(game) {
  if (shared?.game === game) return shared.list
  const list = []
  for (const b of game.buildings) {
    // The middle of its biggest piece, so the name sits on the building and not in a courtyard between two.
    const poly = b.polys.reduce((p, q) => (spread(q[0]) > spread(p[0]) ? q : p)),
      [x0, x1, z0, z1] = around(poly[0])
    list.push({
      id: b.id,
      name: b.name,
      code: b.code ?? '',
      b,
      home: b.home,
      size: b.area || 0,
      ...mid(x0, x1, z0, z1),
      ...NAMES[b.id],
    })
  }
  if (game.landmarks) {
    for (const p of LANDMARKS)
      if (p.name && !list.some(q => q.name === p.name && Math.hypot(q.x - p.x, q.z - p.z) < 40))
        list.push({
          ...{ id: `mark-${list.length}`, name: p.name, code: '', mark: p, by: p.by, size: 0, x: p.x, z: p.z },
          ...NAMES[p.name],
        })
    const add = ({ id, name, by, words, tucked, x, z, ...mark }) =>
      list.push({ id, name, code: '', mark, by, words, tucked, size: 0, x, z })
    TO_DO.forEach(add)
    beachPlaces(game.land?.beach?.trails ?? []).forEach(add)
    boardsOf(game).forEach(add)
  }
  shared = { game, list }
  return list
}
// The boards for r/UBC posts, where spots.js put them. Some of them are the best mark for an open place around them.
function boardsOf({ mods = [], buildings }) {
  const out = []
  for (const { p, mark } of mods.flatMap(m => m.spots ?? [])) {
    if (p.kind === 'toy') continue
    const { x, z } = mark,
      // One beside a door only knows where it is. It faces away from its wall.
      turn =
        mark.turn ??
        awayFrom(
          buildings.find(b => b.id === p.building),
          x,
          z,
        )
    if (OPEN[p.id]) out.push({ id: `open-${p.id}`, name: OPEN[p.id], x, z, turn, back: 4 })
    out.push({
      ...{ id: `board-${p.id}`, name: `r/UBC board: ${p.name}`, by: 'Real posts from r/UBC' },
      ...{ x, z, turn, back: 3, tucked: true, words: ['Reddit'] },
    })
  }
  return out
}
function awayFrom(b, x, z) {
  if (!b) return 0
  const w = b.walls.reduce((a, c) => (closest(c, x, z).d < closest(a, x, z).d ? c : a))
  return Math.atan2(w.nx, w.nz)
}
const around = ring => {
  const b = [Infinity, -Infinity, Infinity, -Infinity]
  for (const { x, y } of ring) {
    b[0] = Math.min(b[0], x)
    b[1] = Math.max(b[1], x)
    b[2] = Math.min(b[2], y)
    b[3] = Math.max(b[3], y)
  }
  return b
}
const spread = ring => {
  const [x0, x1, z0, z1] = around(ring)
  return (x1 - x0) * (z1 - z0)
}
const mid = (x0, x1, z0, z1) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 })

const plain = t =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f’'.]/g, '')
    .toLowerCase()
    .trim()
// "the Nest" and "Nest" are the same.
const bare = t => plain(t).replace(/^the /, '')
const others = p => [...(p.also ?? []), ...(p.words ?? [])]
// Best first: a name or short code in full, then how early in the name the words turn up, then the bigger building, then the
// one nearest to `from`. Homes and boards come last.
export function search(places, text, most = 8, from = null) {
  const want = bare(text)
  if (!want) return []
  const score = p => {
    const name = bare(p.name),
      more = others(p).map(bare)
    if (name === want || more.includes(want) || (p.code && plain(p.code) === want)) return 0
    if (name.startsWith(want) || more.some(n => n.startsWith(want))) return 1
    if (name.includes(` ${want}`)) return 2
    if (name.includes(want)) return 3
    return want.split(/\s+/).every(w => name.includes(w)) ? 4 : Infinity
  }
  return places
    .map(p => ({ p, s: score(p) + (p.home || p.tucked ? 0.6 : 0) }))
    .filter(o => o.s < Infinity)
    .sort(
      (a, b) =>
        a.s - b.s ||
        b.p.size - a.p.size ||
        (from ? apart(a.p, from) - apart(b.p, from) : 0) ||
        a.p.name.localeCompare(b.p.name),
    )
    .slice(0, most)
    .map(o => o.p)
}
// The other name that matched, to show beside a name that does not have those words in it. '' if there is no need.
export function knownAs(p, text) {
  const want = bare(text)
  if (!want || plain(p.name).includes(want)) return ''
  return others(p).find(n => bare(n).startsWith(want)) ?? ''
}
// What is under a tap. `near` is how many metres a fingertip covers.
export function placeAt(places, x, z, near = 0) {
  let best = null,
    least = near
  for (const p of places) {
    if (!p.mark || p.tucked) continue
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < least) {
      least = d
      best = p
    }
  }
  return best ?? places.find(p => p.b && within(p.b.box, x, z) && inside(p.b, x, z)) ?? null
}

// The address game.arrive() takes. Art, and spots people made, are met from the front, a few steps back and looking at it.
export function wayTo(p, unproject) {
  if (!p.mark && !p.pin) return p.id
  const turn = p.mark?.turn ?? p.facing ?? 0,
    back = p.pin ? 4 : (p.mark.back ?? Math.max(6, (p.mark.solid ?? 0) + 4)),
    [lng, lat] = unproject(p.x + Math.sin(turn) * back, p.z + Math.cos(turn) * back)
  return `@${lng.toFixed(7)},${lat.toFixed(7)},${turn.toFixed(2)}`
}
// Where to lead someone who walks there.
export const spotOf = p => ({ name: p.name, ...(p.b ? doorstep(p.b) : { x: p.x, z: p.z }) })
export function goTo(game, p) {
  game.setYear(game.state.latest)
  game.arrive(wayTo(p, game.unproject))
}
