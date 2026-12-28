// The houses, shops and flats next to campus that UBC's files leave out, so the neighbourhood is not an empty lawn.
//   node scripts/build-homes.mjs      run after scan-extras.py: it adds to ubcv.extras.json, and takes scanned roofs out of the trees
//
// Outlines come from OpenStreetMap (ODbL: credit is required), saved as $SCANS/osm/osm.json. See scripts/extras.overpassql.
// Heights and roof slopes are fitted to the same 1 m laser scan as the ground. Where a tree hides the roof, they are a guess.
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { gunzipSync, gzipSync } from 'node:zlib'
import { EDGE } from '../public/walk/ground/edge-logic.js'
import { inRing, toRing } from '../public/walk/engine/lines.js'

const SCANS = process.env.SCANS ?? `${homedir()}/Library/Caches/ubc-rewind`,
  folder = new URL('../public/campuses/', import.meta.url),
  json = async name => JSON.parse(await readFile(new URL(name, folder), 'utf8'))
const {
  origin: [lng, lat],
  scale: [mx, mz],
} = await json('ubcv.world.json')

/* ---------- The scans: 1 m squares from -1500, -1300 ---------- */
const W = 4097
async function grid(name) {
  const b = await readFile(`${SCANS}/${name}.npy`),
    at = 10 + b.readUInt16LE(8)
  return new Float32Array(b.buffer.slice(b.byteOffset + at, b.byteOffset + at + W * W * 4))
}
const [ground, surface] = await Promise.all(['dtm', 'dsm'].map(grid)),
  read = (g, x, z) => g[(Math.round(z) + 1300) * W + Math.round(x) + 1500]

