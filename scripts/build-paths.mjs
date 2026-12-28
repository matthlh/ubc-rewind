// The walking network the crowd uses: paths, plazas, crossings, stairs and quiet roads, joined to every main door,
// bench and bus stop. From OpenStreetMap (ODbL: credit is required) and UBC's door survey.
//   node scripts/build-paths.mjs             uses the answer saved at ~/Library/Caches/ubc-rewind/osm/osm.json
//   node scripts/build-paths.mjs saved.json  uses another saved answer, from the query in build-street.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { closest, inside, readBuildings } from '../public/walk/buildings/campus.js'

const root = new URL('..', import.meta.url),
  id = 'ubcv'
const read = async name => JSON.parse(await readFile(new URL(`public/campuses/${id}${name}.json`, root), 'utf8'))
const world = await read('.world'),
  street = await read('.street'),
  campus = await read(''),
  buildings = readBuildings(campus, world, await read('.scan'))
const {
  origin: [lng, lat],
  scale: [mx, mz],
} = world
const saved = process.argv[2] ?? resolve(homedir(), 'Library/Caches/ubc-rewind/osm/osm.json')
// The ground is only mapped this far.
const mapped = ([x, z]) => x > -1480 && x < 2570 && z > -1280 && z < 2770
const at = p => [(p.lon - lng) * mx, (lat - p.lat) * mz]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/* ---------- Walls, to keep paths out of buildings ---------- */
const CELL = 16,
  cells = new Map(),
  key = (x, z) => Math.floor(x / CELL) * 10007 + Math.floor(z / CELL)
const within = (ring, x, z) => {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (
      ring[i][1] > z !== ring[j][1] > z &&
      x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]
    )
      hit = !hit
  return hit
}
// Fountains and ponds count as walls too, or people would walk on water.
const pools = world.pools
  .map(([, r]) => {
    const ring = []
    for (let i = 0; i < r.length; i += 2) ring.push([r[i], r[i + 1]])
    return ring
  })
  .filter(r => r.length > 2)
const shores = pools.flatMap(ring =>
  ring
    .map((p, i) => {
      const q = ring[(i + 1) % ring.length]
      return { a: { x: p[0], y: p[1] }, b: { x: q[0], y: q[1] }, len: dist(p, q) }
    })
    .filter(w => w.len > 0.01),
)
for (const w of [...buildings.flatMap(b => b.walls), ...shores])
  for (let k = 0, n = Math.ceil(w.len / 4) || 1; k <= n; k++) {
    const c = key(w.a.x + ((w.b.x - w.a.x) * k) / n, w.a.y + ((w.b.y - w.a.y) * k) / n)
    if (!cells.has(c)) cells.set(c, new Set())
    cells.get(c).add(w)
  }
const built = (x, z) =>
  buildings.some(b => x > b.box[0] && x < b.box[1] && z > b.box[2] && z < b.box[3] && inside(b, x, z)) ||
  pools.some(r => within(r, x, z))
function room(x, z) {
  // metres to the nearest wall, up to about 6
  let d = 6
  for (const i of [-CELL, 0, CELL])
    for (const j of [-CELL, 0, CELL])
      for (const w of cells.get(key(x + i, z + j)) ?? []) d = Math.min(d, closest(w, x, z).d)
  return d
}
const along = (a, b, step, f) => {
  const n = Math.max(1, Math.ceil(dist(a, b) / step))
  for (let k = 0; k <= n; k++)
    if (f(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, k / n) === false) return false
  return true
}
const open = (a, b, gap = 0.45) => along(a, b, 0.4, (x, z) => room(x, z) > gap && !built(x, z))

/* ---------- Which ways people walk on ---------- */
const KINDS = ['footway', 'pedestrian', 'steps', 'crossing', 'service', 'road', 'link']
const num = (v, or) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : or
}
function kind(t) {
  if (
    t.indoor === 'yes' ||
    t.tunnel ||
    t.location === 'underground' ||
    num(t.layer, 0) < 0 ||
    num(t.level, 0) ||
    t.access === 'private' ||
    t.access === 'no' ||
    t.foot === 'no'
  )
    return null
  if (t.bridge && t.bridge !== 'no') return null // you would walk under it
  if (t.highway === 'steps') return ['steps', num(t.width, 2.4)]
  if (t.footway === 'crossing') return ['crossing', 3.2]
  if (t.highway === 'pedestrian') return ['pedestrian', num(t.width, /Main Mall/.test(t.name ?? '') ? 6 : 6.5)]
  if (t.highway === 'footway') return ['footway', num(t.width, 2.6)]
  if (t.highway === 'path' || t.highway === 'cycleway') return ['footway', 2.2]
  if (t.highway === 'service') return /parking_aisle|drive-through/.test(t.service ?? '') ? null : ['service', 4]
  if (/^(residential|unclassified|living_street)$/.test(t.highway ?? '')) return ['road', 6]
  return null
}
const nodes = new Map(),
  edges = [],
  stats = {}
