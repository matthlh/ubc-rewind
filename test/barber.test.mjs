import test from 'node:test'
import assert from 'node:assert/strict'
import { styleFor } from '../public/walk/buildings/facade.js'
import * as campus from './helpers/campus.mjs'

// The Irving K. Barber Learning Centre: the old stone library in the middle, and the newer wings round it.
const barber = campus.buildings().find(b => b.id === 'VBL10080'),
  STONE = 4,
  // Metres north and east of the middle of the old hall, along the building's own north.
  own = (x, z) => {
    const [dx, dz] = [x + 14, z + 222]
    return [-0.4866 * dx - 0.8737 * dz, 0.8737 * dx - 0.4866 * dz]
  },
  pieces = barber.parts.map(p => {
    const [x, z] = [(p.box[0] + p.box[1]) / 2, (p.box[2] + p.box[3]) / 2],
      [north, east] = own(x, z)
    return { p, north, east, look: styleFor(barber, x, z, p.tilt > 0.22) }
  })

test('the old library in the Barber centre is stone: its pitched roof and all of its front', () => {
  const slopes = pieces.filter(q => q.p.size > 250 && q.p.tilt > 0.35)
  assert.equal(slopes.length, 2)
  for (const q of slopes) assert.equal(q.look.layer, STONE)
  // The lower front, west of the hall. Both ends of it, not one.
  const front = pieces.filter(q => q.east < -19 && Math.abs(q.north - 1.5) < 16.5)
  assert.ok(front.length >= 6)
  for (const q of front) assert.equal(q.look.layer, STONE, `${q.north}, ${q.east}`)
  assert.ok(front.some(q => q.north > 8) && front.some(q => q.north < -8))
})

test('the wings, and everything east of the old hall, are not stone', () => {
  const wings = pieces.filter(q => q.p.size > 1000)
  assert.equal(wings.length, 2)
  for (const q of [...wings, ...pieces.filter(q => q.east > 2)])
    assert.notEqual(q.look.layer, STONE, `${q.north}, ${q.east}`)
  // The sloped pieces along the east side are four of a kind, so they share a look.
  const row = pieces.filter(q => q.east > 22 && q.p.tilt > 0.3 && q.p.size > 50)
  assert.equal(row.length, 4)
  assert.equal(new Set(row.map(q => q.look.layer)).size, 1)
})

test('the stone front has two tall floors', () => {
  const front = pieces.find(q => q.p.size > 150 && q.east < -19 && q.north > 8),
    // As campus.js counts them: from just under the ground to the top of the wall.
    tall = front.p.top + 0.45 - (barber.low - 0.6)
  assert.equal(Math.round((tall - 0.45) / front.look.floor), 2)
})
