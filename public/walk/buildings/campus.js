// Turns the campus files into walls, roofs, ground, doors and things you bump into.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { breathe, tired } from '../engine/breathe.js'
import { chunks, empty, sendOnce } from '../ground/land.js'
import { inShape } from '../engine/lines.js'
import { addTo, eachSquare, projector, QUAD } from '../engine/maths.js'
import { farLight } from '../engine/sunlight.js'
import { facadeMaterial, styleFor, SINK_V } from './facade.js'
import { HANDBUILT, outside } from './handbuilt.js'
import { draft, DRAFT_F, DRAFT_V } from './ikb-look.js'
import { SIZES, sizeOf } from './doors-logic.js'
import { fixed, still } from '../engine/herd.js'
import { Kit } from './kit.js'
import { dressOutside } from './inside-build.js'
import { furnish, indoors } from './inside-logic.js'
import { eaves, equipment, heading, KIND, roofing, roofMaterial } from './roof.js'
import { solidTo, Tops } from '../ground/tops.js'

const pairs = flat => {
  const out = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push(new THREE.Vector2(flat[i], flat[i + 1]))
  if (out.length > 1 && out[0].equals(out.at(-1))) out.pop()
  return out
}
const area = ring =>
  ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length]
    return s + p.x * q.y - q.x * p.y
  }, 0) / 2

// scan: { id: [ground floor height, lowest ground beside it, [[a, b, c, outer ring, ...holes], ...]] }, from scripts/scan-buildings.py.
// Each roof piece is a tilted plane: height = a * x + b * z + c.
// tones: { id: [[red, green, blue, plants] per roof piece] }, in thousandths, from scripts/scan-roofs.py.
export function readBuildings(campus, world, scan = null, tones = null) {
  const project = projector(world)
  return campus.buildings.features.map(({ properties: p, geometry: g }) => {
    const polys = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      .map(poly => poly.map(ring => pairs(ring.flatMap(corner => project(...corner)))).filter(r => r.length > 2))
      .filter(poly => poly.length)
    // A building modelled by hand says where its ground floor is. Its upper floors can reach out over you.
    const hand = HANDBUILT[p.id],
      base = hand?.base && [[hand.base.map(([u, v]) => new THREE.Vector2(...hand.place(u, v)))]]
    const walls = (base ?? polys).flatMap(edges)
    const all = polys.flat(2),
      box = [
        Math.min(...all.map(v => v.x)),
        Math.max(...all.map(v => v.x)),
        Math.min(...all.map(v => v.y)),
        Math.max(...all.map(v => v.y)),
      ]
    const [floor, low, roofs] = scan?.[p.id] ?? [0, 0, null]
    const parts = roofs
      ? roofs.map(([a, b, c, ...rings]) =>
          part(
            a,
            b,
            c,
            rings.map(pairs).filter(r => r.length > 2),
          ),
        )
      : polys.map(poly => part(0, 0, floor + p.height, poly))
    if (!hand || hand.rest) level(parts)
    parts.forEach((q, i) => {
      q.tone = tones?.[p.id]?.[i]?.map(v => v / 1000) ?? null
    })
    const height = roofs ? Math.max(...parts.map(q => q.top)) - floor : p.height
    const gates = passages(p.id),
      lining = gates.flatMap(g => linings(g, polys)),
      rooms = scan && indoors(p.id),
      // What stops you: every wall, less the openings.
      solid = rooms
        ? rooms.walls
        : gates.length
          ? [...walls.flatMap(w => cut(w, gates)).filter(w => !w.high), ...lining]
          : walls
    return {
      ...p,
      ...{
        height,
        record: p.height,
        polys,
        base,
        hand,
        walls,
        solid,
        gates,
        lining,
        box,
        parts,
        floor,
        low,
        indoors: rooms,
      },
      doors: [],
      year: p.year ?? 0,
    }
  })
}
// Ways through at ground level, under the floors above: from one side to the other in metres, how wide and how high.
const PASSAGES = {
  // The buses to UBC Exchange drive in under the residence.
  VBL10370: [{ from: [361, -376.6], to: [337.4, -365.6], wide: 9.5, high: 5 }],
}
const passages = id =>
  (PASSAGES[id] ?? []).map(({ from, to, wide, high }) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]),
      dx = (to[0] - from[0]) / len,
      dz = (to[1] - from[1]) / len
    return {
      high,
      half: wide / 2,
      len,
      // How far along the passage a point is, and how far to its side.
      along: (x, z) => (x - from[0]) * dx + (z - from[1]) * dz,
      across: (x, z) => (z - from[1]) * dx - (x - from[0]) * dz,
      at: (s, d) => new THREE.Vector2(from[0] + dx * s - dz * d, from[1] + dz * s + dx * d),
    }
  })
