// Lamps, benches, stairs, hedges, crosswalks and paving, from OpenStreetMap (ODbL: credit is required).
//   node scripts/build-street.mjs            asks OpenStreetMap
//   node scripts/build-street.mjs saved.json uses an answer saved earlier
import { readFile, writeFile } from 'node:fs/promises'

const root = new URL('..', import.meta.url),
  id = 'ubcv'
const {
  origin: [lng, lat],
  scale: [mx, mz],
} = JSON.parse(await readFile(new URL(`public/campuses/${id}.world.json`, root), 'utf8'))
const query = `[out:json][timeout:90][bbox:49.238,-123.275,49.281,-123.215];
(way["highway"];node["highway"~"^(street_lamp|bus_stop)$"];
nwr["amenity"~"^(bench|bicycle_parking|waste_basket)$"];way["barrier"];node["barrier"];node["man_made"="flagpole"];);out body geom;`
const ask = async () => {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
    headers: { 'user-agent': 'campus-map-build/1.0' },
  })
  if (!r.ok) throw new Error(`OpenStreetMap said ${r.status}. Wait a minute and try again.`)
  return r.json()
}
// The ground is only mapped this far. Anything past it would float.
const mapped = ([x, z]) => x > -1480 && x < 2570 && z > -1280 && z < 2770
const all = (process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : await ask()).elements
  .map(e => ({ ...e, tags: e.tags ?? {} }))
  .filter(
    e =>
      (e.geometry ?? [e]).every(p => p.lat === undefined || mapped([(p.lon - lng) * mx, (lat - p.lat) * mz])) ||
      (e.tags.highway && e.tags.highway !== 'steps'),
  )

const cm = n => Math.round(n * 100) / 100
const at = p => [cm((p.lon - lng) * mx), cm((lat - p.lat) * mz)]
const line = e => (e.geometry ?? []).map(at)
const spot = e => {
  if (e.type === 'node') return at(e)
  const l = line(e)
  return l.length
    ? [cm(l.reduce((s, p) => s + p[0], 0) / l.length), cm(l.reduce((s, p) => s + p[1], 0) / l.length)]
    : null
}
const num = (v, or) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : or
}
const outdoors = t =>
  !(t.indoor === 'yes' || t.tunnel || t.location === 'underground' || num(t.layer, 0) < 0 || num(t.level, 0) !== 0)
const list = (key, value) => all.filter(e => e.tags[key] === value && outdoors(e.tags))
const ways = all.filter(e => e.type === 'way' && e.tags.highway && outdoors(e.tags) && e.tags.area !== 'yes'),
  walks = ways.filter(e => /footway|pedestrian|path|cycleway|steps|service/.test(e.tags.highway))
const segments = ways.flatMap(e => {
  const l = line(e)
  return l.slice(1).map((b, i) => ({ a: l[i], b, walk: walks.includes(e) }))
})

function nearest(x, z) {
  let best = null,
    far = 14
  for (const { a, b, walk } of segments) {
    if (!walk) continue
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
      px = a[0] + dx * t,
      pz = a[1] + dz * t,
      d = Math.hypot(px - x, pz - z)
    if (d < far) {
      far = d
      best = { x: px, z: pz, d, dx, dz }
    }
  }
  return best
}
// Which way something faces, as a turn about the vertical. People sit facing the path.
function facing(e, [x, z]) {
  const d = num(e.tags.direction, NaN)
  if (Number.isFinite(d)) return cm(Math.PI - (d * Math.PI) / 180)
  const n = nearest(x, z)
  return cm(n ? (n.d > 0.4 ? Math.atan2(n.x - x, n.z - z) : Math.atan2(n.dz, -n.dx)) : 0)
}
const placed = (items, extra = () => []) =>
  items
    .map(e => {
      const p = spot(e)
      return p && [...p, facing(e, p), ...extra(e.tags)]
    })
    .filter(Boolean)

// Leave a gap in a fence or hedge wherever a path goes through it.
const gates = all
  .filter(e => e.type === 'node' && /gate|entrance|bollard|cycle_barrier/.test(e.tags.barrier ?? ''))
  .map(at)
