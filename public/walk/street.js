// The small things: lamps, benches, bike racks, stairs, hedges, fences, painted roads, signs and planting.
// Positions are real, from OpenStreetMap (scripts/build-street.mjs) and UBC's survey. Which shrub grows where is a guess.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { dressBeach } from './beach.js'
import { breathe } from './breathe.js'
import { buildingsNear, inside } from './campus.js'
import { still } from './herd.js'
import { chunks } from './land.js'
import { mask } from './mask.js'
import { rimAt } from './plaza-logic.js'

const pairs = flat => {
  const out = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]])
  return out
}
const rand = n => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}
// Is this spot on one of these shapes, [kind, outer ring, ...holes]? Their edges are kept in strips 16 m tall, so only
// the few level with the spot are looked at.
const STRIP = 16
function finder(shapes) {
  const strips = new Map()
  for (const [, ...rings] of shapes) {
    const mine = new Map()
    for (const r of rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const [x0, z0, x1, z1] = [r[i], r[i + 1], r[j], r[j + 1]]
        if (z0 === z1) continue
        for (let k = Math.floor(Math.min(z0, z1) / STRIP); k <= Math.floor(Math.max(z0, z1) / STRIP); k++) {
          if (!mine.has(k)) mine.set(k, [])
          mine.get(k).push(x0, z0, x1, z1)
        }
      }
    for (const [k, edges] of mine) {
      if (!strips.has(k)) strips.set(k, [])
      strips.get(k).push(edges)
    }
  }
  // Count the edges to the right of the spot: an odd number means inside.
  const crosses = (e, x, z) => {
    let hit = false
    for (let i = 0; i < e.length; i += 4)
      if (e[i + 1] > z !== e[i + 3] > z && x < ((e[i + 2] - e[i]) * (z - e[i + 1])) / (e[i + 3] - e[i + 1]) + e[i])
        hit = !hit
    return hit
  }
  return (x, z) => strips.get(Math.floor(z / STRIP))?.some(e => crosses(e, x, z)) ?? false
}

// Paving stones: strips along the paths that have them, for the ground painter.
export function pavers(world, street) {
  const out = [],
    road = finder(world.hard.filter(h => h[0] === 'road'))
  for (const [width, ...flat] of street?.pavers ?? []) {
    const l = pairs(flat)
    if (!width) {
      const ring = l.map(p => new THREE.Vector2(...p))
      if (ring.length > 3) {
        ring.pop()
        for (const f of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of f) out.push([ring[i].x, ring[i].y])
      }
      continue
    }
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.1 || road((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue
      const h = width / 2,
        dx = ((b[0] - a[0]) / len) * h,
        dz = ((b[1] - a[1]) / len) * h
      const q = [
        [a[0] - dx - dz, a[1] - dz + dx],
        [b[0] + dx - dz, b[1] + dz + dx],
        [b[0] + dx + dz, b[1] + dz - dx],
        [a[0] - dx + dz, a[1] - dz - dx],
      ]
      out.push(q[0], q[1], q[2], q[0], q[2], q[3])
    }
  }
  return out
}

/* ---------- Shapes ---------- */
const painted = (g, colour) => {
  const c = new THREE.Color(colour),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g.index ? g.toNonIndexed() : g
}
const box = (w, h, d, x, y, z, colour) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour)
const tube = (r0, r1, h, x, y, z, colour, sides = 8) =>
  painted(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), colour)
const DARK = 0x1d2023,
  WOOD = 0x7a5a3c,
  STEEL = 0x9aa0a4
// How high the seat of a bench and the lid of a bin are.
const BENCH = 0.48,
  BIN = 1.01
