import assert from 'node:assert/strict'
import test from 'node:test'
import { inside } from '../public/walk/buildings/campus.js'
import { arrived, bearing, distance, reachable, sayFar, toEdge } from '../public/walk/screen/waypoint-logic.js'
import { buildings } from './helpers/campus.mjs'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('distance and bearing are the way you would walk and face', () => {
  const me = { x: 10, z: 10 }
  near(distance(me, { x: 13, z: 14 }), 5)
  for (const to of [
    { x: 10, z: -90 },
    { x: 60, z: 10 },
    { x: -20, z: 55 },
  ]) {
    const yaw = bearing(me, to),
      far = distance(me, to)
    // Walking forward goes by (-sin, -cos) of your yaw.
    near(me.x - Math.sin(yaw) * far, to.x)
    near(me.z - Math.cos(yaw) * far, to.z)
  }
})

test('you are there within 15 m', () => {
  assert.ok(arrived({ x: 0, z: 0 }, { x: 0, z: 14.9 }))
  assert.ok(!arrived({ x: 0, z: 0 }, { x: 11, z: 11 }))
})

test('distances are said in round steps', () => {
  assert.deepEqual([1, 17, 98, 324, 994, 996, 1840].map(sayFar), [
    ...['5 m', '15 m', '100 m', '320 m', '990 m', '1.0 km', '1.8 km'],
  ])
})

test('a spot inside a building moves to just outside it, and any other stays', () => {
  const all = buildings(),
    nest = all.find(b => b.id === 'VBL10407'),
    [x0, x1, z0, z1] = nest.box,
    to = reachable({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, all)
  assert.ok(!inside(nest, to.x, to.z))
  assert.ok(to.x > x0 - 5 && to.x < x1 + 5 && to.z > z0 - 5 && to.z < z1 + 5)
  assert.deepEqual(reachable({ x: 133, z: 365 }, all), { x: 133, z: 365 })
  // A main door wins over the walls.
  const b = {
    doors: [
      { x: 0, z: 0 },
      { x: 5, z: 5, nx: 0, nz: 1, main: true },
    ],
    walls: [],
    box: [0, 9, 0, 9],
  }
  b.polys = b.base = [
    [
      [0, 0],
      [9, 0],
      [9, 9],
      [0, 9],
    ].map(([x, y]) => ({ x, y })),
  ].map(r => [r])
  assert.deepEqual(reachable({ x: 4, z: 4 }, [b]), { x: 5, z: 7 })
})

test('the arrow sits on the rim of the round map, toward the place', () => {
  const you = [100, 120]
  for (const to of [
    [500, 120],
    [100, -300],
    [-200, 700],
  ]) {
    const [x, y] = toEdge(you, to, 100, 100, 80)
    near(Math.hypot(x - 100, y - 100), 80)
    near((x - you[0]) * (to[1] - you[1]), (y - you[1]) * (to[0] - you[0]))
    assert.ok((x - you[0]) * (to[0] - you[0]) + (y - you[1]) * (to[1] - you[1]) > 0)
  }
})