function open(l) {
  const cuts = [...gates]
  for (let i = 1; i < l.length; i++)
    for (const { a, b } of segments) {
      const [p, q] = [l[i - 1], l[i]],
        rx = q[0] - p[0],
        rz = q[1] - p[1],
        sx = b[0] - a[0],
        sz = b[1] - a[1],
        det = rx * sz - rz * sx
      if (Math.abs(det) < 1e-9) continue
      const t = ((a[0] - p[0]) * sz - (a[1] - p[1]) * sx) / det,
        u = ((a[0] - p[0]) * rz - (a[1] - p[1]) * rx) / det
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) cuts.push([p[0] + rx * t, p[1] + rz * t])
    }
  const out = []
  let run = []
  const end = () => {
    if (run.length > 1) out.push(run)
    run = []
  }
  for (let i = 1; i < l.length; i++) {
    const [p, q] = [l[i - 1], l[i]],
      n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.5))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const c = [cm(p[0] + ((q[0] - p[0]) * k) / n), cm(p[1] + ((q[1] - p[1]) * k) / n)]
      if (cuts.some(g => Math.hypot(g[0] - c[0], g[1] - c[1]) < 1.6)) end()
      else run.push(c)
    }
  }
  end()
  return out
}
const barriers = (kind, height) =>
  list('barrier', kind)
    .filter(e => e.type === 'way')
    .flatMap(e => open(line(e)).map(l => [num(e.tags.height, height), ...l.flat()]))

const crossing = ways.filter(e => e.tags.footway === 'crossing' || e.tags.cycleway === 'crossing')
const out = {
  credit: '© OpenStreetMap contributors (ODbL)',
  lamps: list('highway', 'street_lamp').map(spot),
  benches: placed(list('amenity', 'bench'), t => [t.backrest === 'no' ? 0 : 1]),
  racks: placed(
    list('amenity', 'bicycle_parking').filter(e => !/shed|building|locker/.test(e.tags.bicycle_parking ?? '')),
    t => [Math.max(2, Math.min(12, Math.round(num(t.capacity, 8) / 2)))],
  ),
  bins: placed(list('amenity', 'waste_basket')),
  stops: placed(list('highway', 'bus_stop'), t => [t.shelter === 'yes' ? 1 : 0, t.name ?? '']),
  flags: list('man_made', 'flagpole').map(spot),
  hedges: barriers('hedge', 1.3),
  walls: [...barriers('wall', 0.6), ...barriers('retaining_wall', 0.6)],
  fences: barriers('fence', 1.5),
  steps: ways
    .filter(e => e.tags.highway === 'steps')
    .map(e => [
      num(e.tags.width, 2.4),
      num(e.tags.step_count, 0),
      e.tags.handrail === 'yes' ? 1 : 0,
      ...line(e).flat(),
    ]),
  zebra: crossing
    .filter(
      e =>
        /zebra|ladder|marked/.test(`${e.tags.crossing} ${e.tags['crossing:markings']}`) &&
        !/unmarked/.test(e.tags.crossing ?? '') &&
        !/^(no|lines|surface)/.test(e.tags['crossing:markings'] ?? ''),
    )
    .map(e => line(e).flat()),
  lines: crossing.filter(e => /^lines/.test(e.tags['crossing:markings'] ?? '')).map(e => line(e).flat()),
  // Painted centre lines, only on roads with traffic both ways.
  centre: ways
    .filter(
      e =>
        /^(primary|secondary|tertiary)$/.test(e.tags.highway) &&
        e.tags.oneway !== 'yes' &&
        e.tags.junction !== 'roundabout',
    )
    .map(e => line(e).flat()),
  pavers: all
    .filter(
      e =>
        e.type === 'way' &&
        outdoors(e.tags) &&
        /paving_stones|sett/.test(e.tags.surface ?? '') &&
        e.tags.highway &&
        e.tags.highway !== 'steps',
    )
    .map(e =>
      e.tags.area === 'yes'
        ? [0, ...line(e).flat()]
        : [num(e.tags.width, e.tags.highway === 'pedestrian' ? 7 : 3.5), ...line(e).flat()],
    ),
}
await writeFile(new URL(`public/campuses/${id}.street.json`, root), JSON.stringify(out))
console.log(
  Object.entries(out)
    .map(([k, v]) => `${k} ${v.length}`)
    .join(', '),
)
