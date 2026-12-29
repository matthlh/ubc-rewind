import test from 'node:test'
import assert from 'node:assert/strict'
import { SIZES, sizeOf } from '../public/walk/buildings/doors-logic.js'
import { strips, taped } from '../public/walk/buildings/tape-logic.js'
import { doorSpot } from '../public/walk/buildings/campus.js'
import { buildings, read } from './helpers/campus.mjs'

const door = main => ({ x: 1, y: 2, z: 3, nx: 0, nz: 1, main })
const hall = { name: 'Allard Hall', use: 'Academic', floors: 5, year: 2011 }

test('a main entrance is a double door, and a side door is a single one', () => {
  assert.equal(sizeOf(hall, true), SIZES.double)
  assert.equal(sizeOf(hall, false), SIZES.single)
})
test('homes and residences have a single front door', () => {
  assert.equal(sizeOf({ name: 'Thames Court', use: 'Housing', home: true, floors: 3 }, true), SIZES.single)
  assert.equal(sizeOf({ name: 'Fairview Crescent', use: 'StudentHousing', floors: 3 }, true), SIZES.single)
})
test('doors are the size of real ones', () => {
  assert.ok(Math.abs(SIZES.single.wide - 0.95) < 0.01 && Math.abs(SIZES.single.high - 2.1) < 0.01)
  assert.ok(SIZES.double.wide >= 1.7 && SIZES.double.wide <= 2 && SIZES.double.high <= 2.2)
})
test('every door you cannot go through has tape, homes too, and a building with an inside has none', () => {
  const home = { ...hall, name: 'Keats Hall', use: 'Housing', home: true, floors: 3, doors: [door(true)] },
    list = taped([{ ...hall, doors: [door(true), door(false)] }, home, { ...hall, indoors: {}, doors: [door(true)] }])
  assert.deepEqual(
    list.map(d => d.size),
    [SIZES.double, SIZES.single, SIZES.single],
  )
  assert.equal(list[0].year, 2011)
})
test('on the real campus every surveyed door has tape except at the building you can go into', () => {
  const list = buildings({ extras: read('ubcv.extras') }),
    byId = new Map(list.map(b => [b.id, b]))
  let open = 0
  for (const [x, z, main, id] of read('ubcv.world').doors) {
    const b = byId.get(id),
      spot = b && doorSpot(b.walls, x, z)
    if (!spot) continue
    b.doors.push({ ...spot, main: Boolean(main) })
    if (b.indoors) open++
  }
  const all = list.reduce((n, b) => n + b.doors.length, 0)
  assert.ok(open > 0)
  assert.equal(taped(list).length, all - open)
})
test('two strips cross over the door, from frame to frame, clear of the ground and the top', () => {
  for (const size of Object.values(SIZES)) {
    const both = strips(size)
    assert.equal(both.length, 2)
    for (const { band, stripes } of both) {
      const xs = band.map(p => p[0]),
        ys = band.map(p => p[1])
      assert.ok(Math.min(...xs) < -size.wide / 2 && Math.max(...xs) > size.wide / 2)
      assert.ok(Math.min(...ys) > 0.2 && Math.max(...ys) < size.high)
      assert.ok(stripes.length >= 4)
      // Black never sticks out past the yellow.
      for (const p of stripes.flat())
        assert.ok(p[0] >= Math.min(...xs) - 1e-6 && p[0] <= Math.max(...xs) + 1e-6 && p[1] >= Math.min(...ys) - 1e-6)
    }
    const [a, b] = both.map(s => s.band[1][1] - s.band[0][1])
    assert.ok(a * b < 0, 'one goes up and the other down')
  }
})