const SHAPES = {
  lamp: () => [
    tube(0.12, 0.1, 0.5, 0, 0, 0, DARK),
    tube(0.06, 0.045, 3.7, 0, 0.5, 0, DARK),
    tube(0.1, 0.13, 0.12, 0, 4.16, 0, DARK),
    painted(new THREE.SphereGeometry(0.23, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.36).translate(0, 4.46, 0), DARK),
  ],
  globe: () => [painted(new THREE.SphereGeometry(0.215, 14, 10).translate(0, 4.45, 0), 0xffffff)],
  bench: () => [
    ...[-0.17, -0.02, 0.13].map(z => box(1.8, 0.045, 0.13, 0, 0.45, z, WOOD)),
    ...[0.62, 0.78].map((y, i) => box(1.8, 0.12, 0.035, 0, y, -0.26 - i * 0.04, WOOD)),
    ...[-0.72, 0.72].flatMap(x => [
      box(0.05, 0.45, 0.42, x, 0.22, 0, DARK),
      box(0.05, 0.5, 0.05, x, 0.66, -0.29, DARK),
      box(0.05, 0.04, 0.4, x, 0.64, -0.06, DARK),
    ]),
  ],
  stool: () => [
    box(1.9, 0.09, 0.46, 0, 0.44, 0, WOOD),
    box(0.3, 0.4, 0.4, -0.6, 0.2, 0, 0x8d8a84),
    box(0.3, 0.4, 0.4, 0.6, 0.2, 0, 0x8d8a84),
  ],
  rack: () => [
    painted(new THREE.TorusGeometry(0.3, 0.025, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 0.55, 0), STEEL),
    tube(0.025, 0.025, 0.55, 0, 0, 0.3, STEEL, 6),
    tube(0.025, 0.025, 0.55, 0, 0, -0.3, STEEL, 6),
  ],
  bin: () => [tube(0.27, 0.27, 0.85, 0, 0, 0, 0x2c3134, 14), tube(0.29, 0.2, 0.16, 0, 0.85, 0, 0x15181a, 14)],
  stop: () => [
    tube(0.035, 0.035, 2.7, 0, 0, 0, STEEL, 6),
    box(0.46, 0.6, 0.03, 0, 2.5, 0.04, 0x1c4fa0),
    box(0.46, 0.16, 0.032, 0, 2.72, 0.042, 0xf2c230),
  ],
  shelter: () => [
    box(3.6, 0.09, 1.6, 0, 2.4, -0.9, DARK),
    ...[-1.7, 1.7].map(x => box(0.07, 2.4, 0.07, x, 1.2, -1.6, DARK)),
    ...[-1.7, 1.7].map(x => box(0.07, 2.4, 0.07, x, 1.2, -0.25, DARK)),
    box(2, 0.05, 0.4, 0, 0.48, -1.4, WOOD),
  ],
  pane: () => [
    box(3.3, 1.9, 0.02, 0, 1.25, -1.6, 0xffffff),
    box(0.02, 1.9, 1.2, -1.7, 1.25, -0.92, 0xffffff),
    box(0.02, 1.9, 1.2, 1.7, 1.25, -0.92, 0xffffff),
  ],
  pole: () => [
    tube(0.11, 0.05, 17, 0, 0, 0, 0xdadcdc, 10),
    painted(new THREE.SphereGeometry(0.13, 10, 8).translate(0, 17.1, 0), 0xb7a05a),
  ],
  // The same things from further away, where thin round parts can be cruder.
  lampFar: () => [
    tube(0.12, 0.1, 0.5, 0, 0, 0, DARK, 4),
    tube(0.06, 0.045, 3.7, 0, 0.5, 0, DARK, 4),
    painted(new THREE.SphereGeometry(0.23, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.36).translate(0, 4.46, 0), DARK),
  ],
  globeFar: () => [painted(new THREE.SphereGeometry(0.215, 7, 5).translate(0, 4.45, 0), 0xffffff)],
  rackFar: () => [
    painted(new THREE.TorusGeometry(0.3, 0.025, 3, 5, Math.PI).rotateY(Math.PI / 2).translate(0, 0.55, 0), STEEL),
    tube(0.025, 0.025, 0.55, 0, 0, 0.3, STEEL, 3),
    tube(0.025, 0.025, 0.55, 0, 0, -0.3, STEEL, 3),
  ],
  post: () => [box(0.09, 1.75, 0.09, -0.72, 0.87, 0, 0xb9bdc0), box(0.09, 1.75, 0.09, 0.72, 0.87, 0, 0xb9bdc0)],
}
const shape = name => mergeGeometries(SHAPES[name]())

function flag() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 128 }),
    g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 256, 128)
  g.fillStyle = '#c8102e'
  g.fillRect(0, 0, 64, 128)
  g.fillRect(192, 0, 64, 128)
  const half = [
    [0, -50],
    [9, -32],
    [19, -37],
    [14, -10],
    [27, -23],
    [30, -16],
    [44, -19],
    [38, -3],
    [45, 1],
    [21, 21],
    [23, 29],
    [3, 26],
    [3, 50],
  ]
  g.translate(128, 64)
  g.beginPath()
  for (const [x, y] of [...half, ...half.map(([x, y]) => [-x, y]).reverse()]) g.lineTo(x, y)
  g.fill()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

