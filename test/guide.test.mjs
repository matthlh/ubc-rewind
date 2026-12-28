import test from 'node:test'
import assert from 'node:assert/strict'
import { nearing, WALK, walker } from '../public/walk/screen/guide-logic.js'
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
