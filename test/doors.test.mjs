import test from 'node:test'
import assert from 'node:assert/strict'
import { doorFinder, lived } from '../public/walk/buildings/doors-logic.js'
import { doorSpot } from '../public/walk/buildings/campus.js'
import { buildings, read } from './helpers/campus.mjs'

// A door in a wall along x, facing south (+z). Yaw 0 looks north, straight at it.
const door = { x: 100, z: -40, nx: 0, nz: 1, year: 1990 },
  find = doorFinder([door])

test('a door counts when you stand right at it and look at it', () => {
  assert.equal(find(100, -39.5, 0), door)
  assert.equal(find(100.9, -39, 0.4), door)
})
test('not from further off, beside it, behind it or looking away', () => {
  assert.equal(find(100, -38, 0), null)
  assert.equal(find(100, -30, 0), null)
  assert.equal(find(102, -39.5, 0), null)
  assert.equal(find(100, -40.5, 0), null)
  assert.equal(find(100, -39.5, Math.PI), null)
  assert.equal(find(100, -39.5, Math.PI / 2), null)
})
test('a building that is not there yet has no door', () => {
  assert.equal(find(100, -39.5, 0, 1980), null)
  assert.equal(find(100, -39.5, 0, 1990), door)
})
test('of two doors the closer one counts, also across the edge of a square', () => {
  const left = { x: -0.8, z: 0, nx: 0, nz: 1 },
    right = { x: 0.8, z: 0, nx: 0, nz: 1 },
    both = doorFinder([left, right])
  assert.equal(both(-0.3, 0.5, 0), left)
  assert.equal(both(0.3, 0.5, 0), right)
})
test('homes are told apart from other buildings', () => {
  assert.ok(lived({ name: 'Keats Hall', use: 'Housing', home: true }))
  assert.ok(lived({ name: 'Fraser Hall', use: 'StudentHousing' }))
  assert.ok(!lived({ name: 'Green College - Kitchen/Laundry', use: 'StudentHousing' }))
  assert.ok(!lived({ name: 'Allard Hall', use: 'Academic' }))
})
test('every surveyed door on campus is found by someone standing at it', () => {
  const byId = new Map(buildings({ extras: read('ubcv.extras') }).map(b => [b.id, b]))
  const spots = read('ubcv.world').doors.flatMap(([x, z, , id]) => {
    const spot = byId.has(id) && doorSpot(byId.get(id).walls, x, z)
    return spot ? [spot] : []
  })
  assert.ok(spots.length > 1000)
  const all = doorFinder(spots)
  for (const d of spots) assert.ok(all(d.x + d.nx * 0.5, d.z + d.nz * 0.5, Math.atan2(d.nx, d.nz)), `${d.x}, ${d.z}`)
})
