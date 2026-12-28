import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { closest, inside, level, Walls } from '../public/walk/buildings/campus.js'
import { HANDBUILT } from '../public/walk/buildings/handbuilt.js'
import { Kit } from '../public/walk/buildings/kit.js'
import * as campus from './helpers/campus.mjs'

const world = campus.read('ubcv.world'),
  buildings = campus.buildings(),
  land = campus.land(),
  walls = new Walls(buildings, []),
  houses = Object.keys(HANDBUILT).map(id => buildings.find(b => b.id === id))

test('every hand-built building is one on the map, and its ground floor is inside its outline', () => {
  for (const b of houses) {
    assert.ok(b, 'there is no such building')
    if (b.hand.rest) {
      // Partly by hand: the scan still draws most of it.
      const kept = b.parts.filter(b.hand.rest)
      assert.equal(b.parts.length - kept.length, 1, b.name)
      continue
    }
    for (const [ring] of b.base)
      for (const v of ring) {
        const near = Math.min(...b.polys[0].map((r, i) => (i ? 9 : edge(r, v))))
        assert.ok(inside({ polys: b.polys }, v.x, v.y) || near < 0.6, `${b.name}: ${v.x}, ${v.y} is outside`)
      }
  }
})
function edge(ring, v) {
  return Math.min(
    ...ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length]
      return closest({ a, b, len: a.distanceTo(b) }, v.x, v.y).d
    }),
  )
}

test('what they are made of is all real numbers, near the building, and small enough to draw', () => {
  for (const b of houses) {
    const list = () => new Proxy({}, { get: (t, k) => (t[k] ??= []) }),
      [wall, roof, shade, glass] = [list(), list(), list(), list()]
    b.hand.build(new Kit({ wall, roof, shade, glass, land, b, place: b.hand.place }))
    let triangles = 0
    for (const part of [wall, roof, shade, glass]) {
      for (const [name, a] of Object.entries(part))
        assert.ok(
          a.every(v => Number.isFinite(v)),
          `${b.name} ${name}`,
        )
      const p = part.position
      triangles += p.length / 9
      for (let i = 0; i < p.length; i += 3) {
        assert.ok(p[i] > b.box[0] - 6 && p[i] < b.box[1] + 6, `${b.name} x ${p[i]}`)
        assert.ok(p[i + 2] > b.box[2] - 6 && p[i + 2] < b.box[3] + 6, `${b.name} z ${p[i + 2]}`)
        assert.ok(p[i + 1] > b.low - 6 && p[i + 1] < b.floor + b.height + 3, `${b.name} height ${p[i + 1]}`)
      }
    }
    assert.ok(triangles < 14000, `${b.name} has ${triangles} triangles`)
  }
})

test('their real doors are beside a ground-floor wall', () => {
  for (const b of houses) {
    const doors = world.doors.filter(d => d[3] === b.id)
    assert.ok(doors.some(d => d[2]))
    for (const [x, z] of doors) assert.ok(Math.min(...b.walls.map(w => closest(w, x, z).d)) < 8, `${b.name} ${x}, ${z}`)
  }
})

test('you can walk under the Nest where its upper floors reach out, but not through its columns', () => {
  const nest = HANDBUILT.VBL10407,
    spot = (u, v) => {
      const [x, z] = nest.place(u, v)
      return { x, z }
    },
    b = houses.find(b => b.id === 'VBL10407')
  // From University Boulevard, past the leaning column, to the glass by the doors.
  const pos = spot(125, 5),
    to = spot(99, 5),
    [dx, dz] = [(to.x - pos.x) / 130, (to.z - pos.z) / 130]
  for (let i = 0; i < 130; i++) walls.step(pos, dx, dz, 0.38, buildings, 2026)
  assert.ok(inside({ polys: b.polys }, pos.x, pos.z), 'stopped at the edge of the floors above')
  assert.ok(Math.hypot(pos.x - to.x, pos.z - to.z) < 0.5)
  for (const [u, v, r] of nest.posts) {
    const p = spot(u, v)
    walls.push(p, 0.38, 2026)
    p.x += 0.01
    walls.push(p, 0.38, 2026)
    const [x, z] = nest.place(u, v)
    assert.ok(Math.hypot(p.x - x, p.z - z) >= r * 0.9 || inside(b, x, z), `stood inside the column at ${u}, ${v}`)
  }
})

test('a small torn piece on a flat roof is laid level, and a real slope is left alone', () => {
  const piece = (a, c, rings, size) => ({ a, b: 0, c, rings, size, tilt: Math.abs(a), at: x => a * x + c }),
    // A comb: 14 corners, and a long way round for its size.
    comb = [
      ...[
        [0, 0],
        [9, 0],
        [9, 5],
        [8, 5],
        [8, 1],
        [6, 1],
        [6, 5],
      ],
      ...[
        [5, 5],
        [5, 1],
        [3, 1],
        [3, 5],
        [2, 5],
        [2, 1],
        [0, 1],
      ],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    square = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ].map(([x, y]) => new THREE.Vector2(x, y))
  const parts = [piece(0, 10, [square], 900), piece(0.5, 9, [comb], 21), piece(0.5, 9, [square], 16)]
  level(parts)
  assert.equal(parts[1].tilt, 0)
  assert.ok(parts[1].top > 9 && parts[1].top < 13.5)
  assert.equal(parts[2].tilt, 0.5)
})
