import assert from 'node:assert/strict'
import test from 'node:test'
import { EDGE, onMap, room, turnBack } from '../public/walk/ground/edge-logic.js'
import { campus, walker } from './helpers/feet.mjs'

const world = campus(),
  { land, walls, buildings } = world

test('campus, the stadium, Wesbrook Village, the farm and the beach are all on the map', () => {
  for (const [name, x, z] of [
    ['Main Mall', -60, -60],
    ['stadium', 640, 900],
    ['Wesbrook Village', 1200, 1150],
    ['UBC Farm', 900, 1650],
    ['Tower Beach', -297, -930],
    ['Trail 6 beach', -690, 380],
    ['Trail 7 beach', 40, 1560],
  ])
    assert.ok(onMap(x, z), name)
  assert.ok(!onMap(2000, 500) && !onMap(0, -1250) && !onMap(-1200, 200))
})

test('the edge only ever takes away the part of your speed that points out', () => {
  for (let i = 0; i < EDGE.length; i++) {
    const [x, z] = EDGE[i],
      { ox, oz } = room(x + 1, z + 1),
      inward = { vx: -ox * 5, vz: -oz * 5 },
      along = { vx: -oz * 5, vz: ox * 5 }
    turnBack(x + 1, z + 1, inward)
    turnBack(x + 1, z + 1, along)
    assert.ok(Math.hypot(inward.vx + ox * 5, inward.vz + oz * 5) < 1e-9)
    assert.ok(Math.hypot(along.vx + oz * 5, along.vz - ox * 5) < 1e-9)
  }
})

test('nobody gets past the edge, on foot or on a bike, and everybody can come back', () => {
  const stuck = []
  let tried = 0
  for (let i = 0; i < EDGE.length; i++) {
    const [ax, az] = EDGE[i],
      [bx, bz] = EDGE[(i + 1) % EDGE.length],
      long = Math.hypot(bx - ax, bz - az)
    for (let d = 20; d < long; d += 60) {
      const ex = ax + ((bx - ax) * d) / long,
        ez = az + ((bz - az) * d) / long
      const [nx, nz] = [(bz - az) / long, -(bx - ax) / long],
        x = ex - nx * 30,
        z = ez - nz * 30
      if (!onMap(x, z) || land.at(x, z) < 0.9 || walls.within(x, z, buildings, 2026)) continue
      tried++
      for (const speed of [6, 12]) {
        const me = walker(world, x, z)
        for (let t = 0; t < 8; t += 1 / 30) me.go(nx * speed, nz * speed)
        assert.ok(room(me.pos.x, me.pos.z).d > -0.5, `out at ${me.pos.x | 0}, ${me.pos.z | 0}`)
        assert.ok(Number.isFinite(land.at(me.pos.x, me.pos.z)))
        // Any way back in will do: trees may be in the first one.
        const from = me.pos.clone()
        let best = 0
        for (let a = -1.2; a <= 1.2; a += 0.4) {
          me.pos.copy(from)
          for (let t = 0; t < 1.5; t += 1 / 30)
            me.go((-nx * Math.cos(a) - nz * Math.sin(a)) * 5, (-nz * Math.cos(a) + nx * Math.sin(a)) * 5)
          best = Math.max(best, me.pos.distanceTo(from))
        }
        if (best < 3) stuck.push([from.x | 0, from.z | 0])
      }
    }
  }
  assert.ok(tried > 60, `${tried} places tried`)
  assert.deepEqual(stuck, [])
})