const through = (g, x, z) => {
  const s = g.along(x, z)
  return s > 0 && s < g.len && Math.abs(g.across(x, z)) < g.half
}
// Cuts a wall where a passage goes through it. The piece above the opening comes back with high set.
export function cut(wall, gates) {
  let pieces = [wall]
  for (const g of gates)
    pieces = pieces.flatMap(w => {
      const { a, b } = w,
        da = g.across(a.x, a.y),
        db = g.across(b.x, b.y)
      if (w.high || Math.abs(da - db) < 0.01) return [w]
      const [t0, t1] = [(-g.half - da) / (db - da), (g.half - da) / (db - da)]
          .map(t => Math.max(0, Math.min(1, t)))
          .sort((p, q) => p - q),
        mid = a.clone().lerp(b, (t0 + t1) / 2)
      if ((t1 - t0) * w.len < 0.05 || !through(g, mid.x, mid.y)) return [w]
      return [
        [0, t0],
        [t0, t1, g.high],
        [t1, 1],
      ]
        .filter(([p, q]) => (q - p) * w.len > 0.05)
        .map(([p, q, high]) => ({ ...w, a: a.clone().lerp(b, p), b: a.clone().lerp(b, q), len: (q - p) * w.len, high }))
    })
  return pieces
}
// The two sides of a passage, only where the building is really there.
function linings(gate, polys) {
  const out = []
  for (const side of [-1, 1]) {
    let from = null
    for (let s = 0; s <= gate.len + 0.25; s += 0.25) {
      const p = gate.at(s, side * (gate.half + 0.02)),
        solid = s <= gate.len && inside({ polys }, p.x, p.y)
      if (solid && from === null) from = s
      if (solid || from === null) continue
      const wall = lining(gate, side, from, s)
      if (wall.len > 0.4) out.push(wall)
      from = null
    }
  }
  return out
}
// One wall along a side of the passage, between two distances from where it starts. It faces the middle.
function lining(gate, side, from, to) {
  const a = gate.at(from, side * gate.half),
    b = gate.at(to, side * gate.half),
    middle = gate.at((from + to) / 2, 0),
    nx = (middle.x - (a.x + b.x) / 2) / gate.half,
    nz = (middle.y - (a.y + b.y) / 2) / gate.half,
    flip = (b.x - a.x) * nz - (b.y - a.y) * nx < 0
  return { a: flip ? b : a, b: flip ? a : b, len: a.distanceTo(b), nx, nz }
}
// On a mostly flat roof, the scan reads a plant room, pipes or a tree over the edge as a small tilted piece with a ragged
// outline, and its walls came out as torn grey slabs. Those are laid level, at the height of their middle.
export function level(parts) {
  const all = parts.reduce((sum, q) => sum + q.size, 0),
    flat = parts.filter(q => q.tilt < 0.03)
  if (flat.reduce((sum, q) => sum + q.size, 0) < all * 0.55) return
  parts.forEach((q, i) => {
    const o = q.rings[0],
      round = o.reduce((sum, v, j) => sum + v.distanceTo(o[(j + 1) % o.length]), 0)
    if (q.tilt < 0.2 || o.length <= 12 || q.size > all * 0.12 || round * round < 28 * q.size) return
    const y = o.reduce((sum, v) => sum + q.at(v.x, v.y), 0) / o.length
    // Only what stands on a bigger flat roof, or just about lies on it.
    if (flat.some(f => f.size > q.size && y - f.c > -0.8 && y - f.c < 3.5)) parts[i] = part(0, 0, y, q.rings)
  })
}
function part(a, b, c, rings) {
  const o = rings[0],
    xs = o.map(v => v.x),
    zs = o.map(v => v.y),
    at = (x, z) => a * x + b * z + c
  return {
    a,
    b,
    c,
    at,
    rings,
    tilt: Math.hypot(a, b),
    size: Math.abs(area(o)),
    top: Math.max(...o.map(v => at(v.x, v.y))),
    box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
    polys: [rings],
  }
}
function edges(poly) {
  const out = []
  poly.forEach((ring, hole) => {
    const turn = (area(ring) > 0 ? 1 : -1) * (hole ? -1 : 1)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        len = a.distanceTo(b)
      if (len < 0.05) return
      const nx = (turn * (b.y - a.y)) / len,
        nz = (turn * -(b.x - a.x)) / len
      // Run every wall left to right as seen from outside.
      const flip = (b.x - a.x) * nz - (b.y - a.y) * nx < 0
      out.push({ a: flip ? b : a, b: flip ? a : b, len, nx, nz })
    })
  })
  return out
}

// A list of numbers that grows. An ordinary list takes twice the room, and there are 25 million numbers in the roofs.
export class Numbers {
  constructor() {
    this.room = new Float32Array(1 << 14)
    this.length = 0
  }
  push(...values) {
    const end = this.length + values.length
    if (end > this.room.length) {
      const more = new Float32Array(Math.max(end, Math.ceil(this.room.length * 1.5)))
      more.set(this.room)
      empty(this.room.buffer)
      this.room = more
    }
    for (let i = 0; i < values.length; i++) this.room[this.length + i] = values[i]
    this.length = end
  }
  get all() {
    return this.room.subarray(0, this.length)
  }
}
const lists = names => Object.fromEntries(names.split(' ').map(name => [name, new Numbers()]))
// Adds a shape with four corners, as two triangles.
const quad = (to, corners) => {
  for (const i of QUAD) to.push(...corners[i])
}
// The same value for n corners in a row. Two triangles have six.
const fill = (to, value, n = 6) => {
  for (let i = 0; i < n; i++) to.push(...value)
}

/* ---------- Drawing one building ----------
   draw is what everything is added to: { wall, roof, shade, clear, land }. */
