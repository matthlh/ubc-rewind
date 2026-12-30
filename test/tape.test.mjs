import test from 'node:test'
import assert from 'node:assert/strict'
import { quiet } from '../public/walk/art/quiet.js'
import { SIZES, sizeOf } from '../public/walk/buildings/doors-logic.js'
import { conesAt, covers, strip, taped } from '../public/walk/buildings/tape-logic.js'
import { doorSpot, inside } from '../public/walk/buildings/campus.js'
import { buildings, read } from './helpers/campus.mjs'

const door = main => ({ x: 1, y: 2, z: 3, nx: 0, nz: 1, main })
// A square building this many metres along each side.
const square = side => [
  [
    [
      { x: 0, y: 0 },
      { x: side, y: 0 },
      { x: side, y: side },
      { x: 0, y: side },
    ],
  ],
]
const hall = { name: 'Allard Hall', use: 'Academic', floors: 5, year: 2011, polys: square(40) }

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
// The campus as the walk shows it, with every surveyed door in its wall.
function campus() {
  const list = buildings({ extras: read('ubcv.extras') }),
    byId = new Map(list.map(b => [b.id, b]))
  for (const [x, z, main, id] of read('ubcv.world').doors) {
    const b = byId.get(id),
      spot = b && doorSpot(b.walls, x, z, b.hand ? 8 : 6)
    if (spot) b.doors.push({ ...spot, main: Boolean(main) })
  }
  return list
}
test('on the real campus every surveyed door has tape except at the building you can go into', () => {
  const list = campus(),
    all = list.reduce((n, b) => n + b.doors.length, 0),
    open = list.filter(b => b.indoors).reduce((n, b) => n + b.doors.length, 0)
  assert.ok(open > 0)
  assert.equal(taped(list).length, all - open)
})
test('one level strip goes across the door, from frame to frame, between waist and chest', () => {
  for (const size of Object.values(SIZES)) {
    const { band, stripes } = strip(size),
      xs = band.map(p => p[0]),
      ys = band.map(p => p[1])
    assert.ok(Math.min(...xs) < -size.wide / 2 && Math.max(...xs) > size.wide / 2)
    assert.ok(Math.min(...ys) > 0.9 && Math.max(...ys) < 1.4)
    assert.ok(band[0][1] === band[1][1] && band[2][1] === band[3][1], 'level')
    assert.ok(stripes.length >= 3)
    // The yellow left over is the same at both ends.
    assert.ok(Math.abs(stripes[0][0][0] + stripes.at(-1)[2][0]) < 1e-9)
    for (const stripe of stripes) {
      assert.ok(stripe[3][0] > stripe[0][0], 'slanted')
      // Black never sticks out past the yellow.
      for (const [x, y] of stripe)
        assert.ok(x >= Math.min(...xs) && x <= Math.max(...xs) && y >= Math.min(...ys) && y <= Math.max(...ys))
    }
  }
})
test('cones stand at the main door of a large building, not at side doors, homes or small buildings', () => {
  const cones = b => taped([{ ...hall, doors: [door(true), door(false)], ...b }]).map(d => d.cones)
  assert.deepEqual(cones({}), [true, false])
  assert.deepEqual(cones({ polys: square(20) }), [false, false], 'small')
  assert.deepEqual(cones({ home: true, use: 'Housing' }), [false, false], 'a home')
  assert.deepEqual(cones({ name: 'Walter Gage', use: 'StudentHousing' }), [false, false], 'a residence')
  assert.deepEqual(cones({ indoors: {} }), [], 'open')
})
test('a courtyard is not ground a building covers', () => {
  const [[outside]] = square(40),
    [[hole]] = square(30)
  assert.equal(covers({ polys: [[outside]] }), 1600)
  assert.equal(covers({ polys: [[outside, hole]] }), 700)
})
test('the two cones are in front of the door, one to each side, and leave the opening clear', () => {
  for (const [nx, nz] of [
    [0, 1],
    [0.6, -0.8],
  ])
    for (const size of Object.values(SIZES)) {
      const spots = conesAt({ x: 5, z: 7, nx, nz, size }, []).map(([x, z]) => {
        const dx = x - 5,
          dz = z - 7
        return { out: dx * nx + dz * nz, side: dx * nz - dz * nx }
      })
      assert.equal(spots.length, 2)
      assert.ok(spots[0].side * spots[1].side < 0)
      for (const { out, side } of spots) {
        assert.ok(out > 0.3 && out < 1.2)
        // Half a cone is 0.18 m.
        assert.ok(Math.abs(side) - 0.18 > size.wide / 2)
      }
    }
})
test('a cone in the way of a wall moves, and with no room for two there are none', () => {
  // A wall that turns a corner beside the door, from this far along it and this far out.
  const beside = (from, to = 9) => {
      const [x0, x1, z0, z1] = [from, 9, 0, to]
      return {
        box: [x0, x1, z0, z1],
        polys: [[[[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, y]) => ({ x, y }))]], // prettier-ignore
      }
    },
    at = (...list) =>
      conesAt({ x: 0, z: 0, nx: 0, nz: 1, size: SIZES.double }, list).map(p => p.map(n => +n.toFixed(3)))
  assert.deepEqual(at(), [[-1.275, 0.75], [1.275, 0.75]]) // prettier-ignore
  assert.deepEqual(at(beside(1.35)), [[-1.275, 0.75], [1.125, 0.75]], 'in along the wall') // prettier-ignore
  assert.deepEqual(at(beside(1, 0.7)), [[-1.275, 0.75], [1.275, 1]], 'further out') // prettier-ignore
  assert.deepEqual(at(beside(1)), [], 'no lone cone')
})
test('on the real campus every door with cones has two, out of the walls and out of quiet places', () => {
  const list = campus(),
    pairs = taped(list)
      .filter(d => d.cones)
      .map(d => conesAt(d, list))
  assert.ok(pairs.every(p => p.length === 2 || p.length === 0))
  assert.ok(pairs.filter(p => p.length).length > 100)
  for (const [x, z] of pairs.flat()) {
    assert.ok(!quiet(x, z), `a cone in a quiet place at ${x}, ${z}`)
    assert.ok(!list.some(b => inside(b, x, z)), `a cone in a wall at ${x}, ${z}`)
  }
})
test('on the real campus only some doors have cones', () => {
  const list = taped(campus()),
    cones = list.filter(d => d.cones)
  assert.ok(cones.length > 100 && cones.length < list.length / 5, `${cones.length} of ${list.length}`)
  assert.ok(cones.every(d => d.size === SIZES.double))
  // The First Nations Longhouse and the Museum of Anthropology are large, and have tape only.
  assert.ok(cones.every(d => !quiet(d.x, d.z)))
  assert.ok(list.some(d => d.size === SIZES.double && quiet(d.x, d.z)))
})