export async function dressStreets({ scene, herds, world, street, land, buildings, walls, uniforms, leaf, phone }) {
  const built = (x, z) =>
    buildingsNear(buildings, x, z).some(
      b => x > b.box[0] && x < b.box[1] && z > b.box[2] && z < b.box[3] && inside(b, x, z),
    )
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0),
    one = new THREE.Vector3(1, 1, 1)
  const plain = (rough, metal = 0) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal })
  const solid = plain(0.6, 0.1)
  // far: a simpler shape and where it takes over.  gone: how far off it is too small to see.
  const put = (geometry, material, spots, { cast = true, far, from = 45, gone = Infinity, extras } = {}) => {
    if (!spots.length) return
    geometry.computeBoundingSphere()
    const { center, radius } = geometry.boundingSphere,
      part = g => [{ geometry: g, material, cast }],
      herd = herds.add({
        room: spots.length,
        extras,
        levels: far
          ? [
              { until: from, parts: part(geometry) },
              { until: gone, parts: part(far) },
            ]
          : [{ until: gone, parts: part(geometry) }],
      }),
      at = new THREE.Vector3()
    spots.forEach(([x, z, r = 0], i) => {
      m.compose(at.set(x, land.at(x, z), z), q.setFromAxisAngle(UP, r), one)
      at.copy(center).applyMatrix4(m)
      herd.set(i, m, at.x, at.y, at.z, radius)
    })
    herd.changed(spots.length)
    return herd
  }
  const clear = list => (list ?? []).filter(p => p && !built(p[0], p[1]))
  const s = street ?? {}
  if (street) {
    const lamps = clear(s.lamps),
      // One is mapped in the middle of the fountain.
      benches = clear(s.benches).filter(([x, z]) => !rimAt(x, z))
    put(shape('lamp'), solid, lamps, { far: shape('lampFar') })
    put(
      shape('globe'),
      new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.25, emissive: 0xfff2d8, emissiveIntensity: 0.12 }),
      lamps,
      { cast: false, far: shape('globeFar') },
    )
    put(
      shape('bench'),
      solid,
      benches.filter(b => b[3]),
    )
    put(
      shape('stool'),
      solid,
      benches.filter(b => !b[3]),
    )
    put(
      shape('rack'),
      plain(0.35, 0.8),
      clear(s.racks).flatMap(([x, z, r, n]) =>
        [...Array(n)].map((_, i) => {
          const d = (i - (n - 1) / 2) * 0.75
          return [x + Math.cos(r) * d, z - Math.sin(r) * d, r]
        }),
      ),
      { far: shape('rackFar'), gone: 350 },
    )
    put(shape('bin'), solid, clear(s.bins))
    const stops = clear(s.stops)
    put(shape('stop'), solid, stops)
    const roofs = stops.filter(p => p[3]).map(([x, z, r]) => [x + Math.cos(r) * 2.6, z - Math.sin(r) * 2.6, r])
    put(shape('shelter'), solid, roofs)
    put(
      shape('pane'),
      new THREE.MeshStandardMaterial({
        color: 0xbfd2d6,
        transparent: true,
        opacity: 0.28,
        roughness: 0.05,
        metalness: 0.2,
        depthWrite: false,
      }),
      roofs,
      { cast: false },
    )
    const poles = clear(s.flags)
    put(shape('pole'), plain(0.4, 0.5), poles)
    if (poles.length) {
      const cloth = new THREE.MeshStandardMaterial({ map: flag(), side: THREE.DoubleSide, roughness: 0.8 })
      cloth.onBeforeCompile = c => {
        c.uniforms.uTime = uniforms.uTime
        c.vertexShader = c.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\ntransformed.z += sin(position.x * 2.6 - uTime * 5.) * .16 * position.x; transformed.y -= position.x * position.x * .035;',
          )
      }
      put(
        new THREE.PlaneGeometry(3.4, 1.7, 14, 4).translate(1.75, 15.9, 0),
        cloth,
        poles.map(p => [p[0], p[1], 0.5]),
      )
    }
    for (const [x, z] of lamps) walls.block(x, z, 0.14)
    for (const [x, z] of poles) walls.block(x, z, 0.16)
    for (const [x, z] of clear(s.bins)) {
      walls.block(x, z, 0.3, land.at(x, z) + BIN)
      walls.tops.add({ x, z, turn: 0, wide: 0.3, long: 0.3, high: BIN })
    }
    for (const [x, z, r] of benches) {
      for (const d of [-0.6, 0, 0.6]) walls.block(x + Math.cos(r) * d, z - Math.sin(r) * d, 0.28, land.at(x, z) + BENCH)
      walls.tops.add({ x, z, turn: r, wide: 0.95, long: 0.3, high: BENCH })
    }
    await breathe()
    scene.add(...solids(s, land, built, walls))
    await breathe()
    scene.add(...paint(s, world, land))
    await breathe()
  }
  if (land.beach) dressBeach({ scene, herds, land, walls })
  await breathe()
  signs({ scene, buildings, land, world, built, put, walls, solid, phone })
  await breathe()
  return planting({ herds, world, land, buildings, leaf, uniforms, phone, hedges: s.hedges ?? [], built, walls })
}