/* ---------- Shapes ---------- */
const area = r => r.reduce((s, [x, z], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * z, 0) / 2
const middle = r => [0, 1].map(k => r.reduce((s, p) => s + p[k], 0) / r.length)
// Drop corners that hardly turn.
function tidy(ring) {
  const out = ring.filter(([x, z], i) => {
    const [px, pz] = ring.at(i - 1),
      [nx, nz] = ring[(i + 1) % ring.length],
      l = Math.hypot(nx - px, nz - pz)
    return l < 0.01 || Math.abs((nx - px) * (z - pz) - (nz - pz) * (x - px)) / l > 0.12
  })
  return out.length > 2 ? out : ring
}
// The pieces of a shape on each side of a straight line. Works for L and U shapes, which come out as several pieces.
function split(ring, far) {
  const marks = [],
    walk = []
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = far(p),
      b = far(q)
    walk.push({ p, side: Math.sign(a) || 1 })
    if ((Math.sign(a) || 1) !== (Math.sign(b) || 1)) {
      const t = a / (a - b),
        mark = { p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], mark: true }
      walk.push(mark)
      marks.push(mark)
    }
  })
  if (!marks.length) return { [walk[0].side]: [ring], [-walk[0].side]: [] }
  const [a, b] = [
    marks[0].p,
    marks.reduce((m, c) =>
      Math.hypot(c.p[0] - marks[0].p[0], c.p[1] - marks[0].p[1]) >
      Math.hypot(m.p[0] - marks[0].p[0], m.p[1] - marks[0].p[1])
        ? c
        : m,
    ).p,
  ]
  marks.sort((p, q) => (p.p[0] - q.p[0]) * (b[0] - a[0]) + (p.p[1] - q.p[1]) * (b[1] - a[1]))
  marks.forEach((m, i) => (m.mate = marks[i ^ 1]))
  walk.forEach((w, i) => (w.i = i))
  const out = { 1: [], '-1': [] }
  for (const side of [1, -1]) {
    const used = new Set()
    for (const start of marks) {
      if (used.has(start) || walk[(start.i + 1) % walk.length].side !== side) continue
      const piece = []
      for (let m = start; m && !used.has(m);) {
        used.add(m)
        piece.push(m.p)
        let i = (m.i + 1) % walk.length
        for (; !walk[i].mark; i = (i + 1) % walk.length) piece.push(walk[i].p)
        piece.push(walk[i].p)
        m = walk[i].mate
      }
      if (Math.abs(area(piece)) > 0.5) out[side].push(piece)
    }
  }
  return out
}
// Which way the longest walls run.
function heading(ring) {
  let best = 0,
    turn = 0
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      a = Math.atan2(q[1] - p[1], q[0] - p[0])
    let sum = 0
    ring.forEach((r, j) => {
      const s = ring[(j + 1) % ring.length],
        l = Math.hypot(s[0] - r[0], s[1] - r[1])
      if (Math.abs(Math.sin(Math.atan2(s[1] - r[1], s[0] - r[0]) - a)) < 0.1) sum += l
    })
    if (sum > best) [best, turn] = [sum, a]
  })
  return turn
}
// A roof with one ridge, along or across the house, whichever the scan agrees with more.
function roofOf(ring, floor, storeys, big) {
  const xs = ring.map(p => p[0]),
    zs = ring.map(p => p[1]),
    seen = []
  let all = 0
  for (let x = Math.ceil(Math.min(...xs)); x <= Math.max(...xs); x++)
    for (let z = Math.ceil(Math.min(...zs)); z <= Math.max(...zs); z++) {
      if (!inRing(ring, x, z) || toRing(ring, x, z) < 0.8) continue
      all++
      const up = read(surface, x, z) - floor
      if (up > 2.3 && up < (big ? 60 : 11.5)) seen.push([x, z, up])
    }
  const ups = seen.map(s => s[2]).sort((a, b) => a - b),
    clear = seen.length > 12 && seen.length > all * 0.55
  if (big || storeys > 3)
    return { top: storeys ? storeys * 3.1 + 0.8 : clear ? ups[Math.floor(ups.length * 0.6)] : 7, clear }
  const turn = heading(ring)
  let best = null
  for (const a of [turn, turn + Math.PI / 2]) {
    const nx = -Math.sin(a),
      nz = Math.cos(a),
      ds = ring.map(([x, z]) => x * nx + z * nz),
      mid = (Math.min(...ds) + Math.max(...ds)) / 2 + 0.013,
      half = (Math.max(...ds) - Math.min(...ds)) / 2
    if (!clear) {
      if (!best || half < best.half) best = { nx, nz, mid, half, slope: 0.42, ridge: 5.4 + 0.42 * half, off: 9 }
      continue
    }
    // Least squares twice: the second time without the chimneys and branches the first one missed by a lot.
    let use = seen,
      slope = 0,
      ridge = 0,
      off = 0
    for (let k = 0; k < 3; k++) {
      const n = use.length,
        D = use.map(([x, z]) => Math.abs(x * nx + z * nz - mid)),
        md = D.reduce((s, d) => s + d, 0) / n,
        mu = use.reduce((s, u) => s + u[2], 0) / n
      slope = -D.reduce((s, d, i) => s + (d - md) * (use[i][2] - mu), 0) / D.reduce((s, d) => s + (d - md) ** 2, 0.01)
      ridge = mu + slope * md
      off = Math.sqrt(D.reduce((s, d, i) => s + (use[i][2] - ridge + slope * d) ** 2, 0) / n)
      const near = use.filter((u, i) => Math.abs(u[2] - ridge + slope * D[i]) < Math.max(0.6, off * 1.5))
      if (near.length < 10) break
      use = near
    }
    if (!best || off < best.off) best = { nx, nz, mid, half, slope, ridge, off }
  }
  best.slope = Math.min(0.9, best.slope)
  if (best.slope < 0.12) return { top: clear ? ups[Math.floor(ups.length * 0.55)] : 5.5, clear }
  // Keep the walls between one low storey and three.
  const eave = best.ridge - best.slope * best.half,
    lift = Math.max(2.6, Math.min(8.5, eave)) - eave
  best.ridge += lift
  return { ...best, clear }
}

/* ---------- Every building nobody has yet ---------- */
const extras = await json('ubcv.extras.json'),
  campus = await json('ubcv.json')
const old = extras.buildings.filter(f => f.properties.near).map(f => f.properties.id)
extras.buildings = extras.buildings.filter(f => !f.properties.near)
for (const id of old) delete extras.scan[id]
const local = ([x, y]) => [(x - lng) * mx, (lat - y) * mz],
  rings = f =>
    (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p[0].map(local)),
  ours = [...campus.buildings.features, ...extras.buildings].flatMap(rings).map(r => ({
    r,
    box: [
      Math.min(...r.map(p => p[0])),
      Math.max(...r.map(p => p[0])),
      Math.min(...r.map(p => p[1])),
      Math.max(...r.map(p => p[1])),
    ],
  }))
const taken = ring => {
  const [x, z] = middle(ring)
  return ours.some(
    ({ r, box }) =>
      x > box[0] - 30 &&
      x < box[1] + 30 &&
      z > box[2] - 30 &&
      z < box[3] + 30 &&
      (inRing(r, x, z) || ring.some(([a, b]) => inRing(r, a, b)) || r.some(([a, b]) => inRing(ring, a, b))),
  )
}
const NAMES = {
    house: 'House',
    detached: 'House',
    residential: 'House',
    semidetached_house: 'House',
    apartments: 'Apartments',
    terrace: 'Townhouses',
    garage: 'Garage',
    garages: 'Garage',
    shed: 'Shed',
    school: 'School',
    church: 'Church',
    retail: 'Shops',
    commercial: 'Shops',
  },
  cm = v => Math.round(v * 100) / 100,
  flat = r => r.flat().map(cm),
  homes = []
