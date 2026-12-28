// The lanes cars drive in, where they wait for people, and the cars parked around campus.
//   node scripts/build-cars.mjs saved.json    saved.json is OpenStreetMap's answer to scripts/streets.overpassql
//
// Roads, lanes, speed limits, crossings, stop signs and car parks: OpenStreetMap (ODbL: credit is required).
// Lanes are then set by how wide the road really is in UBC's own ground plan, so cars drive on the road you see.
// Which stalls have a car in them is made up.
import { readFile, writeFile } from 'node:fs/promises'
import { readBuildings } from '../public/walk/buildings/campus.js'
import { onMap, room as fromEdge } from '../public/walk/ground/edge-logic.js'
import { Roads } from '../public/walk/travel/cars-logic.js'
import { inRing, onto } from '../public/walk/engine/lines.js'

const folder = new URL('../public/campuses/', import.meta.url),
  read = async n => JSON.parse(await readFile(new URL(`${n}.json`, folder), 'utf8'))
if (!process.argv[2])
  throw new Error('Save the answer to the query at the top of build-beach.mjs first, then name the file.')
const [campus, world, scan, roofs, extras, roads] = await Promise.all(
  ['ubcv', 'ubcv.world', 'ubcv.scan', 'ubcv.roofs', 'ubcv.extras', 'ubcv.roads'].map(read),
)
const {
  origin: [lng, lat],
  scale: [mx, mz],
} = world
const { elements } = JSON.parse(await readFile(process.argv[2], 'utf8')),
  at = p => [(p.lon - lng) * mx, (lat - p.lat) * mz],
  dm = v => Math.round(v * 10) / 10,
  long = l => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0)

/* ---------- The road surface ---------- */
// Shapes are [kind, outline, ...holes]. Edges are kept in strips 4 m deep, because the biggest shape goes all over campus.
const BAND = 4
function surface(shapes) {
  const list = shapes.map(([, ...rings]) => {
    const bands = new Map(),
      box = [Infinity, -Infinity, Infinity, -Infinity]
    for (const flat of rings)
      for (let i = 0; i < flat.length; i += 2) {
        const a = [flat[i], flat[i + 1]],
          b = i ? [flat[i - 2], flat[i - 1]] : flat.slice(-2)
        box[0] = Math.min(box[0], a[0])
        box[1] = Math.max(box[1], a[0])
        box[2] = Math.min(box[2], a[1])
        box[3] = Math.max(box[3], a[1])
        for (let k = Math.floor(Math.min(a[1], b[1]) / BAND); k <= Math.max(a[1], b[1]) / BAND; k++) {
          if (!bands.has(k)) bands.set(k, [])
          bands.get(k).push([a, b])
        }
      }
    return { bands, box }
  })
  // Which shapes are anywhere near each 32 m square.
  const near = new Map(),
    square = v => Math.floor(v / 32)
  for (const shape of list)
    for (let i = square(shape.box[0]); i <= square(shape.box[1]); i++)
      for (let j = square(shape.box[2]); j <= square(shape.box[3]); j++) {
        const key = i * 4096 + j
        if (!near.has(key)) near.set(key, [])
        near.get(key).push(shape)
      }
  return (x, z) =>
    (near.get(square(x) * 4096 + square(z)) ?? []).some(({ bands, box }) => {
      if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return false
      let on = false
      for (const [a, b] of bands.get(Math.floor(z / BAND)) ?? [])
        if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on
      return on
    })
}
const paved = surface([...world.hard, ...roads.hard].filter(([kind]) => kind === 'road')),
  planted = surface(world.soft),
  onRoad = (x, z) => paved(x, z) && !planted(x, z)

