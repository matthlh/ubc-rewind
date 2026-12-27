// The parts of lobbies and voice that work without a browser.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WHY } from '../reports.mjs'
import { roomOf } from '../public/walk/lobby.js'
import { REASONS } from '../public/walk/people-list.js'
import { choose, hearAt } from '../public/walk/voice.js'

test('an invite link says which lobby, and older links still work', () => {
  assert.equal(roomOf('#ubcv/~h-aB3_-x'), 'h-aB3_-x')
  assert.equal(roomOf('#ubcv/@-123.25,49.26/~p-abc'), 'p-abc')
  for (const hash of ['', '#ubcv', '#ubcv/@-123.25,49.26', '#ubcv/~x-abc', '#ubcv/~h-a b'])
    assert.equal(roomOf(hash), '')
})

test('voice comes from where the person is, and fades out by 40 metres', () => {
  const me = { x: 10, z: 10 }
  // Facing north: east is on your right, north is ahead.
  const east = hearAt(me, 0, { x: 20, z: 10 }),
    north = hearAt(me, 0, { x: 10, z: 0 })
  assert.ok(east.x > 9 && Math.abs(east.z) < 1e-9)
  assert.ok(north.z < -9 && Math.abs(north.x) < 1e-9)
  // Turn left a quarter, to face west, and north is on your right.
  const turned = hearAt(me, Math.PI / 2, { x: 10, z: 0 })
  assert.ok(turned.x > 9 && Math.abs(turned.z) < 1e-9)
  const loud = d => hearAt(me, 0, { x: 10 + d, z: 10 }).loud
  assert.equal(loud(1), 1)
  assert.ok(loud(5) > loud(15) && loud(15) > loud(30) && loud(30) > 0)
  assert.equal(loud(40), 0)
  assert.equal(loud(90), 0)
})

test('voice goes to the nearest few, and does not flicker at the edge', () => {
  const crowd = Array.from({ length: 30 }, (_, i) => ({ id: i, d: 30 - i, linked: false }))
  assert.deepEqual(choose(crowd), [29, 28, 27, 26, 25, 24])
  assert.deepEqual(choose([{ id: 1, d: 45, linked: true }, { id: 2, d: 45, linked: false }]), [1]) // prettier-ignore
  assert.deepEqual(choose([{ id: 1, d: 53, linked: true }]), [])
  // Someone a step nearer does not push out a person you are already talking to.
  assert.deepEqual(choose([{ id: 1, d: 10, linked: false }, { id: 2, d: 12, linked: true }], 1), [2]) // prettier-ignore
})

test('every reason in the report form is one the server takes', () => {
  assert.deepEqual(REASONS.map(r => r[0]).sort(), [...WHY].sort())
})