// Scanned treetops sit over the trails below them. Keep every surveyed tree, and move the rest off the stairs.
export function offStairs(trees, surveyed, street) {
  const cells = new Map(),
    key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`
  for (const [wide, , , ...flat] of street?.steps ?? []) {
    const l = pairs(flat)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[1] + ((b[1] - a[1]) * k) / n,
          c = key(x, z)
        if (!cells.has(c)) cells.set(c, [])
        cells.get(c).push([x, z, wide / 2 + 1])
      }
    }
  }
  const on = (x, z) => {
    for (const i of [-4, 0, 4])
      for (const j of [-4, 0, 4])
        for (const [px, pz, r] of cells.get(key(x + i, z + j)) ?? []) if (Math.hypot(px - x, pz - z) < r) return true
  }
  return trees.filter(([x, z], i) => i < surveyed || !on(x, z))
}

// Roads UBC's own map leaves out were still scanned as treetops. The surveyed trees are real, so those stay.
export function offRoads(trees, surveyed, roads) {
  if (!roads.length) return trees
  const on = finder(roads)
  return trees.filter(([x, z], i) => i < surveyed || !on(x, z))
}

/* ---------- Stairs, low walls and fences ---------- */
// Long flights bend with the hill instead of cutting straight through it.
const bend = l =>
  l.flatMap((b, i) => {
    if (!i) return [b]
    const a = l[i - 1],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5))
    return Array.from({ length: n }, (_, k) => [
      a[0] + ((b[0] - a[0]) * (k + 1)) / n,
      a[1] + ((b[1] - a[1]) * (k + 1)) / n,
    ])
  })
function solids(s, land, built, walls) {
  const stone = { position: [], normal: [], color: [] },
    metal = { position: [], normal: [], color: [] }
  // A block with a flat top, turned to run along (dx, dz).
  const block = (to, x, z, dx, dz, long, wide, low, high, c) => {
    const p = (a, b, y) => [
      x + (dx * a * long) / 2 - (dz * b * wide) / 2,
      y,
      z + (dz * a * long) / 2 + (dx * b * wide) / 2,
    ]
    const face = (n, ...v) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        to.position.push(...v[i])
        to.normal.push(...n)
        to.color.push(c, c, c)
      }
    }
    face([0, 1, 0], p(-1, -1, high), p(-1, 1, high), p(1, 1, high), p(1, -1, high))
    face([dx, 0, dz], p(1, -1, low), p(1, -1, high), p(1, 1, high), p(1, 1, low))
    face([-dx, 0, -dz], p(-1, 1, low), p(-1, 1, high), p(-1, -1, high), p(-1, -1, low))
    face([-dz, 0, dx], p(1, 1, low), p(1, 1, high), p(-1, 1, high), p(-1, 1, low))
    face([dz, 0, -dx], p(-1, -1, low), p(-1, -1, high), p(1, -1, high), p(1, -1, low))
  }
  for (const [wide, count, rail, ...flat] of s.steps) {
    const l = count > 1 && flat.length === 4 && count < 40 ? pairs(flat) : bend(pairs(flat))
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.6) continue
      const dx = (b[0] - a[0]) / len,
        dz = (b[1] - a[1]) / len,
        ya = land.at(...a),
        yb = land.at(...b),
        climb = Math.abs(yb - ya)
      if (climb < 0.15 || built((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue
      // beach.js builds the ones down the cliff.
      if (land.deck((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue
      // As many steps as the map counts, or enough that each is a comfortable height.
      const n = Math.max(
        1,
        Math.min(Math.round(len / 0.27), l.length === 2 && count > 1 ? count : Math.round(climb / 0.16)),
      )
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n,
          x = a[0] + (b[0] - a[0]) * t,
          z = a[1] + (b[1] - a[1]) * t,
          slope = ya + (yb - ya) * ((k + (yb > ya ? 1 : 0)) / n)
        // Lift the step over ground that is higher on one side, within reason.
        const side = Math.max(...[-1, 1].map(o => land.at(x - (dz * o * wide) / 2, z + (dx * o * wide) / 2))) + 0.02,
          level = Math.max(slope, Math.min(side, slope + 0.35))
        block(
          stone,
          x,
          z,
          dx,
          dz,
          len / n + 0.01,
          wide,
          Math.min(land.at(x, z), level) - 0.5,
          Math.max(level, land.at(x, z) + 0.015),
          0.9 + rand(x + z) * 0.1,
        )
      }
      if (rail)
        for (const side of [-1, 1]) {
          const ox = -dz * side * (wide / 2 - 0.08),
            oz = dx * side * (wide / 2 - 0.08),
            posts = Math.max(2, Math.ceil(len / 1.8) + 1)
          for (let k = 0; k < posts; k++) {
            const t = k / (posts - 1),
              x = a[0] + (b[0] - a[0]) * t + ox,
              z = a[1] + (b[1] - a[1]) * t + oz,
              y = land.at(x, z)
            block(metal, x, z, dx, dz, 0.045, 0.045, y - 0.1, y + 0.95, 0.3)
          }
          for (let k = 0; k < posts - 1; k++)
            beam(metal, a, b, ox, oz, k / (posts - 1), (k + 1) / (posts - 1), 0.95, land)
        }
    }
  }
  const along = (list, wide, dig, visit) => {
    for (const [high, ...flat] of list) {
      const l = pairs(flat)
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]],
          len = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (len < 0.05 || built((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue
        const top = visit(a, b, len, Math.min(high, 3))
        for (let k = 0; k <= len; k += 0.5)
          walls.block(a[0] + ((b[0] - a[0]) * k) / len, a[1] + ((b[1] - a[1]) * k) / len, wide, top)
      }
    }
  }
  along(s.walls, 0.15, 0.5, (a, b, len, high) => {
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2,
      y = Math.max(land.at(...a), land.at(...b))
    block(
      stone,
      x,
      z,
      (b[0] - a[0]) / len,
      (b[1] - a[1]) / len,
      len + 0.02,
      0.3,
      Math.min(land.at(...a), land.at(...b)) - 0.5,
      y + high,
      0.86,
    )
    // Low walls are for standing on.
    if (high > 1) return
    const turn = Math.atan2(a[1] - b[1], b[0] - a[0])
    walls.tops.add({ x, z, turn, wide: len / 2 + 0.15, long: 0.25, high: y + high - land.at(x, z) })
    return y + high
  })
  along(s.fences, 0.05, 0, (a, b, len, high) => {
    const y = land.at(...a)
    block(metal, a[0], a[1], (b[0] - a[0]) / len, (b[1] - a[1]) / len, 0.05, 0.05, y - 0.1, y + high, 0.18)
    for (const h of [0.12, high * 0.5, high]) beam(metal, a, b, 0, 0, 0, 1, h, land, 0.18)
  })
  const mesh = (o, material) => {
    const g = new THREE.BufferGeometry()
    for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k], 3))
    return chunks(g, 120).map(part =>
      still(Object.assign(new THREE.Mesh(part, material), { castShadow: true, receiveShadow: true })),
    )
  }
  return [
    ...mesh(
      stone,
      new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x7c7972, roughness: 0.9, side: THREE.DoubleSide }),
    ),
    ...mesh(
      metal,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide }),
    ),
  ]
}
function beam(to, a, b, ox, oz, t0, t1, high, land, c = 0.3) {
  const e = t => {
      const x = a[0] + (b[0] - a[0]) * t + ox,
        z = a[1] + (b[1] - a[1]) * t + oz
      return [x, land.at(x, z) + high, z]
    },
    p = e(t0),
    q = e(t1),
    r = 0.022
  for (const [dx, dy, dz] of [
    [0, r, 0],
    [r, 0, r],
  ])
    for (const v of [
      [p, -1],
      [q, -1],
      [q, 1],
      [p, -1],
      [q, 1],
      [p, 1],
    ]) {
      to.position.push(v[0][0] + dx * v[1], v[0][1] + dy * v[1], v[0][2] + dz * v[1])
      to.normal.push(0, 1, 0)
      to.color.push(c, c, c)
    }
}

/* ---------- Paint on the road ---------- */
function paint(s, world, land) {
  const road = finder(world.hard.filter(h => h[0] === 'road')),
    position = [],
    color = []
  const strip = (ax, az, bx, bz, half, c) => {
    const len = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.ceil(len / 2)),
      nx = (-(bz - az) / len) * half,
      nz = ((bx - ax) / len) * half
    for (let i = 0; i < n; i++) {
      const p = t => [ax + (bx - ax) * t, az + (bz - az) * t],
        a = p(i / n),
        b = p((i + 1) / n),
        v = (q, k) => {
          const x = q[0] + nx * k,
            z = q[1] + nz * k
          return [x, land.at(x, z) + 0.035, z]
        }
      for (const w of [v(a, -1), v(a, 1), v(b, 1), v(a, -1), v(b, 1), v(b, -1)]) {
        position.push(...w)
        color.push(...c)
      }
    }
  }
  const WHITE = [0.62, 0.62, 0.6],
    YELLOW = [0.6, 0.42, 0.07]
  for (const flat of s.zebra) {
    const l = pairs(flat)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / len,
        dz = (b[1] - a[1]) / len
      for (let k = 0.4; k < len - 0.2; k += 1) {
        const x = a[0] + dx * k,
          z = a[1] + dz * k
        if (road(x, z)) strip(x + dz * 1.35, z - dx * 1.35, x - dz * 1.35, z + dx * 1.35, 0.25, WHITE)
      }
    }
  }
  for (const flat of s.lines) {
    const l = pairs(flat)
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / len,
        dz = (b[1] - a[1]) / len
      for (let k = 0; k < len; k += 0.5) {
        const x = a[0] + dx * k,
          z = a[1] + dz * k
        if (road(x, z))
          for (const o of [-1.4, 1.4])
            strip(x - dz * o, z + dx * o, x + dx * 0.5 - dz * o, z + dz * 0.5 + dx * o, 0.1, WHITE)
      }
    }
  }
  const crossings = [...s.zebra, ...s.lines].map(f => [f[0], f[1]])
  for (const flat of s.centre) {
    const l = pairs(flat)
    let run = 0
    for (let i = 1; i < l.length; i++) {
      const [a, b] = [l[i - 1], l[i]],
        len = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (let k = 0; k < len; k += 2, run++) {
        const p = [a[0] + ((b[0] - a[0]) * k) / len, a[1] + ((b[1] - a[1]) * k) / len],
          e = Math.min(len, k + 2),
          q = [a[0] + ((b[0] - a[0]) * e) / len, a[1] + ((b[1] - a[1]) * e) / len]
        if (run % 3 === 2 || !road(p[0], p[1]) || crossings.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < 9))
          continue
        if (e - k > 0.1) strip(p[0], p[1], q[0], q[1], 0.06, YELLOW)
      }
    }
  }
  const g = new THREE.BufferGeometry(),
    up = new Float32Array(position.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -12,
    }),
  )
  Object.assign(mesh, { receiveShadow: true, renderOrder: -3 })
  return [mesh]
}

/* ---------- Blue building signs, like the ones by every main door ---------- */
function signs({ scene, buildings, land, world, built, put, walls, solid, phone }) {
  const road = finder(world.hard.filter(h => h[0] === 'road')),
    spots = []
  for (const b of buildings) {
    if (b.home || b.area < 300 || /Trailer|Shed|Substation|Annex Offices/.test(b.name)) continue
    const d = b.doors.find(d => d.main) ?? b.doors[0]
    if (!d) continue
    const tx = d.nz,
      tz = -d.nx
    for (const [out, side] of [
      [3.4, 3.2],
      [3.4, -3.2],
      [2.2, 4.5],
      [2.2, -4.5],
      [5.5, 3.5],
      [5.5, -3.5],
    ]) {
      const x = d.x + d.nx * out + tx * side,
        z = d.z + d.nz * out + tz * side
      if (built(x, z) || built(x + tx, z + tz) || built(x - tx, z - tz) || road(x, z)) continue
      spots.push([x, z, Math.atan2(d.nx, d.nz), b.name])
      break
    }
  }
  if (!spots.length) return
  const cols = 12,
    rows = Math.ceil(spots.length / cols),
    w = phone ? 170 : 340,
    h = phone ? 110 : 220,
    c = Object.assign(document.createElement('canvas'), { width: cols * w, height: rows * h }),
    g = c.getContext('2d')
  g.fillStyle = '#0c2344'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#fff'
  g.textBaseline = 'top'
  spots.forEach(([, , , name], i) => {
    const x = (i % cols) * w + w * 0.08,
      y = Math.floor(i / cols) * h + h * 0.12
    let size = w * 0.115,
      lines
    const words = name.replace(/\s*\(.*?\)/g, '').split(' ')
    do {
      g.font = `600 ${size}px Hanken`
      lines = ['']
      for (const word of words) {
        const t = `${lines.at(-1)} ${word}`.trim()
        if (g.measureText(t).width > w * 0.85 && lines.at(-1)) lines.push(word)
        else lines[lines.length - 1] = t
      }
    } while ((lines.length > 4 || lines.some(l => g.measureText(l).width > w * 0.85)) && (size *= 0.88) > 6)
    lines.forEach((l, k) => g.fillText(l, x, y + k * size * 1.2))
  })
  const map = new THREE.CanvasTexture(c)
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.5 }),
    cell = new Float32Array(spots.length * 2)
  spots.forEach((_, i) => cell.set([(i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows], i * 2))
  material.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cell;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvMapUv = cell + uv * vec2(${(1 / cols).toFixed(6)}, ${(1 / rows).toFixed(6)});`,
      )
  }
  const panel = mergeGeometries([
    new THREE.PlaneGeometry(1.36, 0.88).translate(0, 1.24, 0.031),
    new THREE.PlaneGeometry(1.36, 0.88).rotateY(Math.PI).translate(0, 1.24, -0.031),
  ])
  put(panel, material, spots, { extras: { cell: 2 } }).data.cell.from.set(cell)
  put(shape('post'), solid, spots)
  for (const [x, z, r] of spots)
    for (const d of [-0.7, 0, 0.7]) walls.block(x + Math.cos(r) * d, z - Math.sin(r) * d, 0.1)
}

