import test from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/buildings/campus.js'
import { Ways } from '../public/walk/play/carry-logic.js'
import { aim, BOARD, bounce, BY_E, follow, hoopAt, POLE, RIM, RING } from '../public/walk/play/hoop-logic.js'
import { Flight, KINDS, throwSpeed } from '../public/walk/play/items-logic.js'
import { clear } from '../public/walk/play/spots.js'
import { buildings, land as campus, read } from './helpers/campus.mjs'

const R = KINDS.basketball.r,
  G = 10,
  h = hoopAt(0, 0, 0, G) // faces +z
function shoot(x, y, z, vx, vy, vz, hoop = h, most = 6) {
  const f = new Flight('basketball', x, y + G, z, vx, vy, vz),
    seen = { baskets: 0, parts: new Set(), path: [] },
    world = {
      ground: () => G,
      block(p, r) {
        const out = bounce(hoop, p, r)
        if (out) seen.parts.add(p.hoop)
        return out
      },
      each(f) {
        if (follow(hoop, f) === 'basket') seen.baskets++
        seen.path.push([f.x, f.y - G, f.z])
      },
    }
  while (!f.still && f.t < most) f.run(1 / 90, world)
  return { f, ...seen }
}

test('a ball dropped through the ring from above is one basket', () => {
  const s = shoot(0, 4.2, 0, 0, 0, 0)
  assert.equal(s.baskets, 1)
  assert.equal(s.parts.size, 0)
  // The net slows it: just under the ring it falls slower than it would without one.
  const fast = shoot(0, 7, 0, 0, 0, 0)
  assert.equal(fast.baskets, 1)
  const i = fast.path.findIndex(p => p[1] < RIM - 0.4)
  assert.ok((fast.path[i - 1][1] - fast.path[i][1]) * 90 < Math.sqrt(2 * 9.8 * 4.3) - 1)
})

test('up through the ring and back down is no basket, nor is a ball that drops past it', () => {
  assert.equal(shoot(0, 2.2, 0, 0, 5.5, 0).baskets, 0)
  assert.equal(shoot(0.5, 4.2, 0, 0, 0, 0).baskets, 0)
  assert.equal(shoot(0, 4.2, 0.6, 0, 0, 0).baskets, 0)
})

test('off the board and in', () => {
  // Thrown at the square from the free throw line.
  let banked = 0
  for (let v = 7; v < 9; v += 0.05) {
    const s = shoot(0, 1.9, 4.2, 0, v * 0.8, -v * 0.62)
    if (s.baskets && s.parts.has('board')) banked++
  }
  assert.ok(banked >= 2, `${banked} went in off the board`)
})

test('nothing goes through the board, however fast, from the front, the back or the top', () => {
  for (const v of [6, 12, 19, 26, 40])
    for (const x of [-0.8, -0.3, 0, 0.5, 0.85])
      for (const y of [3.3, 3.6, 3.9]) {
        const front = shoot(x, y, 0.9, 0, 0, -v, h, 0.4)
        assert.ok(front.parts.size, `${v} m/s at ${x}, ${y} hit something`)
        for (const [px, py, pz] of front.path)
          if (Math.abs(px) < BOARD.half && py > BOARD.low && py < BOARD.high)
            assert.ok(pz > BOARD.near, `${v} m/s from the front got to ${pz}`)
        const back = shoot(x, y, -1.6, 0, 0, v, h, 0.4)
        for (const [px, py, pz] of back.path)
          if (Math.abs(px) < BOARD.half && py > BOARD.low && py < BOARD.high)
            assert.ok(pz < BOARD.far, `${v} m/s from behind got to ${pz}`)
      }
  const top = shoot(0.4, 5.5, (BOARD.near + BOARD.far) / 2, 0, -14, 0, h, 0.6)
  assert.ok(top.parts.has('board'))
  assert.ok(top.path.every(([x, y, z]) => !(z > BOARD.far && z < BOARD.near && y < BOARD.high && y > BOARD.low)))
})

test('it rattles on the ring and always comes down', () => {
  let rang = 0,
    inside = 0
  for (let i = 0; i < 400; i++) {
    const a = i * 2.4,
      d = (i / 400) * 0.45,
      s = shoot(Math.sin(a) * d, 3.6 + (i % 5) * 0.3, Math.cos(a) * d, 0, 0, 0, h, 12)
    if (s.parts.has('ring')) rang++
    inside += s.baskets
    assert.ok(s.f.y - G < 1.5, `number ${i} stayed up at ${(s.f.y - G).toFixed(2)}`)
    assert.ok(s.baskets <= 1)
  }
  assert.ok(rang > 150 && inside > 80 && inside < 330, `${rang} rang, ${inside} went in`)
})

test('it comes back off the pole', () => {
  const s = shoot(0.02, 1.2, 1, 0, 1, -15, h, 0.5)
  assert.ok(s.parts.has('pole'))
  assert.ok(s.path.every(([x, , z]) => Math.hypot(x, z + POLE) > R))
})

test('half the meter scores from anywhere when you look at the hoop, and too little or too much does not', () => {
  const from = d => [0.18, 1.5, d - 0.45],
    at = d => Math.atan2(RIM - 1.66, d),
    go = (d, power, pitch = at(d)) => {
      const [x, y, z] = from(d)
      return shoot(x, y, z, ...aim([h], { x, y: y + G, z }, throwSpeed(0, pitch, power), power, pitch))
    }
  for (const d of [2, 3, 4.5, 6, 7, 9, 12]) {
    assert.equal(go(d, 0.5).baskets, 1, `${d} m`)
    assert.equal(go(d, 0.52, at(d) + 0.2).baskets, 1, `${d} m, looking higher`)
    assert.equal(go(d, 0.15).baskets, 0, `${d} m, too soft`)
    if (d > 3) assert.equal(go(d, 0.8).baskets, 0, `${d} m, too hard`)
  }
  const v = throwSpeed(0, 0.3, 1)
  assert.equal(aim([h], { x: 0, y: G + 1.5, z: 5 }, v, 1, 0.3)[1], v[1], 'held all the way it goes straight')
  assert.deepEqual(aim([h], { x: 0, y: G + 1.5, z: 5 }, [6, 3, 0], 0.5, 0.3), [6, 3, 0], 'the other way')
})

test('the hoop by the E stands on open grass, clear of paths, trees and people arriving', () => {
  const list = buildings(),
    land = campus(),
    walls = new Walls(list, land.trees),
    ways = new Ways(read('ubcv.paths')),
    pole = [BY_E.x - Math.sin(BY_E.turn) * POLE, BY_E.z - Math.cos(BY_E.turn) * POLE]
  for (const [x, z] of [pole, [BY_E.x, BY_E.z]]) {
    assert.ok(clear(x, z, 1, { buildings: list, walls }))
    assert.ok(ways.gap(x, z) > 1.5)
    assert.ok(Math.hypot(x - 132.2, z - 364.9) > 8)
  }
  assert.ok(RIM === 3.05 && RING > R * 1.8)
})
