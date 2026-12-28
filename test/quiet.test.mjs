import test from 'node:test'
import assert from 'node:assert/strict'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { KEEP, quiet, room, WORKS } from '../public/walk/art/quiet.js'
import { buildings, read } from './helpers/campus.mjs'
import { ITEMS } from '../public/walk/play/items-logic.js'
import { ROUNDS } from '../public/walk/play/security.js'
import { HOME, passes, stands, WIDE } from '../public/walk/play/carry-logic.js'
import { pack, refuse, unpack } from '../public/walk/play/marker-logic.js'

const spots = read('ubcv.spots'),
  world = read('ubcv.world'),
  project = (lng, lat) => [(lng - world.origin[0]) * world.scale[0], (world.origin[1] - lat) * world.scale[1]],
  works = [
    ...LANDMARKS.filter(l => l.nation).map(l => [l.x, l.z, l.name]),
    ...spots.leaveAloneAt.map(at => [...project(...at), 'a place on the leaveAloneAt list']),
  ]

test('the quiet list has every Indigenous work and every place boards stay away from', () => {
  assert.equal(KEEP, 25)
  assert.ok(works.length > 30)
  for (const [x, z, name] of works)
    assert.ok(
      WORKS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.5),
      `${name} at ${x}, ${z} is missing from quiet.js`,
    )
})

test('the quiet circles cover every building on the leaveAlone list, and 15 m around it', () => {
  const byId = new Map(buildings().map(b => [b.id, b]))
  for (const id of spots.leaveAlone)
    for (const w of byId.get(id).walls)
      for (const { x, y: z } of [w.a, w.b]) assert.ok(room(x, z) < -15, `${byId.get(id).name} at ${x}, ${z}`)
})

test('nobody can draw on or within 25 m of an Indigenous work, on the ground or a wall', () => {
  for (const [x, z, name] of works)
    for (let i = 0; i < 12; i++)
      for (const r of [0, 8, 24.5]) {
        const [a, b] = [x + Math.sin(i / 2) * r, z + Math.cos(i / 2) * r],
          at = d => ({ x: a + d, y: 90, z: b })
        assert.ok(quiet(a, b), name)
        for (const wall of [null, 1.2])
          assert.equal(refuse(unpack(pack(0, wall, [at(0), at(0.1), at(0.2)])), a, b), 'quiet', name)
      }
  // Reaching in from outside does not work either, and well outside is fine.
  const p = { x: 128, y: 95, z: 370 }
  assert.equal(refuse(unpack(pack(0, null, [p, p, p])), 128, 370), '')
})

test('the E cannot be carried into a quiet area or put down in one', () => {
  for (const [x, z, name] of works)
    for (const r of [0, 12, 25, 26]) {
      assert.ok(!passes(x + r, z), name)
      assert.ok(!stands(x + r, z, null), name)
    }
  assert.ok(room(HOME.x, HOME.z) > WIDE)
})

test('nothing to pick up, and no guard, is ever in a quiet area', () => {
  for (const [kind, x, z] of ITEMS) assert.ok(room(x, z) > 2, `${kind} at ${x}, ${z}`)
  for (const round of ROUNDS)
    for (let i = 1; i < round.length; i++)
      for (let k = 0; k <= 1; k += 0.05) {
        const [x, z] = [0, 1].map(j => round[i - 1][j] + (round[i][j] - round[i - 1][j]) * k)
        assert.ok(room(x, z) > 0, `a guard at ${x}, ${z}`)
      }
})
