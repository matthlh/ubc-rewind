// The parts of lobbies and voice that work without a browser.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WHY } from '../server/reports.mjs'
import { roomOf } from '../public/walk/online/lobby.js'
import { REASONS } from '../public/walk/online/people-list.js'
import { Walls } from '../public/walk/buildings/campus.js'
import { between, choose, hearAt } from '../public/walk/online/voice.js'

test('an invite link says which lobby, and older links still work', () => {
  assert.equal(roomOf('#ubcv/~h-aB3_-x'), 'h-aB3_-x')
  assert.equal(roomOf('#ubcv/@-123.25,49.26/~p-abc'), 'p-abc')
  assert.equal(roomOf('#%'), '', 'a broken link is no link')
  for (const hash of ['', '#ubcv', '#ubcv/@-123.25,49.26', '#ubcv/~x-abc', '#ubcv/~h-a b'])
    assert.equal(roomOf(hash), '')
})

const loud = (d, wall) => hearAt({ x: 10, z: 10 }, 0, { x: 10 + d, z: 10 }, wall).loud
const dB = (a, b) => 20 * Math.log10(a / b)

test('voice comes from where the person is', () => {
  const me = { x: 10, z: 10 }
  // Facing north: east is on your right, north is ahead.
  const east = hearAt(me, 0, { x: 20, z: 10 }),
    north = hearAt(me, 0, { x: 10, z: 0 })
  assert.ok(east.x > 9 && Math.abs(east.z) < 1e-9)
  assert.ok(north.z < -9 && Math.abs(north.x) < 1e-9)
  // Turn left a quarter, to face west, and north is on your right.
  const turned = hearAt(me, Math.PI / 2, { x: 10, z: 0 })
  assert.ok(turned.x > 9 && Math.abs(turned.z) < 1e-9)
  // Up on the cliff while they are down on the beach.
  assert.equal(hearAt({ x: 0, y: 60, z: 0 }, 0, { x: 3, y: 0, z: 0 }).loud, 0)
})

test('voice is full close up, then half as loud each time the distance doubles, and silent at 32 metres', () => {
  for (const d of [0, 1, 2]) assert.equal(loud(d), 1)
  for (const d of [2, 3, 5, 8, 10]) assert.ok(Math.abs(dB(loud(2 * d), loud(d)) + 6.02) < 0.01, `${d} m`)
  assert.ok(loud(31.9) < 0.0001 && loud(31.9) > 0)
  for (const d of [32, 33, 90]) assert.equal(loud(d), 0)
  // Never louder further away, and never a step you could hear.
  for (let d = 0; d < 40; d += 0.1) {
    assert.ok(loud(d + 0.1) <= loud(d))
    assert.ok(loud(d) - loud(d + 0.1) < 0.05)
  }
})

test('voice is duller further away, behind you and behind a building, which makes it quieter too', () => {
  const clear = (x, z, wall) => hearAt({ x: 0, z: 0 }, 0, { x, z }, wall).clear
  assert.ok(clear(0, -20) < clear(0, -4))
  assert.ok(clear(0, 4) < clear(0, -4))
  assert.ok(clear(0, -4, 1) < clear(0, -4, 0.3) && clear(0, -4, 0.3) < clear(0, -4))
  assert.ok(Math.abs(dB(loud(10, 1), loud(10)) + 12) < 0.1)
  // Someone stepping past just behind you does not change the sound at once.
  assert.ok(Math.abs(clear(0.1, 0.05) / clear(0.1, -0.05) - 1) < 0.02)
})

test('a building between two people is in the way, less of it as you come round the corner', () => {
  // One wall along z = 5, facing you, from x = -10 to 0.
  const wall = { a: { x: -10, y: 5 }, b: { x: 0, y: 5 }, nx: 0, nz: -1 },
    walls = new Walls([{ solid: [wall], year: 1990 }], []),
    at = x => between(walls, { x, z: 0 }, { x, z: 10 }, 2026)
  assert.equal(at(-5), 1)
  assert.equal(at(5), 0)
  assert.ok(at(-0.3) > 0 && at(-0.3) < 1)
  assert.equal(between(walls, { x: -5, z: 0 }, { x: -5, z: 10 }, 1980), 0, 'not built yet')
  assert.equal(between(walls, { x: -5, z: 0 }, { x: -5, z: 4 }, 2026), 0, 'on the same side')
})

test('voice goes to the few you hear best, and does not flicker at the edge', () => {
  const crowd = Array.from({ length: 30 }, (_, i) => ({ id: i, d: 30 - i, linked: false }))
  assert.deepEqual(choose(crowd), [29, 28, 27, 26, 25, 24])
  assert.deepEqual(choose([{ id: 1, d: 40, linked: true }, { id: 2, d: 40, linked: false }]), [1]) // prettier-ignore
  assert.deepEqual(choose([{ id: 1, d: 45, linked: true }]), [])
  // The line is ready a little before you could hear them.
  assert.deepEqual(choose([{ id: 1, d: 34, linked: false }]), [1])
  // Someone a step nearer does not push out a person you are already talking to.
  assert.deepEqual(choose([{ id: 1, d: 10, linked: false }, { id: 2, d: 12, linked: true }], 1), [2]) // prettier-ignore
  // Round the corner is further than across the lawn, and someone with their microphone on comes before someone silent.
  assert.deepEqual(choose([{ id: 1, d: 8, wall: 1 }, { id: 2, d: 14, wall: 0 }], 1), [2]) // prettier-ignore
  assert.deepEqual(choose([{ id: 1, d: 8 }, { id: 2, d: 14, mic: true }], 1), [2]) // prettier-ignore
})

test('every reason in the report form is one the server takes', () => {
  assert.deepEqual(REASONS.map(r => r[0]).sort(), [...WHY].sort())
})