let hidden = 0
for (const e of JSON.parse(await readFile(`${SCANS}/osm/osm.json`, 'utf8')).elements) {
  const t = e.tags ?? {}
  if (!t.building || t.building === 'roof' || t.building === 'construction' || (e.geometry?.length ?? 0) < 4) continue
  let ring = e.geometry.slice(0, -1).map(p => local([p.lon, p.lat]))
  const [x, z] = middle(ring)
  if (!inRing(EDGE, x, z) && toRing(EDGE, x, z) > 90) continue
  // The ground is only mapped this far.
  if (ring.some(([, b]) => b < -1290)) continue
  if (area(ring) < 0) ring.reverse()
  ring = tidy(ring)
  const size = area(ring)
  if (size < 28 || taken(ring)) continue
  const levels = Math.round(Number(t['building:levels']) || 0),
    grounds = ring.map(([a, b]) => read(ground, a, b)),
    floor = [...grounds, read(ground, x, z)].sort((a, b) => a - b)[Math.ceil(grounds.length / 2)],
    big = size > 620,
    roof = roofOf(ring, floor, levels, big)
  hidden += !roof.clear
  let parts
  if (roof.slope) {
    // Each side is a plane: height = a * x + b * z + c.
    const { nx, nz, mid, slope, ridge } = roof,
      sides = split(ring, ([a, b]) => a * nx + b * nz - mid)
    parts = [1, -1].flatMap(s =>
      sides[s].map(piece => [
        ...[-s * slope * nx, -s * slope * nz].map(v => Math.round(v * 1e4) / 1e4),
        cm(floor + ridge + s * slope * mid),
        flat(piece),
      ]),
    )
    // Rounding the slope moves the ridge a little this far from the middle of the map, so set the height again there.
    for (const p of parts)
      p[2] = cm(floor + ridge - p[0] * nx * mid - p[1] * nz * mid - (p[0] * -nz + p[1] * nx) * (x * -nz + z * nx))
  } else parts = [[0, 0, cm(floor + roof.top), flat(ring)]]
  const height = roof.slope ? roof.ridge : roof.top,
    home =
      !/school|church|retail|commercial|office|hotel|college|university|civic|fire|public/.test(t.building) &&
      !t.amenity &&
      !t.shop,
    id = `OSM${e.type[0]}${e.id}`
  homes.push({
    type: 'Feature',
    properties: {
      id,
      name: t.name ?? NAMES[t.building] ?? (home && !big ? 'House' : 'Building'),
      code: '',
      year: null,
      height: Math.round(height * 10) / 10,
      use: home ? 'Housing' : 'Other',
      home,
      area: Math.round(size),
      built: 'Other',
      floors: levels || Math.max(1, Math.round(height / 3.4)),
      near: 1,
    },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [
          [...ring, ring[0]].map(([a, b]) => [
            Math.round((a / mx + lng) * 1e6) / 1e6,
            Math.round((lat - b / mz) * 1e6) / 1e6,
          ]),
        ],
      ],
    },
  })
  extras.scan[id] = [cm(floor), cm(Math.min(...grounds)), parts]
  ours.push({
    r: ring,
    box: [
      Math.min(...ring.map(p => p[0])),
      Math.max(...ring.map(p => p[0])),
      Math.min(...ring.map(p => p[1])),
      Math.max(...ring.map(p => p[1])),
    ],
  })
}
extras.buildings.push(...homes)
await writeFile(new URL('ubcv.extras.json', folder), JSON.stringify(extras))

/* ---------- A roof the tree finder took for a treetop ---------- */
const file = new URL('ubcv.trees.gz', folder),
  b = gunzipSync(await readFile(file)),
  trees = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
  keep = [],
  // UBC's own trees come first and match the ones in ubcv.world.json by place in the list, so those stay.
  first = (await json('ubcv.world.json')).trees.length,
  outlines = homes.map(f => f.geometry.coordinates[0][0].map(local))
for (let i = 0; i < trees.length; i += 4) {
  const x = trees[i] / 10,
    z = trees[i + 1] / 10
  if (
    i / 4 < first ||
    !outlines.some(
      r => Math.abs(r[0][0] - x) < 90 && Math.abs(r[0][1] - z) < 90 && (inRing(r, x, z) || toRing(r, x, z) < 0.6),
    )
  )
    keep.push(...trees.subarray(i, i + 4))
}
if (keep.length < trees.length)
  await writeFile(file, gzipSync(new Uint8Array(new Int16Array(keep).buffer), { level: 9 }))
console.log(
  `${homes.length} buildings, ${hidden} with the roof hidden by trees. ${(trees.length - keep.length) / 4} trees were roofs.`,
)