const node = (k, p) => {
  if (!nodes.has(k)) nodes.set(k, { k, p, out: new Set() })
  return nodes.get(k)
}
function join_(a, b, w, type) {
  if (a === b || dist(a.p, b.p) < 0.05) return false
  let gap = 6
  along(a.p, b.p, 1, (x, z) => {
    gap = Math.min(gap, room(x, z))
  })
  const e = { a, b, w: Math.min(w, Math.max(0.8, 2 * (gap - 0.5))), type }
  edges.push(e)
  a.out.add(e)
  b.out.add(e)
  return true
}
const cut = e => {
  e.a.out.delete(e)
  e.b.out.delete(e)
  e.dead = true
}

const { elements } = JSON.parse(await readFile(saved, 'utf8')),
  areas = []
const used = new Map()
for (const e of elements)
  if (e.type === 'way' && e.tags?.highway && kind(e.tags)) for (const n of e.nodes) used.set(n, (used.get(n) ?? 0) + 1)
for (const e of elements) {
  const k = e.type === 'way' && e.tags?.highway && kind(e.tags)
  if (!k) continue
  if (e.tags.area === 'yes') {
    areas.push(e)
    continue
  }
  for (let i = 1; i < e.nodes.length; i++) {
    const p = at(e.geometry[i - 1]),
      q = at(e.geometry[i])
    if (!mapped(p) || !mapped(q)) continue
    if (!along(p, q, 0.4, (x, z) => room(x, z) > 0.3 && !built(x, z))) {
      stats.blocked = (stats.blocked ?? 0) + 1
      continue
    }
    join_(node(e.nodes[i - 1], p), node(e.nodes[i], q), k[1], k[0])
  }
}
// Plazas are drawn as outlines. People cut straight across, from wherever a path meets the edge.
for (const e of areas) {
  const ring = e.geometry.map(at),
    gates = [...new Set(e.nodes)].filter(n => used.get(n) > 1 && nodes.has(n)).map(n => nodes.get(n))
  const mid = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
  const pairs = gates
    .flatMap((a, i) => gates.slice(i + 1).map(b => [a, b]))
    .filter(
      ([a, b]) =>
        dist(a.p, b.p) > 2 &&
        along(a.p, b.p, 1, (x, z, t) => t < 0.05 || t > 0.95 || within(ring, x, z)) &&
        open(a.p, b.p, 0.8),
    )
    .sort((p, q) => dist(p[0].p, p[1].p) - dist(q[0].p, q[1].p))
  for (const [a, b] of pairs.slice(0, 40)) join_(a, b, 5, 'pedestrian')
  if (!pairs.length && gates.length > 1 && mapped(mid) && !built(...mid)) {
    const c = node(`mid${e.id}`, mid)
    for (const g of gates) if (open(g.p, mid)) join_(g, c, 4, 'pedestrian')
  }
}

// Forest trails far from any building are left out: nobody would be seen there.
const wanted = p =>
  buildings.some(b => p[0] > b.box[0] - 160 && p[0] < b.box[1] + 160 && p[1] > b.box[2] - 160 && p[1] < b.box[3] + 160)
for (const e of edges) if (!wanted(e.a.p) && !wanted(e.b.p)) cut(e)

/* ---------- One connected piece ---------- */
function pieces() {
  const seen = new Map(),
    list = []
  for (const n of nodes.values())
    if (!seen.has(n)) {
      const group = [n]
      seen.set(n, list.length)
      for (const m of group)
        for (const e of m.out) {
          const o = e.a === m ? e.b : e.a
          if (!seen.has(o)) {
            seen.set(o, list.length)
            group.push(o)
          }
        }
      list.push(group)
    }
  return { seen, list: list.sort((a, b) => b.length - a.length) }
}
// Loose ends within a few metres of the main network were only cut off by a mapping gap or a covered passage.
for (let pass = 0; pass < 3; pass++) {
  const { list } = pieces(),
    main = new Set(list[0])
  for (const group of list.slice(1)) {
    let best = null,
      far = 14
    for (const n of group)
      for (const m of main) {
        const d = dist(n.p, m.p)
        if (d < far && open(n.p, m.p)) {
          far = d
          best = [n, m]
        }
      }
    if (best) join_(...best, 2, 'footway')
  }
}
const main = new Set(pieces().list[0])
stats.lost = nodes.size - main.size
for (const e of edges) if (!main.has(e.a)) cut(e)
for (const [k, n] of nodes) if (!main.has(n)) nodes.delete(k)