/* ---------- Shrubs in the beds UBC surveyed, and hedges ---------- */
function planting({ herds, world, land, buildings, leaf, uniforms, phone, hedges, built, walls }) {
  const beds = world.soft.filter(s => s[0] === 'bed')
  if (!beds.length || !leaf) return { follow() {} }
  // Keep doorways clear.
  const doors = buildings.flatMap(b => b.doors.map(d => [d.x, d.z, 3])),
    bed = mask(
      beds.map(s => s.slice(1)),
      // You can see into the hand-built buildings, and some beds were surveyed before them.
      buildings.flatMap(b => b.base ?? []).map(([ring]) => [ring.flatMap(v => [v.x, v.y])]),
      doors,
    )

  const material = new THREE.MeshStandardMaterial({
    map: leaf,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
  })
  material.onBeforeCompile = s => {
    s.uniforms.uTime = uniforms.uTime
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vH;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvH = position.y; transformed.xz += position.y * .02 * sin(uTime * 1.7 + instanceMatrix[3].x + position.z * 4.);',
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb *= mix(.3, 1.1, smoothstep(0., .8, vH));',
      )
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;',
      )
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(.014); material.specularF90 = .08;',
      )
  }
  const plant = (x, z, wide, tall, tint, r) => ({
    x,
    z,
    y: land.at(x, z) - 0.06,
    wide,
    tall,
    sin: Math.sin(r * 6.28),
    cos: Math.cos(r * 6.28),
    colour: tint.map(v => v * (0.75 + r * 0.45)),
  })
  // Hedges are the same leaves, planted in a tight row.
  const rows = new Map()
  for (const [high, ...flat] of hedges)
    for (const [x, z] of pairs(flat).flatMap((p, i, l) =>
      l[i + 1] ? [p, [(p[0] + l[i + 1][0]) / 2, (p[1] + l[i + 1][1]) / 2]] : [p],
    )) {
      if (built(x, z)) continue
      const k = `${Math.floor(x / 40)},${Math.floor(z / 40)}`
      if (!rows.has(k)) rows.set(k, [])
      rows.get(k).push(plant(x, z, 1.25, Math.min(2.4, high), [0.42, 0.6, 0.36], rand(x * 3 + z)))
      walls.block(x, z, 0.4)
    }
  const reach = phone ? 32 : 78,
    step = phone ? 1.6 : 1.15,
    room = phone ? 700 : 5200,
    depth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: leaf,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    }),
    part = (sprays, size) => [{ geometry: mound(sprays, size), material, depth, cast: !phone }],
    herd = herds.add({
      room,
      extras: { instanceColor: 3 },
      levels: phone ? [{ parts: part(26, 1) }] : [{ until: 30, parts: part(46, 1) }, { parts: part(22, 1.36) }],
    })
  // Neighbours tend to be the same plant, so pick by patch rather than one at a time.
  const PLANTS = [
    [1.25, 1.5, [0.36, 0.46, 0.34]],
    [0.55, 0.95, [0.62, 0.66, 0.4]],
    [0.75, 1.1, [0.44, 0.56, 0.42]],
    [0.95, 1.2, [0.52, 0.55, 0.36]],
    [0.6, 1, [0.9, 0.5, 0.34]],
    [0.42, 1, [0.6, 0.7, 0.5]],
  ]
  // The beds are planted in square tiles, each worked out once and kept while you are near.
  const side = 8,
    tile = side * step
  const sow = (a, b) => {
    const out = []
    for (let i = a * side; i < (a + 1) * side; i++)
      for (let j = b * side; j < (b + 1) * side; j++) {
        const r1 = rand(i * 12.9898 + j * 78.233),
          r2 = (r1 * 97.3) % 1,
          x = (i + r1 * 0.8) * step,
          z = (j + r2 * 0.8) * step
        if (!bed(x, z)) continue
        const patch = rand(Math.floor(x / 7 + 0.3 * Math.sin(z)) * 7.1 + Math.floor(z / 6) * 3.3)
        if (patch > 0.93 || r2 > 0.82) continue // bare soil
        const [tall, wide, tint] = PLANTS[Math.floor(patch * 1.07 * PLANTS.length) % PLANTS.length]
        out.push(plant(x, z, wide * (0.8 + r2 * 0.6), tall * (0.7 + r1 * 0.55), tint, r1))
      }
    return out
  }
  const around = (x, z, size, visit) => {
    for (let i = Math.floor((x - reach) / size); i <= (x + reach) / size; i++)
      for (let j = Math.floor((z - reach) / size); j <= (z + reach) / size; j++) visit(i, j)
  }
  let last = null,
    tiles = new Map()
  return {
    // Replant as you walk. True if anything changed.
    follow(x, z) {
      if (last && Math.hypot(x - last[0], z - last[1]) < 6) return false
      last = [x, z]
      let n = 0
      const add = p => {
        const k = Math.min(1, (reach - Math.hypot(p.x - x, p.z - z)) / 14)
        if (k <= 0 || n >= room) return
        const w = p.wide * k,
          h = p.tall * k
        // A turn about the upright and a stretch, written straight in.
        herd.data.instanceMatrix.from.set(
          [w * p.cos, 0, -w * p.sin, 0, 0, h, 0, 0, w * p.sin, 0, w * p.cos, 0, p.x, p.y, p.z, 1],
          n * 16,
        )
        herd.data.instanceColor.from.set(p.colour, n * 3)
        herd.balls.set([p.x, p.y + h / 2, p.z, w * 0.75 + h * 0.6], n * 4)
        n++
      }
      around(x, z, 40, (i, j) => rows.get(`${i},${j}`)?.forEach(add))
      const next = new Map()
      around(x, z, tile, (i, j) => {
        const k = `${i},${j}`,
          list = tiles.get(k) ?? sow(i, j)
        next.set(k, list)
        list.forEach(add)
      })
      tiles = next
      if (!n && !herd.count) return false
      herd.changed(n)
      return true
    },
  }
}

