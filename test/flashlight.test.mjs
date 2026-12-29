import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aimed, dark, FAR, held, seen } from '../public/walk/play/flashlight-logic.js'

test('it counts as dark at night, and never with Always bright on', () => {
  assert.equal(dark({ night: true, bright: false }), true)
  assert.equal(dark({ night: true, bright: true }), false)
  assert.equal(dark({ night: false, bright: false }), false)
  assert.equal(dark(undefined), false)
})

test('a beam points where you look: yaw 0 is north, and looking up goes up', () => {
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a}`))
  near(aimed(0, 0), [0, 0, -1])
  near(aimed(Math.PI / 2, 0), [-1, 0, 0])
  near(aimed(0, Math.PI / 2), [0, 1, 0])
  assert.ok(Math.abs(Math.hypot(...aimed(1.2, -0.4)) - 1) < 1e-9)
})

test('it is held in front of you, to the right', () => {
  const [x, y, z] = held(10, 2, 20, 0)
  assert.ok(x > 10 && z < 20 && y > 3 && y < 3.5)
})

test('only people nearby with a light on are drawn, nearest first', () => {
  const people = new Map(
    [4, 30, 12, FAR + 5, 2].map((x, i) => [i, { body: { visible: i !== 4, position: { x, y: 0, z: 0 } } }]),
  )
  const on = new Set([0, 1, 2, 3, 4, 99])
  assert.deepEqual(
    seen(on, people, { x: 0, z: 0 }, 8).map(p => p.body.position.x),
    [4, 12, 30],
  )
  assert.equal(seen(on, people, { x: 0, z: 0 }, 2).length, 2)
  assert.equal(seen(new Set(), people, { x: 0, z: 0 }, 8).length, 0)
})