/* ---------- Doors, benches and bus stops ---------- */
// Join a spot to the nearest path it can be reached from in a straight line, splitting the path there.
function hook(p, reach, name) {
  const near = []
  for (const e of edges) {
    if (e.dead || e.type === 'link') continue
    const [a, b] = [e.a.p, e.b.p],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))),
      q = [a[0] + dx * t, a[1] + dz * t],
      d = dist(p, q)
    if (d < reach)
      near.push({
        e,
        t,
        q,
        d: d + (e.type === 'road' ? 6 : e.type === 'service' ? 3 : e.type === 'crossing' || e.type === 'steps' ? 8 : 0),
      })
  }
  near.sort((a, b) => a.d - b.d)
  for (const { e, q } of near.slice(0, 40)) {
    if (!open(p, q, 0.3)) continue
    let to = dist(q, e.a.p) < 1 ? e.a : dist(q, e.b.p) < 1 ? e.b : null
    if (!to) {
      to = node(`s${nodes.size}_${name}`, q)
      cut(e)
      join_(e.a, to, e.w, e.type)
      join_(to, e.b, e.w, e.type)
    }
    if (dist(p, to.p) < 0.3) return to
    const n = node(name, p)
    if (n !== to) join_(n, to, 2, 'link')
    return n
  }
  return null
}
// Round corners: feel outward from the door on a fine grid until a path is in plain sight.
function feel(p, name) {
  const S = 0.8,
    seen = new Map([['0,0', null]]),
    line = [[0, 0]],
    spot = ([i, j]) => [p[0] + i * S, p[1] + j * S]
  for (let n = 0; n < line.length && n < 9000; n++) {
    const c = line[n]
    if (n && n % 6 === 0) {
      const found = hook(spot(c), 7, `${name}g`)
      if (found) {
        const trail = []
        for (let k = c; k; k = seen.get(String(k))) trail.push(spot(k))
        let last = found,
          i = 0
        while (i < trail.length - 1) {
          let j = trail.length - 1
          while (j > i + 1 && !open(trail[i], trail[j], 0.35)) j--
          const next = node(j === trail.length - 1 ? name : `${name}g${j}`, trail[j])
          join_(last, next, 1.6, 'link')
          last = next
          i = j
        }
        return last
      }
    }
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const o = [c[0] + i, c[1] + j],
        q = spot(o)
      if (!seen.has(String(o)) && room(...q) > 0.5 && !built(...q)) {
        seen.set(String(o), c)
        line.push(o)
      }
    }
  }
  return null
}
const byId = new Map(buildings.map(b => [b.id, b])),
  doors = [],
  lost = []
function join(door) {
  const [x, z, front, bid] = door,
    b = byId.get(bid)
  if (!b) return
  // The same nudge onto the wall that campus.js gives the door you see.
  let best = null,
    far = 6
  for (const w of b.walls) {
    const c = closest(w, x, z)
    if (c.d < far && w.len > 1.6) {
      far = c.d
      best = { w, t: c.t }
    }
  }
  if (!best) return lost.push(b.name)
  const { w } = best,
    half = Math.min(1.2, w.len / 2) / w.len,
    t = Math.min(1 - half, Math.max(half, best.t)),
    dx = w.a.x + (w.b.x - w.a.x) * t,
    dz = w.a.y + (w.b.y - w.a.y) * t
  if (doors.some(d => dist(d.p, [dx, dz]) < 0.5)) return
  const name = `d${doors.length}`,
    steps = [1.4, 0.9, 2.4].map(out => [dx + w.nx * out, dz + w.nz * out]).filter(p => !built(...p))
  let n = null
  for (const p of steps) if ((n = hook(p, 90, name))?.out.size) break
  if (!n?.out.size) for (const p of steps) if ((n = feel(p, name))?.out.size) break
  if (n?.out.size) doors.push({ n, p: [dx, dz], bid, front })
  else lost.push(b.name)
}
for (const d of world.doors) if (d[2]) join(d)
// A building whose main door is not on record, or is boxed in, uses its others.
const reached = new Set(doors.map(d => d.bid))
for (const d of world.doors) if (!d[2] && !reached.has(d[3]) && doors.filter(o => o.bid === d[3]).length < 3) join(d)
// Big buildings let people out on every side.
const size = new Map(campus.buildings.features.map(f => [f.properties.id, f.properties.area]))
for (const d of world.doors)
  if (!d[2] && size.get(d[3]) > 4000) {
    const own = doors.filter(o => o.bid === d[3])
    if (own.length < 4 && own.every(o => dist(o.p, d) > 22)) join(d)
  }