// Inside a passage: plain concrete sides and a ceiling.
function dressPassage({ roof, land }, gate, building) {
  const ceiling = along => {
    const p = gate.at(along, 0)
    return land.at(p.x, p.y) + gate.high
  }
  const face = (corners, normal) => {
    quad(roof.position, corners)
    fill(roof.normal, normal)
    fill(roof.uv, [0, 0])
    fill(roof.color, [0.2, 0.2, 0.195])
    fill(roof.aRoof, [KIND.plain, building.style.seed])
    fill(roof.aYear, [building.year])
    fill(roof.aTop, [building.height + 6])
  }
  for (const { a, b, nx, nz } of building.lining)
    face(
      [
        [a.x, land.at(a.x, a.y) - 0.3, a.y],
        [b.x, land.at(b.x, b.y) - 0.3, b.y],
        [b.x, ceiling(gate.along(b.x, b.y)) + 0.1, b.y],
        [a.x, ceiling(gate.along(a.x, a.y)) + 0.1, a.y],
      ],
      [nx, 0, nz],
    )
  const pieces = Math.ceil(gate.len / 1.5),
    wide = gate.half / 4,
    corner = (along, across) => {
      const p = gate.at(along, across)
      return [p.x, ceiling(along), p.y]
    }
  for (let i = 0; i < pieces; i++) {
    const [from, to] = [(i / pieces) * gate.len, ((i + 1) / pieces) * gate.len]
    for (let d = -gate.half; d < gate.half - 0.01; d += wide) {
      const middle = gate.at((from + to) / 2, d + gate.half / 8)
      if (!inside(building, middle.x, middle.y)) continue
      face([corner(from, d), corner(to, d), corner(to, d + wide), corner(from, d + wide)], [0, -1, 0])
    }
  }
}
// Small raised blocks on a roof are fan rooms and lift heads: plain metal, no windows.
function isPlantRoom(building, part) {
  const surrounds = other =>
    other !== part &&
    other.size > part.size * 2 &&
    part.top - other.top > 0.8 &&
    part.box[0] > other.box[0] - 1 &&
    part.box[1] < other.box[1] + 1 &&
    part.box[2] > other.box[2] - 1 &&
    part.box[3] < other.box[3] + 1
  return part.size < 90 && building.parts.length > 2 && building.parts.some(surrounds)
}
// The part of the same building that starts right behind this edge, if there is one.
function partBehind(building, part, edge) {
  const x = (edge.a.x + edge.b.x) / 2 + edge.nx * 0.14,
    z = (edge.a.y + edge.b.y) / 2 + edge.nz * 0.14
  return building.parts.find(
    other =>
      other !== part &&
      x > other.box[0] &&
      x < other.box[1] &&
      z > other.box[2] &&
      z < other.box[3] &&
      inside(other, x, z),
  )
}
function drawBuilding(draw, building) {
  building.style = styleFor(building)
  if (building.hand) {
    const { hand } = building,
      { wall, roof, shade, clear, land } = draw,
      kit = new Kit({ wall, roof, shade, glass: clear, land, b: building, place: hand.place })
    if (hand.base) kit.grounded(hand.base)
    hand.build(kit)
    if (!hand.rest) return
    building.parts = building.parts.filter(hand.rest)
  }
  // One you can go into has its own walls and doors.
  if (building.indoors) return dressOutside(draw.roof, building, draw.land)
  const square = heading(building.walls)
  for (const part of building.parts) drawPart(draw, building, part, square)
  equipment(draw.roof, building, square, building.height + 6)
  for (const gate of building.gates) dressPassage(draw, gate, building)
}
function drawPart(draw, building, part, square) {
  const style = styleFor(building, (part.box[0] + part.box[1]) / 2, (part.box[2] + part.box[3]) / 2, part.tilt > 0.22),
    plant = isPlantRoom(building, part),
    { kind, color: cover, uv } = roofing(building, part, style, plant, square),
    deep = building.height + 6,
    sides = edges(part.rings)
  for (const edge of sides) edge.next = partBehind(building, part, edge)
  const hung =
    !plant &&
    !style.sloped &&
    eaves(draw.roof, part, sides, { kind, cover, uv, trim: style.trim, year: building.year, deep, seed: style.seed })
  const look = {
    style,
    plant,
    cover,
    hung,
    // How far the wall stands up past a flat roof.
    lip: part.tilt < 0.03 && !plant && part.top - building.floor > 4.5 ? 0.45 : 0,
  }
  const cutSides = building.gates.length ? sides.flatMap(e => (e.next ? [e] : cut(e, building.gates))) : sides
  for (const edge of cutSides) drawEdge(draw, building, part, edge, look)
  drawRoofTop(draw.roof, building, part, { cover, uv, kind: [kind, style.seed] })
}
// How high the bottom of a wall is at each end. Null if the roof behind it is as high, so there is no wall.
function footOf(land, building, { a, b, next, high }, topA, topB) {
  if (next) {
    const [footA, footB] = [next.at(a.x, a.y), next.at(b.x, b.y)]
    if (topA - footA < 0.12 && topB - footB < 0.12) return null
    return [Math.min(footA, topA), Math.min(footB, topB)]
  }
  const foot = high
    ? land.at((a.x + b.x) / 2, (a.y + b.y) / 2) + high
    : Math.min(building.low, land.at(a.x, a.y), land.at(b.x, b.y)) - 0.6
  return [foot, foot]
}
function drawEdge(draw, building, part, edge, look) {
  const { a, b, next, high } = edge,
    topA = part.at(a.x, a.y),
    topB = part.at(b.x, b.y),
    foot = footOf(draw.land, building, edge, topA, topB)
  if (!foot) return
  const [footA, footB] = foot,
    lowerThan = metres => next && topA - footA < metres && topB - footB < metres
  // Little steps in a roof are roofing, not wall.
  if (lowerThan(1.5)) return drawRoofStep(draw.roof, building, edge, look, [footA, footB, topA, topB])
  const rise = lowerThan(1.2) ? 0 : look.lip,
    tops = [topA + rise, topB + rise]
  drawWall(draw.wall, building, edge, look, foot, tops)
  if (next ? topA - footA > 1.2 : !look.hung) drawCap(draw.roof, building, edge, look, tops, rise)
  if (!next && !high) drawShade(draw, building, edge)
}
function drawRoofStep(roof, building, { a, b, nx, nz }, { style, cover }, [footA, footB, topA, topB]) {
  const across = v => (v.x + v.y) / 3
  quad(roof.position, [
    [a.x, footA, a.y],
    [b.x, footB, b.y],
    [b.x, topB, b.y],
    [a.x, topA, a.y],
  ])
  fill(roof.normal, [nx * 0.5, 0.866, nz * 0.5])
  quad(roof.uv, [
    [across(a), 0],
    [across(b), 0],
    [across(b), 0.3],
    [across(a), 0.3],
  ])
  fill(roof.color, cover)
  fill(roof.aRoof, [KIND.plain, style.seed])
  fill(roof.aYear, [building.year])
  fill(roof.aTop, [building.height + 6])
}
// Windows line up along the whole side of a building, not just this piece of it.
function sideOf(building, { a, b, len, nx, nz, next }) {
  const side =
    !next &&
    building.walls.find(w => w.nx * nx + w.nz * nz > 0.995 && closest(w, (a.x + b.x) / 2, (a.y + b.y) / 2).d < 0.12)
  if (!side) return { from: 0, run: len }
  const from =
    ((a.x - side.a.x) * (side.b.x - side.a.x)) / side.len + ((a.y - side.a.y) * (side.b.y - side.a.y)) / side.len
  return { from, run: side.len }
}
function drawWall(wall, building, edge, { style, plant }, [footA, footB], [topA, topB]) {
  const { a, b, len, nx, nz } = edge,
    { floor } = building,
    { from, run } = sideOf(building, edge)
  quad(wall.position, [
    [a.x, footA, a.y],
    [b.x, footB, b.y],
    [b.x, topB, b.y],
    [a.x, topA, a.y],
  ])
  quad(wall.aM, [
    [from, footA - floor],
    [from + len, footB - floor],
    [from + len, topB - floor],
    [from, topA - floor],
  ])
  fill(wall.normal, [nx, 0, nz])
  fill(wall.aTint, plant ? [0.95, 0.97, 1] : style.tint)
  fill(wall.aGlass, style.glass)
  fill(wall.aAccent, plant ? [0, 0, 0, 0] : style.accent)
  fill(wall.aYear, [building.year])
  fill(wall.aTop, [building.height + 6])
  const bays = Math.max(1, Math.round(run / style.bay)),
    tall = Math.min(topA, topB) - floor,
    storey = (tall - 0.45) / Math.max(1, Math.round((tall - 0.45) / style.floor))
  fill(wall.aWall, [run / bays, storey > 2.2 ? storey : style.floor, tall, run])
  fill(wall.aWin, plant || len < 1.5 || run < 1.7 ? [0, 0, 0, 0] : style.win)
  fill(wall.aLook, plant ? [5, 3, 0, style.seed] : [style.layer, style.size, style.kind, style.seed])
}
// Metal cap along the top edge.
function drawCap(roof, building, { a, b, nx, nz }, { style }, [topA, topB], rise) {
  const outer = 0.07,
    inner = -0.26,
    up = 0.06,
    corner = (p, out, y) => [p.x + nx * out, y, p.y + nz * out]
  quad(roof.position, [
    corner(a, outer, topA + up),
    corner(b, outer, topB + up),
    corner(b, inner, topB + up),
    corner(a, inner, topA + up),
  ])
  fill(roof.normal, [0, 1, 0])
  quad(roof.position, [
    corner(a, outer, topA - 0.16),
    corner(b, outer, topB - 0.16),
    corner(b, outer, topB + up),
    corner(a, outer, topA + up),
  ])
  fill(roof.normal, [nx, 0, nz])
  if (rise) {
    quad(roof.position, [
      corner(b, inner, topB - rise),
      corner(a, inner, topA - rise),
      corner(a, inner, topA + up),
      corner(b, inner, topB + up),
    ])
    fill(roof.normal, [-nx, 0, -nz])
  }
  const n = rise ? 18 : 12
  fill(
    roof.color,
    style.trim.map(v => v * 0.3),
    n,
  )
  fill(roof.aRoof, [KIND.plain, 0], n)
  fill(roof.aYear, [building.year], n)
  fill(roof.aTop, [building.height + 6], n)
  fill(roof.uv, [0, 0], n)
}
// The soft dark strip where a wall meets the ground.
function drawShade({ shade, land }, building, { a, b, nx, nz }) {
  const corner = (p, out) => {
    const [x, z] = [p.x + nx * out, p.y + nz * out]
    return [x, land.at(x, z) + 0.04, z]
  }
  quad(shade.position, [corner(a, 0), corner(b, 0), corner(b, 2.4), corner(a, 2.4)])
  quad(shade.alpha, [[1], [1], [0], [0]])
  fill(shade.aYear, [building.year])
}
function drawRoofTop(roof, building, part, { cover, uv, kind }) {
  const [outer, ...holes] = part.rings,
    all = part.rings.flat(),
    l = Math.hypot(part.a, 1, part.b),
    normal = [-part.a / l, 1 / l, -part.b / l]
  for (const three of THREE.ShapeUtils.triangulateShape(outer, holes)) {
    const [u, q, r] = three.map(i => all[i]),
      backwards = (q.x - u.x) * (r.y - u.y) - (q.y - u.y) * (r.x - u.x) < 0
    for (const v of backwards ? [u, q, r] : [u, r, q]) {
      roof.position.push(v.x, part.at(v.x, v.y), v.y)
      roof.normal.push(...normal)
      roof.uv.push(...uv(v.x, v.y))
      roof.color.push(...cover)
      roof.aRoof.push(...kind)
      roof.aYear.push(building.year)
      roof.aTop.push(building.height + 6)
    }
  }
}

