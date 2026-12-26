import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clock, drive, LENGTH, Line, newBus, raceOf, routeOf } from '../public/walk/bus-logic.js'
import { Walls } from '../public/walk/campus.js'
import { KINDS } from '../public/walk/rides-logic.js'
import { buildings, read } from './helpers/campus.mjs'

const route = routeOf(JSON.parse(readFileSync(new URL('../public/campuses/ubcv.bus.json', import.meta.url)))),
  race = raceOf(route)
const run = (bus, until, gap) => {
  let t = 0
  while (!until(bus) && t < 1200) {
    drive(bus, route, 0.05, gap?.(bus, t))
    t += 0.05
  }
  return t
}

test('a line can be walked by distance and searched', () => {
  const l = new Line([
    [0, 0],
    [10, 0],
    [10, 10],
  ])
  assert.equal(l.length, 20)
  assert.deepEqual([l.at(15).x, l.at(15).z], [10, 5])
  assert.deepEqual(l.find(11, 5), { s: 15, d: 1 })
  assert.equal(l.at(999).z, 10)
})

test('the 99 stops at its four real stops, in order, and then leaves', () => {
  assert.ok(route.stops.every((t, i) => !i || t.s > route.stops[i - 1].s))
  const bus = newBus(),
    seen = []
  run(bus, b => {
    if (b.stop && seen.at(-1) !== b.stop) {
      assert.ok(Math.abs(b.s - b.stop.s) < 1, 'stops at the stop')
      seen.push(b.stop)
    }
    return b.gone > 0
  })
  assert.deepEqual(seen, route.stops)
  run(bus, b => b.gone <= 0)
  assert.equal(bus.s, LENGTH, 'the next one comes')
})

test('it never goes too fast, or jerks', () => {
  const bus = newBus()
  let was = 0
  run(bus, b => {
    assert.ok(b.v <= 9.5 && b.v >= 0)
    if (b.wait <= 0 && !b.gone) assert.ok(Math.abs(b.v - was) < 0.4, `from ${was} to ${b.v}`)
    was = b.v
    return b.gone > 0
  })
})

test('it waits for people on the road, and lets you off when asked', () => {
  const bus = newBus(300)
  bus.v = 9
  run(
    bus,
    () => bus.v < 0.05,
    b => 340 - b.s,
  )
  assert.ok(bus.s < 340 && bus.s > 330, `stopped at ${bus.s}`)
  const other = newBus(300)
  other.v = 9
  other.hail = true
  const t = run(other, b => b.wait > 0)
  assert.ok(t < 8)
  run(other, b => b.s > 420)
  assert.ok(other.s > 420, 'and drives on')
})

test('a scooter can beat the bus, but only just', () => {
  assert.ok(race.length > 900 && race.length < 1200, `${race.length} m`)
  const bus = newBus(race.start),
    time = run(bus, b => b.s >= race.end - 1),
    flat = race.length / KINDS.scooter.easy
  assert.ok(time > flat + 2 && time < flat + 25, `bus ${time.toFixed(0)} s, scooter flat out ${flat.toFixed(0)} s`)
})

test('times read like times', () => {
  assert.equal(clock(65.25), '1:05.3')
  assert.equal(clock(9), '0:09.0')
})

test('nothing is built across the route', () => {
  const all = buildings({ extras: read('ubcv.extras') }),
    walls = new Walls(all, []),
    at = {}
  for (let s = 0; s < route.line.length; s += 0.5) {
    route.line.at(s, at)
    for (const side of [-1.5, 0, 1.5]) {
      const x = at.x + Math.cos(at.yaw) * side,
        z = at.z - Math.sin(at.yaw) * side,
        moved = { x, z }
      assert.ok(!walls.within(x, z, all, 3000), `inside a building at ${s} m`)
      walls.push(moved, 0.3, 3000)
      assert.ok(Math.hypot(moved.x - x, moved.z - z) < 0.01, `a wall in the way at ${s} m`)
    }
  }
})
