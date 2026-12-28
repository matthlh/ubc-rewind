import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOME } from '../public/walk/play/carry-logic.js'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { known, line } from '../public/walk/art/letters.js'
import * as P from '../public/walk/art/plaza-logic.js'
import { land, read } from './helpers/campus.mjs'

const world = read('ubcv.world'),
  ground = land()
const inside = (ring, x, z) => {
  let hit = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
    if (
      ring[i + 1] > z !== ring[j + 1] > z &&
      x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]
    )
      hit = !hit
  return hit
}

test('the plan turns there and back', () => {
  for (const [x, z] of [
    [0, 0],
    [100, 13.5],
    [-40, 90],
  ]) {
    // prettier-ignore
    const [a, b] = P.out(...P.plan(x, z))
    assert.ok(Math.hypot(a - x, b - z) < 1e-9)
  }
})

test('the fountain’s water fills the pool UBC surveyed, and nothing in it pokes out', () => {
  const ring = world.pools.find(([, r]) => inside(r, P.MIDDLE.x, P.MIDDLE.z))[1]
  for (let i = 0; i < ring.length; i += 2)
    assert.ok(Math.abs(Math.hypot(...P.plan(ring[i], ring[i + 1])) - P.POOL) < 0.35)
  for (const j of P.JETS) {
    assert.ok(Math.hypot(j.right, j.down) < P.POOL - 1)
    assert.ok(Math.hypot(j.right - P.RING.right, j.down - P.RING.down) > P.RING.r, 'no jet stands in the ring')
  }
  const { wide } = line(P.NAME.text),
    half = (wide * P.NAME.high) / P.NAME.r / 2
  assert.ok(P.NAME.middle - half > P.GAP[0] && P.NAME.middle + half < P.GAP[1], 'the name fits behind the bare edge')
  assert.ok(known(P.NAME.text) && known('MARTHA PIPER PLAZA'))
})

test('you can stand on the fountain’s seat and in its water, and it stops you all the way round', () => {
  assert.equal(P.rimAt(...P.around(9.8, Math.PI)), P.SEAT)
  assert.equal(P.rimAt(...P.around(3, 1)), P.WADE)
  assert.equal(P.rimAt(...P.around(10, 1)), 0, 'a way through behind the letters')
  assert.equal(P.rimAt(...P.around(11.2, 1)), P.BENCH.high)
  assert.equal(P.rimAt(...P.around(15, 1)), 0)
  const posts = P.rimPosts()
  for (let a = 0; a < 6.28; a += 0.01)
    assert.ok(posts.some(([x, z, r]) => [9.2, 10.15].some(d => Math.hypot(P.around(d, a)[0] - x, P.around(d, a)[1] - z) < r + 0.1))) // prettier-ignore
})

test('each pool of the terraces is lower than the one before, over the ground, and inside what UBC mapped', () => {
  const level = P.levels((x, z) => ground.at(x, z)),
    basins = world.pools.filter(p => p[0] === 'planted').map(p => p[1])
  let i = 0
  for (const run of P.RUNS)
    run.forEach((s, n) => {
      const y = level[i]
      if (n) assert.ok(y < level[i - 1])
      i++
      for (const r of [s.from + 0.3, s.to - 0.3])
        for (const d of [P.TERRACE.pools + 0.1, P.TERRACE.bank - 0.1]) {
          const [x, z] = P.out(r, d)
          assert.ok(y > ground.at(x, z), 'the ground does not show through')
          assert.ok(
            basins.some(b => inside(b, x, z)),
            'inside the basin',
          )
        }
    })
})

test('the Musqueam post stands among the grasses, not in the water', () => {
  const post = LANDMARKS.find(p => p.model === 'serpentPost'),
    [, down] = P.plan(post.x, post.z)
  assert.ok(down - 0.55 > P.TERRACE.bank && down < P.TERRACE.south)
  assert.ok(!P.inPool(post.x, post.z))
  for (const [kind, ring] of world.pools) if (kind === 'water') assert.ok(!inside(ring, post.x, post.z))
})

test('the E stands on the base UBC surveyed, corner to corner', () => {
  const pad = world.hard.find(([kind, r]) => kind === 'concrete' && r.length === 8 && inside(r, HOME.x, HOME.z))
  assert.ok(pad, 'its middle is on the base')
  for (const k of [0, 1, 2]) {
    // toys.js draws the first corner towards -z before it is turned.
    const a = HOME.turn + Math.PI + k * 2.0944,
      [x, z] = [HOME.x + Math.sin(a) * 1.1, HOME.z + Math.cos(a) * 1.1]
    let near = Infinity
    for (let i = 0; i < 6; i += 2) near = Math.min(near, Math.hypot(pad[1][i] - x, pad[1][i + 1] - z))
    assert.ok(near < 0.35, `corner ${k} is ${near.toFixed(2)} m off`)
  }
})