// Points every few metres, so the lane can follow the edge of the road.
function resample(line, step) {
  const out = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

/* ---------- Roads into a net ---------- */
const DRIVE = /^(primary|secondary|tertiary|residential|unclassified|living_street)(_link)?$/,
  SHUT = /^(no|private|permit|psv|bus)$/,
  inland = ([x, z]) => x > -1480 && x < 2570 && z > -1280 && z < 2770
const ways = elements.filter(
  e =>
    e.type === 'way' &&
    DRIVE.test(e.tags?.highway ?? '') &&
    !SHUT.test(e.tags.access ?? '') &&
    !SHUT.test(e.tags.motor_vehicle ?? ''),
)
const uses = new Map(),
  marks = new Map(elements.filter(e => e.type === 'node').map(e => [e.id, e.tags ?? {}]))
for (const w of ways) w.nodes.forEach((n, i) => uses.set(n, (uses.get(n) ?? 0) + (i && i < w.nodes.length - 1 ? 2 : 1)))
// Every stretch between two places where roads meet, with how it is driven.
let edges = []
for (const w of ways) {
  const t = w.tags,
    back = t.oneway === '-1',
    one = back || t.oneway === 'yes' || t.junction === 'roundabout',
    nodes = back ? [...w.nodes].reverse() : w.nodes,
    line = (back ? [...w.geometry].reverse() : w.geometry).map(at),
    lanes = Number.parseInt(t.lanes, 10) || (one ? 1 : 2),
    limit = Number.parseInt(t.maxspeed, 10) || (t.highway === 'residential' ? 40 : 50),
    kind = `${one}|${lanes}|${limit}`
  let from = 0
  for (let i = 1; i < nodes.length; i++) {
    if (uses.get(nodes[i]) < 3 && i < nodes.length - 1) continue
    edges.push({ nodes: nodes.slice(from, i + 1), line: line.slice(from, i + 1), one, lanes, limit, kind })
    from = i
  }
}
edges = edges.filter(e => {
  if (!e.line.every(inland) || long(e.line) < 0.5) return false
  // Leave out the few roads on the map that are not there on UBC's plan, or cars would drive over a lawn.
  const pts = resample(e.line, 3),
    around = [0, 1.5, 3, 4.5].flatMap(d => [0, 1, 2, 3].map(k => [d * Math.cos(k * 1.57), d * Math.sin(k * 1.57)]))
  return pts.filter(([x, z]) => around.some(([a, b]) => onRoad(x + a, z + b))).length > pts.length * 0.7
})
// Join stretches that only meet each other.
for (let again = true; again;) {
  again = false
  const ends = new Map()
  for (const e of edges) for (const n of [e.nodes[0], e.nodes.at(-1)]) ends.set(n, [...(ends.get(n) ?? []), e])
  for (const [n, list] of ends) {
    const [a, b] = list
    if (list.length !== 2 || a === b || a.kind !== b.kind || a.gone || b.gone) continue
    const flip = e => ({ ...e, nodes: [...e.nodes].reverse(), line: [...e.line].reverse() })
    let p = a,
      q = b
    if (a.one) {
      if (a.nodes[0] === n) [p, q] = [b, a]
      if (p.nodes.at(-1) !== n || q.nodes[0] !== n) continue
    } else {
      if (p.nodes[0] === n) p = flip(p)
      if (q.nodes[0] !== n) q = flip(q)
    }
    a.gone = b.gone = true
    edges.push({ ...p, nodes: [...p.nodes, ...q.nodes.slice(1)], line: [...p.line, ...q.line.slice(1)], gone: false })
    again = true
  }
  edges = edges.filter(e => !e.gone)
}
const degree = new Map()
for (const e of edges) for (const n of [e.nodes[0], e.nodes.at(-1)]) degree.set(n, (degree.get(n) ?? 0) + 1)
// Divided roads meet in a knot of close corners. Cars treat a knot as one junction and never stop inside it.
const knot = new Map([...degree].filter(([, d]) => d > 2).map(([n]) => [n, n])),
  root = n => (knot.get(n) === n ? n : root(knot.get(n)))
for (const e of edges) {
  const [a, b] = [e.nodes[0], e.nodes.at(-1)]
  e.inside = knot.has(a) && knot.has(b) && a !== b && long(e.line) < 42
  if (e.inside) knot.set(root(a), root(b))
}
const names = [...new Set([...knot.keys()].map(root))],
  junction = n => (knot.has(n) ? names.indexOf(root(n)) : -1)

/* ---------- Lanes ---------- */
const middle = l => [...l].sort((a, b) => a - b)[l.length >> 1]
function beside(line, one, lanes, i) {
  const pts = resample(line, 4),
    side = pts.map((p, k) => {
      const [a, b] = [pts[Math.max(0, k - 1)], pts[Math.min(pts.length - 1, k + 1)]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    }),
    // How far the road goes to the right and to the left. If the line on the map is beside the road, this finds the road.
    wide = pts.map((p, k) => {
      const at = w => onRoad(p[0] + side[k][0] * w, p[1] + side[k][1] * w)
      let from = null
      for (let w = 0; w < 7 && from === null; w += 0.5) from = at(w) ? w : at(-w) ? -w : null
      if (from === null) return [0, 0]
      let [r, l] = [from, from]
      while (r < 14 && at(r + 0.25)) r += 0.25
      while (l > -14 && at(l - 0.25)) l -= 0.25
      return [r, -l]
    }),
    known = wide.filter(([r, l]) => r + l > 2.5),
    R = known.length ? middle(known.map(w => w[0])) : 3.3 * (one ? lanes / 2 : 1),
    L = known.length ? middle(known.map(w => w[1])) : R
  // Lane 0 is beside the middle of the road, or the left one on a one-way road. The middle is where the road drawn has it,
  // because the line on the map can be a metre or two to one side.
  const mid = known.length ? Math.max(-3, Math.min(3, (R - L) / 2)) : 0,
    half = (R + L) / 2,
    aim = one ? -L + ((L + R) / lanes) * (i + 0.5) : mid + Math.max(1.1, Math.min(3.4, half / lanes) * (i + 0.5))
  let off = wide.map(([r, l]) => (r + l > 2.5 ? Math.max(one ? 1.2 - l : mid + 1.1, Math.min(r - 1.15, aim)) : aim))
  for (let n = 0; n < 6; n++)
    off = off.map((v, k) => (off[Math.max(0, k - 1)] + v + off[Math.min(off.length - 1, k + 1)]) / 3)
  return pts.map((p, k) => [p[0] + side[k][0] * off[k], p[1] + side[k][1] * off[k]])
}
function trim(line, a, b) {
  const total = long(line),
    cut = (l, d) => {
      const out = [...l]
      while (out.length > 2 && Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]) <= d) {
        d -= Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1])
        out.shift()
      }
      const n = Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]) || 1,
        k = Math.min(0.9, d / n)
      out[0] = [out[0][0] + (out[1][0] - out[0][0]) * k, out[0][1] + (out[1][1] - out[0][1]) * k]
      return out
    }
  a = Math.min(a, total * 0.36)
  b = Math.min(b, total * 0.36)
  return cut(cut(line, a).reverse(), b).reverse()
}
// Fewer points where it runs straight.
function thin(l, off = 0.12) {
  if (l.length < 3) return l
  const [a, b] = [l[0], l.at(-1)]
  let far = 0,
    k = 0
  for (let i = 1; i < l.length - 1; i++) {
    const { d } = onto(a[0], a[1], b[0], b[1], l[i][0], l[i][1])
    if (d > far) [far, k] = [d, i]
  }
  return far < off ? [a, b] : [...thin(l.slice(0, k + 1), off).slice(0, -1), ...thin(l.slice(k), off)]
}
const along = (l, x, z) => {
  let best = { d: Infinity, s: 0 },
    run = 0
  for (let i = 1; i < l.length; i++) {
    const n = onto(...l[i - 1], ...l[i], x, z),
      step = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])
    if (n.d < best.d) best = { d: n.d, s: run + n.t * step }
    run += step
  }
  return best
}
let lanes = []
// You can see about 300 m down a road, so roads further than that from the edge of the map are left out.
edges = edges.filter(e => resample(e.line, 60).some(([x, z]) => fromEdge(x, z).d > -330))
for (const e of edges)
  for (const back of e.one ? [false] : [false, true]) {
    const nodes = back ? [...e.nodes].reverse() : e.nodes,
      line = back ? [...e.line].reverse() : e.line,
      n = Math.min(2, Math.max(1, e.one ? e.lanes : Math.floor(e.lanes / 2)))
    for (let i = 0; i < n; i++) {
      const [a, b] = [nodes[0], nodes.at(-1)],
        room = v => (degree.get(v) > 2 ? (e.inside ? 3 : 7.5) : degree.get(v) === 1 ? 4 : 0.6),
        l = resample(trim(beside(line, e.one, n, i), room(a), room(b)), 3)
      lanes.push({ a, b, i, nodes, line, e, p: l, v: e.limit, cross: [], stop: 0 })
    }
  }