/* ---------- Doors and clocks ---------- */
// Real door positions, set into the nearest wall. Gives the ones to draw: a building you can go into draws its own.
export function placeDoors(buildings, world, land) {
  const byId = new Map(buildings.map(b => [b.id, b]))
  for (const [x, z, main, id] of world.doors) {
    const b = byId.get(id)
    if (!b) continue
    // The glass of a hand-built one can stand well back under the floors above.
    const spot = doorSpot(b.walls, x, z, b.hand ? 8 : 6)
    // Where a hand-built building has steps up to a door, it has modelled the door too.
    if (spot && b.hand?.floor && outside(b.hand)(spot.x + spot.nx * 0.8, spot.z + spot.nz * 0.8) > -Infinity) continue
    if (spot) b.doors.push({ ...spot, main: Boolean(main) })
  }
  for (const b of buildings) if (b.indoors) Object.assign(b, { doors: b.indoors.doors(), sign: b.indoors.nameplate() })
  return buildings.flatMap(b =>
    (b.indoors ? [] : b.doors).flatMap(d => {
      d.y = land.at(d.x + d.nx * 0.8, d.z + d.nz * 0.8)
      // Keep the main door for navigation and tape even when the facade supplies its own frame.
      if (d.main && b.hand?.mainDoors) return []
      return { ...d, size: sizeOf(b, d.main), year: b.year, top: b.height, under: Boolean(b.hand) }
    }),
  )
}
// The frame, the glass and the handles of a door this size, with the bottom of its middle at 0.
function doorParts({ wide, high }, leaves) {
  const part = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
    EDGE = 0.07, // how wide the frame is
    side = (wide + EDGE) / 2,
    handles = leaves > 1 ? [-0.12, 0.12] : [wide / 2 - 0.1]
  return {
    frame: mergeGeometries([
      part(wide + EDGE * 2, EDGE, 0.16, 0, high + EDGE / 2, 0.06),
      part(EDGE, high, 0.16, -side, high / 2, 0.06),
      part(EDGE, high, 0.16, side, high / 2, 0.06),
      part(wide, 0.2, 0.1, 0, 0.1, 0.06),
      ...(leaves > 1 ? [part(0.06, high, 0.12, 0, high / 2, 0.06)] : []),
      ...handles.map(x => part(0.03, leaves > 1 ? 0.7 : 0.25, 0.07, x, 1.05, 0.15)),
    ]),
    glass: new THREE.PlaneGeometry(wide, high).translate(0, high / 2, 0.045),
  }
}
function drawDoors(herds, doors, uniforms) {
  const doorways = (parts, items) => {
    if (!items.length) return
    const m = new THREE.Matrix4(),
      herd = herds.add({ room: items.length, extras: { aYear: 1, aTop: 1 }, levels: [{ parts }] })
    items.forEach((d, i) => {
      herd.set(i, m.makeRotationY(Math.atan2(d.nx, d.nz)).setPosition(d.x, d.y, d.z), d.x, d.y + 1.5, d.z, 3)
      herd.data.aYear.from[i] = d.year
      herd.data.aTop.from[i] = 5
    })
    herd.changed(items.length)
  }
  const look = options => sinking(new THREE.MeshStandardMaterial(options), uniforms),
    metal = () => look({ color: 0x24282b, roughness: 0.4, metalness: 0.6 }),
    pane = look({ color: 0x1a2226, roughness: 0.06, metalness: 0.75 })
  for (const size of [SIZES.double, SIZES.single]) {
    const { frame, glass } = doorParts(size, size === SIZES.double ? 2 : 1)
    doorways(
      [
        { geometry: frame, material: metal(), cast: false },
        { geometry: glass, material: pane, cast: false },
      ],
      doors.filter(d => d.size === size),
    )
  }
  const box = (w, h, d, y, z) => new THREE.BoxGeometry(w, h, d).translate(0, y, z),
    canopy = mergeGeometries([box(3.4, 0.16, 1.7, 2.62, 0.85), box(3.4, 0.05, 0.06, 2.51, 1.66)])
  doorways(
    [{ geometry: canopy, material: metal(), depth: sinkingDepth(uniforms) }],
    doors.filter(d => d.size === SIZES.double && d.top > 4.5 && !d.under),
  )
}
// One face of the clock tower, showing the time it was when you came in.
function clockFace(radius, now) {
  const face = new THREE.Group(),
    dial = new THREE.CircleGeometry(radius, 48),
    dark = geometry => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x111517 }))
  face.add(new THREE.Mesh(dial, new THREE.MeshStandardMaterial({ color: 0xf1efe6, roughness: 0.5 })))
  for (let i = 0; i < 12; i++) {
    const tick = dark(new THREE.PlaneGeometry(0.08, 0.28).translate(0, radius * 0.84, 0.02))
    tick.rotation.z = (i * Math.PI) / 6
    face.add(tick)
  }
  const hand = (long, wide, turn) => {
    const mesh = dark(new THREE.PlaneGeometry(wide, long).translate(0, long * 0.42, 0.03))
    mesh.rotation.z = -turn
    face.add(mesh)
  }
  hand(radius * 0.55, 0.14, ((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6))
  hand(radius * 0.82, 0.09, now.getMinutes() * (Math.PI / 30))
  return face
}
function clockTower(building) {
  const xs = building.walls.flatMap(w => [w.a.x, w.b.x]),
    zs = building.walls.flatMap(w => [w.a.y, w.b.y]),
    group = new THREE.Group(),
    now = new Date()
  for (const w of [...building.walls].sort((p, q) => q.len - p.len).slice(0, 4)) {
    const face = clockFace(Math.min(1.45, w.len * 0.36), now)
    face.position.set(
      (w.a.x + w.b.x) / 2 + w.nx * 0.06,
      building.floor + building.height - 4,
      (w.a.y + w.b.y) / 2 + w.nz * 0.06,
    )
    face.rotation.y = Math.atan2(w.nx, w.nz)
    group.add(face)
  }
  const middle = list => (Math.min(...list) + Math.max(...list)) / 2
  group.userData = { year: building.year, cx: middle(xs), cz: middle(zs) }
  return group
}

