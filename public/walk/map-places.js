// Every place with a name: buildings, art and landmarks. What the map writes down, finds and takes you to.
import { inside } from './campus.js'
import { LANDMARKS } from './landmarks-data.js'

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
    })
  }
  if (game.landmarks)
    for (const p of LANDMARKS)
      if (p.name && !list.some(q => q.name === p.name && Math.hypot(q.x - p.x, q.z - p.z) < 40))
        list.push({ id: `mark-${list.length}`, name: p.name, code: '', mark: p, by: p.by, size: 0, x: p.x, z: p.z })
  shared = { game, list }
  return list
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
// Best first: its short code, then how early in the name the words turn up, then the bigger building. Homes come last.
export function search(places, text, most = 8) {
  const want = plain(text)
  if (!want) return []
  const score = p => {
    const name = plain(p.name)
    if (p.code && plain(p.code) === want) return 0
    if (name.startsWith(want)) return 1
    if (name.includes(` ${want}`)) return 2
    if (name.includes(want)) return 3
    return want.split(/\s+/).every(w => name.includes(w)) ? 4 : Infinity
  }
  return places
    .map(p => ({ p, s: score(p) + (p.home ? 0.5 : 0) }))
    .filter(o => o.s < Infinity)
    .sort((a, b) => a.s - b.s || b.p.size - a.p.size || a.p.name.localeCompare(b.p.name))
    .slice(0, most)
    .map(o => o.p)
}
// What is under a tap. `near` is how many metres a fingertip covers.
export function placeAt(places, x, z, near = 0) {
  let best = null,
    least = near
  for (const p of places) {
    if (!p.mark) continue
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < least) {
      least = d
      best = p
    }
  }
  return best ?? places.find(p => p.b && within(p.b.box, x, z) && inside(p.b, x, z)) ?? null
}
const within = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1

// The address game.arrive() takes. Art, and spots people made, are met from the front, a few steps back and looking at it.
export function wayTo(p, unproject) {
  if (!p.mark && !p.pin) return p.id
  const turn = p.mark?.turn ?? p.facing ?? 0,
    back = p.pin ? 4 : Math.max(6, (p.mark.solid ?? 0) + 4),
    [lng, lat] = unproject(p.x + Math.sin(turn) * back, p.z + Math.cos(turn) * back)
  return `@${lng.toFixed(7)},${lat.toFixed(7)},${turn.toFixed(2)}`
}
export function goTo(game, p) {
  game.setYear(game.state.latest)
  game.arrive(wayTo(p, game.unproject))
}
