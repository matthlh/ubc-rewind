import test from 'node:test'
import assert from 'node:assert/strict'
import {
  busAt,
  drive,
  keepUp,
  LENGTH,
  Line,
  LOOP,
  newBus,
  routeOf,
  SEATS,
  seatFor,
  timetable,
} from '../public/walk/travel/bus-logic.js'
import { Walls } from '../public/walk/buildings/campus.js'
import { buildings, read } from './helpers/campus.mjs'

const route = routeOf(read('ubcv.bus'))
const run = (bus, until) => {
  let t = 0
  while (!until(bus) && t < 1200) {
    drive(bus, route, 0.05)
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

/* ---------- The same for everyone ---------- */
const table = timetable(route)

test('two browsers with the same clock have the bus in the same place, however fast they draw', () => {
  const start = 1_798_500_000 // seconds on the shared clock
  const watch = (fps, late) => {
    const seen = new Map()
    let at = 0
    for (let i = 0; i <= 700 * fps; i++) {
      const real = start + late + i / fps
      at = keepUp(at, real, 1 / fps)
      const whole = Math.round(real - start)
      if (Math.abs(real - start - whole) < 1e-6) seen.set(whole, busAt(table, at).s)
    }
    return seen
  }
  const a = watch(60, 0),
    b = watch(7, 0),
    c = watch(20, 300) // came in five minutes later
  for (const [t, s] of a) {
    if (b.has(t)) assert.ok(Math.abs(b.get(t) - s) < 0.01, `${t} s: ${s} and ${b.get(t)}`)
    if (c.has(t)) assert.ok(Math.abs(c.get(t) - s) < 0.01, `${t} s: ${s} and ${c.get(t)}`)
  }
})

test('one loop fits in the time it has, and the next one is the same', () => {
  const stops = new Set()
  let away = 0,
    was = null
  for (let t = 0; t < LOOP; t += 0.1) {
    const bus = busAt(table, t),
      again = busAt(table, t + 41 * LOOP)
    assert.ok(Math.abs(bus.s - again.s) < 0.01 && Boolean(bus.gone) === Boolean(again.gone))
    if (bus.gone) away += 0.1
    else if (bus.v < 0.05) for (const s of route.stops) if (Math.abs(s.s - bus.s) < 1) stops.add(s)
    if (was && !was.gone && !bus.gone) {
      assert.ok(bus.s >= was.s && bus.s - was.s < 1, 'it never jumps')
      assert.ok(bus.v <= 9.6)
    }
    was = bus
  }
  assert.equal(stops.size, route.stops.length, 'it stops at every stop')
  assert.ok(away > 10 && away < 60, `off campus for ${away} s`)
})

test('a clock that is put right is caught up with, and never runs backwards', () => {
  let at = 1000
  // Half a second behind the real time, then half a second ahead of it.
  for (const off of [0.5, -0.5]) {
    let real = at + off
    for (let i = 0; i < 300; i++) {
      real += 1 / 60
      const next = keepUp(at, real, 1 / 60)
      assert.ok(next >= at && next - at < 0.06, `${next - at} s in a frame`)
      at = next
    }
    assert.ok(Math.abs(at - real) < 0.01)
  }
  assert.equal(keepUp(at, at + 90, 1 / 60), at + 90, 'a tab that was asleep')
})

test('everyone aboard has a seat of their own', () => {
  for (const [i, a] of SEATS.entries())
    for (const b of SEATS.slice(0, i)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.4)
  assert.ok(SEATS.length >= 20)
  const taken = new Map()
  for (let id = 1; id <= SEATS.length; id++) taken.set(id, seatFor(id, taken))
  assert.equal(new Set(taken.values()).size, SEATS.length)
  assert.ok(seatFor(999, taken) < SEATS.length, 'a full bus still has room')
  // Two who got on in the same moment both took the first one. The one who was here first keeps it.
  const both = new Map([
    [4, 0],
    [9, 0],
  ])
  assert.equal(seatFor(4, both), 0)
  assert.equal(seatFor(9, both), 1)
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