// A mound of leafy sprays, one unit wide and tall.
function mound(sprays, bigger) {
  const position = [],
    normal = [],
    uv = [],
    index = [],
    a = new THREE.Vector3(),
    t = new THREE.Vector3(),
    w = new THREE.Vector3(),
    n = new THREE.Vector3()
  for (let i = 0; i < sprays; i++) {
    const y = 1 - ((i + 0.5) / sprays) * 1.05,
      r = Math.sqrt(Math.max(0, 1 - y * y)),
      turn = i * 2.39996
    n.set(Math.cos(turn) * r, y, Math.sin(turn) * r).normalize()
    a.copy(n).multiplyScalar(0.3 + 0.1 * rand(i))
    a.y = a.y * 1.5 + 0.28
    t.set(rand(i + 9) - 0.5, rand(i + 19) + 0.2, rand(i + 29) - 0.5)
      .addScaledVector(n, 0.7)
      .normalize()
    w.crossVectors(t, n).normalize()
    const s = (0.27 + 0.1 * rand(i + 50)) * bigger
    for (const [u, k] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      position.push(
        a.x + w.x * u * s + t.x * k * s,
        Math.max(0, a.y + w.y * u * s + t.y * k * s),
        a.z + w.z * u * s + t.z * k * s,
      )
      normal.push(n.x, n.y * 0.8 + 0.35, n.z)
      uv.push((u + 1) / 2, (k + 1) / 2)
    }
    const c = i * 4
    index.push(c, c + 1, c + 2, c, c + 2, c + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g.setIndex(index)
}