// A lane that is mostly beside the road drawn is left out.
lanes = lanes.filter(l => l.e.inside || l.p.filter(p => onRoad(...p)).length > l.p.length * 0.6)
// Where a divided road joins up again, its two sides start on the same line. Move oncoming lanes apart, each to its right.
const APART = 2.5
for (let turn = 0; turn < 8; turn++) {
  const spots = new Map(),
    cell = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`
  for (const l of lanes)
    l.p.forEach((p, i) => {
      const [a, b] = [l.p[Math.max(0, i - 1)], l.p[Math.min(l.p.length - 1, i + 1)]],
        h = Math.atan2(b[0] - a[0], b[1] - a[1]),
        key = cell(...p)
      if (!spots.has(key)) spots.set(key, [])
      spots.get(key).push({ l, i, x: p[0], z: p[1], h })
    })
  for (const l of lanes) l.push = l.p.map(() => 0)
  for (const [key, list] of spots) {
    const [cx, cz] = key.split(',').map(Number)
    for (const p of list)
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const q of spots.get(`${cx + i},${cz + j}`) ?? []) {
            if (q.l === p.l || p.l.e.inside || Math.cos(p.h - q.h) > -0.9) continue
            // How far apart sideways, whatever the distance along.
            const right = -(q.x - p.x) * Math.cos(p.h) + (q.z - p.z) * Math.sin(p.h),
              ahead = Math.abs((q.x - p.x) * Math.sin(p.h) + (q.z - p.z) * Math.cos(p.h))
            if (ahead < 2 && right > -APART) p.l.push[p.i] = Math.max(p.l.push[p.i], Math.min(0.8, (APART + right) / 2))
          }
  }
  for (const l of lanes) {
    if (!l.push.some(Boolean)) continue
    for (let n = 0; n < 3; n++)
      l.push = l.push.map((v, i) => Math.max(v * 0.8, ((l.push[i - 1] ?? v) + v + (l.push[i + 1] ?? v)) / 3))
    l.p = l.p.map((p, i) => {
      const [a, b] = [l.p[Math.max(0, i - 1)], l.p[Math.min(l.p.length - 1, i + 1)]],
        h = Math.atan2(b[0] - a[0], b[1] - a[1])
      return [p[0] - Math.cos(h) * l.push[i], p[1] + Math.sin(h) * l.push[i]]
    })
  }
}
for (const l of lanes) {
  l.p = thin(l.p)
  const total = long(l.p),
    end = l.line.at(-1)
  l.nodes.forEach((id, k) => {
    const t = marks.get(id) ?? {},
      { s } = along(l.p, ...l.line[k])
    if (t.highway === 'crossing' && s > 4 && s < total - 0.5) l.cross.push(dm(s))
    if (t.highway === 'stop' && Math.hypot(l.line[k][0] - end[0], l.line[k][1] - end[1]) < 25) l.stop = 1
  })
}
lanes.forEach((l, k) => (l.k = k))
const heading = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]),
  bend = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))
const out = lanes.map(l => {
  const leave = heading(l.p.at(-2), l.p.at(-1)),
    all = lanes.filter(m => m.a === l.b),
    ahead = all.filter(m => m.e !== l.e && bend(leave, heading(m.p[0], m.p[1])) < 2.5),
    // Left from the left lane, right from the right one, and straight on in your own.
    right = ahead.filter(m => m.i === Math.min(l.i, Math.max(...ahead.filter(o => o.e === m.e).map(o => o.i)))),
    // At the end of a street, turn around.
    next = right.length ? right : all.filter(m => m.e === l.e && m !== l)
  return [l.p.flat().map(dm), l.v, next.map(m => m.k), junction(l.b), l.stop, l.e.inside ? 1 : 0, l.cross]
})

/* ---------- Parked cars ---------- */
campus.buildings.features = campus.buildings.features
  .filter(f => !extras.under.includes(f.properties.id))
  .concat(extras.buildings)
Object.assign(scan, extras.scan)
const houses = readBuildings(campus, world, scan, roofs),
  walled = (x, z) =>
    houses.some(
      b => x > b.box[0] - 1 && x < b.box[1] + 1 && z > b.box[2] - 1 && z < b.box[3] + 1 && b.parts?.length !== 0,
    ),
  dice = (x, z) => {
    const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
    return s - Math.floor(s)
  }
let close = [],
  passing = []
const aisles = elements.filter(e => e.type === 'way' && e.tags?.highway === 'service').map(e => e.geometry.map(at)),
  spots = [],
  near = new Map()
const box = (x, z, yaw, w = 1, l = 2.35) =>
  [
    [-w, -l],
    [w, -l],
    [w, l],
    [-w, l],
  ].map(([a, b]) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)])
function park(ring, x, z, yaw, chance) {
  const key = (i, j) => `${Math.floor(x / 6) + i},${Math.floor(z / 6) + j}`
  if (!box(x, z, yaw).every(([a, b]) => inRing(ring, a, b)) || !onMap(x, z) || walled(x, z)) return
  for (let i = -1; i < 2; i++)
    for (let j = -1; j < 2; j++)
      for (const [a, b, r] of near.get(key(i, j)) ?? []) {
        const side = Math.abs(Math.sin(r - yaw)) > 0.5 ? 3.6 : 2.55
        if (Math.hypot(a - x, b - z) < side) return
      }
  if (
    close.some(l => l.some((p, i) => i && Math.hypot(p[0] - x, p[1] - z) < 90 && onto(...l[i - 1], ...p, x, z).d < 3.9))
  )
    return
  if (passing.some(l => along(l.p, x, z).d < 3.2)) return
  if (!near.has(key(0, 0))) near.set(key(0, 0), [])
  near.get(key(0, 0)).push([x, z, yaw])
  if (dice(x, z) < chance)
    spots.push([dm(x), dm(z), Math.round(yaw * 100) / 100, Math.floor(dice(z, x) * 4), Math.floor(dice(x + 3, z) * 10)])
}
const lots = elements.filter(
  e => e.type === 'way' && e.geometry && /^(surface|street_side|lane)$/.test(e.tags?.parking ?? ''),
)
for (const e of lots) {
  const ring = e.geometry.map(at)
  if (ring.length < 4 || !ring.every(inland)) continue
  // Only the lanes that pass this car park matter to it.
  const [xs, zs] = [0, 1].map(c => ring.map(p => p[c])),
    box = [Math.min(...xs) - 70, Math.max(...xs) + 70, Math.min(...zs) - 70, Math.max(...zs) + 70],
    by = l =>
      l.some(
        ([x, z], i) =>
          i &&
          Math.max(x, l[i - 1][0]) > box[0] &&
          Math.min(x, l[i - 1][0]) < box[1] &&
          Math.max(z, l[i - 1][1]) > box[2] &&
          Math.min(z, l[i - 1][1]) < box[3],
      )
  close = aisles.filter(by)
  passing = lanes.filter(l => by(l.p))
  const edgesOf = ring.slice(1).map((p, i) => [ring[i], p, Math.hypot(p[0] - ring[i][0], p[1] - ring[i][1])]),
    [a, b, l] = edgesOf.reduce((m, s) => (s[2] > m[2] ? s : m)),
    dir = heading(a, b)
  if (e.tags.parking !== 'surface') {
    let area = 0
    for (const [p, q] of edgesOf) area += (p[0] * q[1] - q[0] * p[1]) / 2
    const deep = Math.abs(area) / l,
      flat = deep < 3.4,
      s = inRing(ring, (a[0] + b[0]) / 2 + Math.cos(dir), (a[1] + b[1]) / 2 - Math.sin(dir)) ? 1 : -1,
      pitch = flat ? 6.4 : 2.8
    for (let d = pitch / 2; d < l; d += pitch)
      park(
        ring.map(p => [p[0], p[1]]),
        a[0] + Math.sin(dir) * d + (Math.cos(dir) * s * deep) / 2,
        a[1] + Math.cos(dir) * d - (Math.sin(dir) * s * deep) / 2,
        flat ? dir : dir + Math.PI / 2,
        0.55,
      )
    continue
  }
  for (const line of close) {
    if (!line.some(p => inRing(ring, ...p))) continue
    for (let i = 1; i < line.length; i++) {
      const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]),
        h = heading(line[i - 1], line[i])
      for (let d = 1.4; d < len; d += 2.75)
        for (const s of [-1, 1])
          park(
            ring,
            line[i - 1][0] + Math.sin(h) * d + Math.cos(h) * 5.9 * s,
            line[i - 1][1] + Math.cos(h) * d - Math.sin(h) * 5.9 * s,
            h + Math.PI / 2,
            0.36,
          )
    }
  }
  for (const [p, q, len] of edgesOf) {
    const h = heading(p, q)
    for (let d = 1.5; d < len; d += 2.75)
      for (const s of [-1, 1])
        park(
          ring,
          p[0] + Math.sin(h) * d + Math.cos(h) * 2.7 * s,
          p[1] + Math.cos(h) * d - Math.sin(h) * 2.7 * s,
          h + Math.PI / 2,
          0.36,
        )
  }
}
const cars = { credit: '© OpenStreetMap contributors, ODbL', lanes: out, junctions: names.length, parked: spots }
// Where to wait at each end of a lane takes a while to work out, so do it here and not while someone waits for the game.
const net = new Roads(cars)
net.lanes.forEach((l, k) => cars.lanes[k].push(net.hold(l), net.clear(l)))
await writeFile(new URL('ubcv.cars.json', folder), JSON.stringify(cars))
let on = 0,
  all = 0
for (const l of lanes)
  for (const [x, z] of resample(l.p, 3)) {
    all++
    if (onRoad(x, z)) on++
  }
console.log(
  `${lanes.length} lanes, ${Math.round(lanes.reduce((s, l) => s + long(l.p), 0) / 1000)} km, ${names.length} junctions, ${lanes.filter(l => l.stop).length} stop signs, ${lanes.reduce((s, l) => s + l.cross.length, 0)} crossings. ${((on / all) * 100).toFixed(1)}% on the road drawn. ${spots.length} parked cars in ${lots.length} car parks.`,
)
