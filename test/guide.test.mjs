import test from 'node:test'
import assert from 'node:assert/strict'
import { findBall, nearing, threw, WALK, walker } from '../public/walk/screen/guide-logic.js'
import { onRing } from '../public/walk/screen/minimap.js'

test('the walking step fills with what you walk, in any direction, and stops at full', () => {
  const walked = walker()
  assert.equal(walked({ x: 100, z: 50 }), 0)
  for (let i = 1; i <= WALK; i++) walked({ x: 100 + (i % 2), z: 50 })
  assert.equal(walked({ x: 100, z: 50 }), 1)
  assert.equal(walked({ x: 102, z: 50 }), 1)
})

test('being put somewhere else is not walking', () => {
  const walked = walker()
  walked({ x: 0, z: 0 })
  assert.equal(walked({ x: 500, z: 0 }), 0)
  assert.ok(walked({ x: 501, z: 0 }) > 0)
})

test('riding, or being carried, is not walking', () => {
  const walked = walker()
  for (let i = 0; i <= WALK * 2; i++) walked({ x: i, z: 0 }, false)
  assert.equal(walked({ x: WALK * 2 + 1, z: 0 }, false), 0)
  assert.ok(walked({ x: WALK * 2 + 2, z: 0 }, true) > 0)
})

test('only a throw ticks the throwing step: holding the ball or putting it down does not', () => {
  assert.equal(threw(0, 0), 0)
  assert.equal(threw(3, 3), 0, 'thrown before, but not since')
  assert.equal(threw(3, 4), 1)
})

test('the ball a step means is the nearest free basketball by the E', () => {
  const home = [0, 0],
    ball = (x, by = 0, kind = 'basketball') => ({ kind, x, z: 0, by }),
    me = { x: 0, z: 0 },
    near = ball(9),
    find = (...list) => findBall(list, home, 60, me)
  assert.equal(find(ball(20), near, ball(2, 0, 'soccer')), near)
  assert.equal(find(ball(4, 'me'), ball(5, 7), near), near, 'not one somebody holds')
  assert.equal(find(ball(500)), null, 'not one on a court across campus')
  near.x = 30
  assert.equal(find(near), near, 'still that one after a kick')
})

test('getting nearer fills the bar, never empties it, and leaves the last bit for doing it', () => {
  const near = nearing()
  assert.equal(near(20), 0)
  const half = near(10)
  assert.ok(half > 0.3 && half < 0.6)
  assert.equal(near(18), half)
  assert.equal(near(0.5), 0.85)
})

test('starting right beside it is fine too', () => {
  const near = nearing()
  assert.ok(near(0) <= 0.85)
})

test('north is at the top of the corner map facing north, and goes round as you turn', () => {
  const near = (a, b) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-9))
  near(onRing(0, 0, 50, 40), [50, 10])
  near(onRing(Math.PI / 2, 0, 50, 40), [90, 50])
  near(onRing(0, Math.PI, 50, 40), [50, 90])
})