/* ---------- Materials for things that sink into the ground before they were built ---------- */
// lit: takes the light that far things get.
export function sinking(material, uniforms, lit = false) {
  material.onBeforeCompile = shader => {
    if (lit) farLight(shader, uniforms, 'vAt', 'normalize(vUpward)')
    Object.assign(shader.uniforms, { uYear: uniforms.uYear, uDraft: draft })
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float aYear; attribute float aTop; uniform float uYear; varying float vY; varying vec3 vAt; varying vec3 vUpward; ${DRAFT_V.common}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${SINK_V}\n${DRAFT_V.main}\nvY = transformed.y; vAt = transformed; vUpward = vec3(0., 1., 0.);\n${lit ? 'vUpward = normal;' : ''}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float vY; varying vec3 vAt; varying vec3 vUpward;\n${DRAFT_F}\nvec3 drawn = ${lit ? 'PAPER' : 'PANE'};`,
      )
      // IKB as a drawing. roof.js puts lines on it.
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, drawn, vDraft);',
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - vDraft;')
      .replace('#include <clipping_planes_fragment>', 'if (vY < -.02) discard;\n')
  }
  return material
}
const sinkingDepth = uniforms =>
  sinking(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), uniforms)
const shadeMaterial = uniforms =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    uniforms: { uYear: uniforms.uYear },
    vertexShader:
      'attribute float alpha; attribute float aYear; uniform float uYear; varying float a; void main(){ a = alpha * clamp(uYear - aYear + 1., 0., 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.02, .025, .03, a * a * .42); }',
  })
// Turns lists of numbers into a shape. sizes: how many numbers each corner has in each list.
async function geometryOf(numbers, sizes) {
  const g = new THREE.BufferGeometry()
  for (const k in numbers) {
    if (tired()) await breathe()
    g.setAttribute(k, new THREE.BufferAttribute(numbers[k].all, sizes[k]))
    // Code that stays around would keep it.
    numbers[k] = null
  }
  return g
}

/* ---------- The whole campus ---------- */
export async function buildCampus({
  scene,
  renderer,
  photos,
  herds,
  buildings,
  world,
  land,
  uniforms,
  anisotropy,
  progress,
}) {
  const loader = new THREE.TextureLoader()
  const tex = (name, srgb) => {
    const t = loader.load(`/textures/${name}.webp`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = anisotropy
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const wall = lists('position normal aM aWall aWin aLook aTint aGlass aAccent aYear aTop'),
    roof = lists('position normal uv color aRoof aYear aTop'),
    shade = lists('position alpha aYear'),
    clear = lists('position normal color aYear aTop')
  for (const [i, building] of buildings.entries()) {
    if (tired()) {
      progress((i / buildings.length) * 0.7)
      await breathe()
    }
    drawBuilding({ wall, roof, shade, clear, land }, building)
  }
  const wallLook = [
    await geometryOf(wall, {
      position: 3,
      normal: 3,
      aM: 2,
      aWall: 4,
      aWin: 4,
      aLook: 4,
      aTint: 3,
      aGlass: 4,
      aAccent: 4,
      aYear: 1,
      aTop: 1,
    }),
    await facadeMaterial(renderer, await photos, uniforms, anisotropy),
  ]
  progress(0.8)
  await breathe()
  const gravel = { map: tex('gravel_diff', true), vertexColors: true, roughness: 0.95 }
  const roofLook = [
    await geometryOf(roof, { position: 3, normal: 3, uv: 2, color: 3, aRoof: 2, aYear: 1, aTop: 1 }),
    roofMaterial(sinking(new THREE.MeshStandardMaterial(gravel), uniforms, true)),
  ]
  const shadow = sinkingDepth(uniforms),
    solid = []
  for (const [g, material] of [wallLook, roofLook]) {
    await breathe()
    for (const part of chunks(g, 120)) {
      const mesh = new THREE.Mesh(part, material)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.customDepthMaterial = shadow
      scene.add(still(mesh))
      solid.push(mesh)
    }
  }

  // Glass you can see through, on the hand-built ones only.
  if (clear.position.length) {
    const glass = new THREE.MeshStandardMaterial({
      color: 0x9fc0c4,
      vertexColors: true,
      roughness: 0.05,
      metalness: 0.25,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const panes = sendOnce(await geometryOf(clear, { position: 3, normal: 3, color: 4, aYear: 1, aTop: 1 }))
    scene.add(still(new THREE.Mesh(panes, sinking(glass, uniforms))))
  }

  const strips = sendOnce(await geometryOf(shade, { position: 3, alpha: 1, aYear: 1 })),
    shadeMesh = new THREE.Mesh(strips, shadeMaterial(uniforms))
  shadeMesh.renderOrder = -4
  shadeMesh.frustumCulled = false
  scene.add(fixed(shadeMesh))

  await breathe()
  drawDoors(herds, placeDoors(buildings, world, land), uniforms)
  for (const b of buildings) {
    if (!/Clock Tower/.test(b.name)) continue
    b.extras = clockTower(b)
    scene.add(b.extras)
  }
  return solid
}

// Every surveyed surface as triangles, in the order they lie on top of each other.
export function surfaces(world, campus, buildings, paved = []) {
  const project = projector(world)
  const cut = list => {
    const out = []
    for (const rings of list) {
      const [outer, ...holes] = rings.map(pairs).filter(r => r.length > 2)
      if (!outer) continue
      const all = [outer, ...holes].flat()
      for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) for (const i of f) out.push([all[i].x, all[i].y])
    }
    return out
  }
  const of = (list, ...kinds) => cut(list.filter(x => kinds.includes(x[0])).map(x => x.slice(1)))
  const wood = campus.forest.features
    .flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates))
    .map(poly => poly.map(r => r.flatMap(corner => project(...corner))))
  return [
    ['bed', cut(wood)],
    ['gravel', cut(buildings.flatMap(b => b.polys.map(poly => poly.map(r => r.flatMap(v => [v.x, v.y])))))],
    // Paving under the floors that reach out.
    [
      'path',
      cut(buildings.filter(b => b.base).flatMap(b => b.polys.map(poly => poly.map(r => r.flatMap(v => [v.x, v.y]))))),
    ],
    ['road', of(world.hard, 'road')],
    ['path', of(world.hard, 'path', 'concrete')],
    ['paver', paved],
    ['gravel', of(world.hard, 'gravel')],
    ['bed', of(world.soft, 'bed', 'wild').concat(of(world.pools, 'planted'))],
    ['lawn', of(world.soft, 'lawn')],
    ['water', of(world.pools, 'water')],
  ]
}

export function closest(w, x, z) {
  const dx = w.b.x - w.a.x,
    dz = w.b.y - w.a.y
  const t = Math.max(0, Math.min(1, ((x - w.a.x) * dx + (z - w.a.y) * dz) / (w.len * w.len)))
  const cx = w.a.x + dx * t,
    cz = w.a.y + dz * t
  return { x: cx, z: cz, t, d: Math.hypot(x - cx, z - cz) }
}
// Where a surveyed door goes: into the nearest wall long enough to hold one, and clear of its ends. Null if none is in reach.
export function doorSpot(walls, x, z, reach = 6) {
  let wall = null,
    along = 0
  for (const w of walls) {
    const { d, t } = closest(w, x, z)
    if (d >= reach || w.len <= 1.6) continue
    reach = d
    wall = w
    along = t
  }
  if (!wall) return null
  const { a, b, len, nx, nz } = wall,
    half = Math.min(1.2, len / 2) / len,
    t = Math.min(1 - half, Math.max(half, along))
  return { x: a.x + (b.x - a.x) * t, z: a.y + (b.y - a.y) * t, nx, nz, wall }
}
// The buildings whose outline could cover this spot, from a grid of 32 m squares. Asking all 900 each time was slow.
const grids = new WeakMap()
export function buildingsNear(buildings, x, z) {
  let grid = grids.get(buildings)
  if (!grid) {
    grids.set(buildings, (grid = new Map()))
    for (const b of buildings) eachSquare(b.box, 32, (i, j) => addTo(grid, i * 4096 + j, b))
  }
  return grid.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) ?? NONE
}
const NONE = []
export function inside(b, x, z) {
  return (b.base ?? b.polys).some(rings => inShape(rings, x, z))
}

/* ---------- Finding walls near you ---------- */
// Both move pos, if it is too close.
function offWall(pos, radius, wall) {
  const near = closest(wall, pos.x, pos.z)
  if (near.d >= radius) return
  const side = (pos.x - near.x) * wall.nx + (pos.z - near.z) * wall.nz
  if (side <= -0.6) return
  const k = radius - (side >= 0 ? near.d : -near.d)
  pos.x += wall.nx * k
  pos.z += wall.nz * k
}
function offTrunk(pos, radius, [x, z, r, top]) {
  const solid = solidTo(top, pos.y),
    dx = pos.x - x,
    dz = pos.z - z,
    d = Math.hypot(dx, dz) || 0.001,
    deep = (r + radius * 0.6) * solid - d,
    // Dropping off the edge of something, you are eased out from it and not thrown.
    k = solid < 1 ? Math.min(deep, 0.03) : deep
  if (k <= 0) return
  pos.x += (dx / d) * k
  pos.z += (dz / d) * k
}
export class Walls {
  constructor(buildings, trees) {
    this.cells = new Map()
    this.size = 12
    this.tops = new Tops()
    for (const b of buildings) for (const w of b.solid) this.addWall(w, b)
    // A hand-built building's posts stand from the year it was built.
    for (const { hand, year } of buildings)
      for (const [u, v, r] of hand?.posts ?? []) this.block(...hand.place(u, v), r, undefined, year)
    for (const b of buildings) if (b.indoors) furnish(this, b)
    for (const [x, z, h] of trees)
      this.cell(Math.floor(x / 12), Math.floor(z / 12)).trunks.push([x, z, Math.min(0.55, 0.12 + (h || 8) * 0.014)])
  }
  addWall(w, b) {
    const box = [Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x), Math.min(w.a.y, w.b.y), Math.max(w.a.y, w.b.y)]
    eachSquare(box, 12, (i, j) => {
      const cell = this.cell(i, j)
      cell.walls.push({ w, b })
      if (b.indoors) cell.indoors = b
    })
  }
  // Posts, benches and hedges stop you too. If it has a top (its height, like land.at gives), you can jump up there.
  // One with a year is not there before it.
  block(x, z, r, top, year) {
    const trunk = top === undefined && year === undefined ? [x, z, r] : [x, z, r, top]
    if (year !== undefined) trunk.push(year)
    this.cell(Math.floor(x / 12), Math.floor(z / 12)).trunks.push(trunk)
  }
  cell(i, j) {
    const k = `${i},${j}`
    if (!this.cells.has(k)) this.cells.set(k, { walls: [], trunks: [] })
    return this.cells.get(k)
  }
  *near(x, z, r) {
    for (let i = Math.floor((x - r) / 12); i <= Math.floor((x + r) / 12); i++)
      for (let j = Math.floor((z - r) / 12); j <= Math.floor((z + r) / 12); j++) {
        const c = this.cells.get(`${i},${j}`)
        if (c) yield c
      }
  }
  // Slide along walls and trunks instead of stopping dead.
  push(pos, radius, year) {
    for (let pass = 0; pass < 3; pass++)
      for (const cell of this.near(pos.x, pos.z, 1)) {
        if (cell.indoors?.year <= year) cell.indoors.indoors.push(pos, radius)
        for (const { w, b } of cell.walls) if (b.year <= year && !w.block) offWall(pos, radius, w)
        for (const trunk of cell.trunks) if (!(trunk[4] > year)) offTrunk(pos, radius, trunk)
      }
  }
  // Is any building standing here? Only looks at buildings with a corner nearby.
  within(x, z, buildings, year) {
    return buildingsNear(buildings, x, z).some(
      b =>
        b.year <= year &&
        x > b.box[0] &&
        x < b.box[1] &&
        z > b.box[2] &&
        z < b.box[3] &&
        (b.indoors ? b.indoors.shut(x, z) : inside(b, x, z) && !b.gates?.some(g => through(g, x, z))),
    )
  }
  // One small step. If two buildings touching each other would squeeze you through, you stay put.
  step(pos, dx, dz, radius, buildings, year) {
    const { x, z } = pos
    pos.x += dx
    pos.z += dz
    this.push(pos, radius, year)
    if (this.within(pos.x, pos.z, buildings, year)) {
      pos.x = x
      pos.z = z
    }
  }
  // Stand someone in the nearest open spot if a building is around them.
  eject(pos, buildings, year) {
    if (!this.within(pos.x, pos.z, buildings, year)) return
    for (let r = 1.5; r < 250; r += 1.5)
      for (let k = 0; k < 24; k++) {
        const x = pos.x + Math.cos((k * Math.PI) / 12) * r,
          z = pos.z + Math.sin((k * Math.PI) / 12) * r
        if (
          !this.within(x, z, buildings, year) &&
          !this.within(x + 0.5, z, buildings, year) &&
          !this.within(x - 0.5, z, buildings, year) &&
          !this.within(x, z + 0.5, buildings, year) &&
          !this.within(x, z - 0.5, buildings, year)
        ) {
          pos.x = x
          pos.z = z
          return
        }
      }
  }
  // The first wall you are looking at, within reach.
  look(x, z, dx, dz, reach, year) {
    let best = null
    const seen = new Set()
    for (const c of this.near(x, z, reach))
      for (const { w, b } of c.walls) {
        if (seen.has(w) || b.year > year || dx * w.nx + dz * w.nz >= 0) continue
        seen.add(w)
        const ex = w.b.x - w.a.x,
          ez = w.b.y - w.a.y,
          det = dx * -ez + dz * ex
        if (Math.abs(det) < 1e-6) continue
        const t = ((w.a.x - x) * -ez + (w.a.y - z) * ex) / det,
          s = (dx * (w.a.y - z) - dz * (w.a.x - x)) / det
        if (t > 0 && t < (best?.t ?? reach) && s >= 0 && s <= 1) best = { t, w, b, x: x + dx * t, z: z + dz * t }
      }
    return best
  }
}