const benches = [],
  stops = []
for (const [i, [x, z, r]] of street.benches.entries()) {
  const p = [x + Math.sin(r) * 0.75, z + Math.cos(r) * 0.75],
    n = mapped(p) && !built(...p) && hook(p, 14, `b${i}`)
  if (n && n.out.size) benches.push({ n, i })
}
for (const [i, [x, z, r]] of street.stops.entries()) {
  const p = [x + Math.cos(r) * 1.2 - Math.sin(r) * 0.6, z - Math.sin(r) * 1.2 - Math.cos(r) * 0.6],
    n = mapped(p) && !built(...p) && hook(p, 25, `t${i}`)
  if (n && n.out.size) stops.push({ n, i })
}

/* ---------- Fewer points ---------- */
const keep = new Set([...doors, ...benches, ...stops].map(d => d.n))
for (let changed = 1; changed;) {
  changed = 0
  // Dead ends nobody would walk down.
  for (const n of nodes.values())
    if (n.out.size === 1 && !keep.has(n)) {
      const [e] = n.out
      if (dist(e.a.p, e.b.p) < 45) {
        cut(e)
        nodes.delete(n.k)
        changed++
      }
    }
  for (const n of nodes.values()) {
    if (n.out.size !== 2 || keep.has(n)) continue
    const [e, f] = n.out,
      a = e.a === n ? e.b : e.a,
      b = f.a === n ? f.b : f.a
    if (e.type !== f.type || Math.abs(e.w - f.w) > 0.5 || a === b || [...a.out].some(o => o.a === b || o.b === b))
      continue
    const L = dist(a.p, b.p),
      off = Math.abs((b.p[0] - a.p[0]) * (n.p[1] - a.p[1]) - (b.p[1] - a.p[1]) * (n.p[0] - a.p[0])) / (L || 1),
      t = ((n.p[0] - a.p[0]) * (b.p[0] - a.p[0]) + (n.p[1] - a.p[1]) * (b.p[1] - a.p[1])) / (L * L || 1)
    if (off + (n.drift ?? 0) > 0.55 || t < 0 || t > 1 || L > 70 || !open(a.p, b.p, 0.3)) continue
    cut(e)
    cut(f)
    nodes.delete(n.k)
    join_(a, b, Math.min(e.w, f.w), e.type)
    a.drift = b.drift = Math.max(a.drift ?? 0, b.drift ?? 0, off + (n.drift ?? 0)) * 0.5
    changed++
  }
}

const list = [...nodes.values()].filter(n => n.out.size),
  index = new Map(list.map((n, i) => [n, i])),
  dm = n => Math.round(n * 10),
  live = edges.filter(e => !e.dead)
const out = {
  credit: '© OpenStreetMap contributors (ODbL). Doors from UBC Campus and Community Planning.',
  // nodes: x, z in decimetres. edges: from, to, width in decimetres, kind. doors: node, building, main. benches and stops: node, place in the street file.
  kinds: KINDS,
  nodes: list.flatMap(n => n.p.map(dm)),
  edges: live.flatMap(e => [index.get(e.a), index.get(e.b), dm(e.w), KINDS.indexOf(e.type)]),
  doors: doors.map(d => [index.get(d.n), d.bid, d.front, dm(d.p[0]), dm(d.p[1])]),
  benches: benches.map(b => [index.get(b.n), b.i]),
  stops: stops.map(b => [index.get(b.n), b.i]),
}
const text = JSON.stringify(out)
await writeFile(new URL(`public/campuses/${id}.paths.json`, root), text)
console.log(
  `${list.length} points, ${live.length} paths, ${doors.length} doors on ${new Set(doors.map(d => d.bid)).size} buildings, ${benches.length} benches, ${stops.length} stops, ${Math.round(text.length / 1024)} KB`,
  stats,
)
console.log(
  'Doors with no way to reach them:',
  [...new Set(lost)].join('; ') || 'none',
  '| pieces',
  pieces()
    .list.filter(g => g[0].out.size)
    .map(g => g.length),
)
