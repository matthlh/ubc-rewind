// Cars: they stay on the road, keep right, and stop for people, for the 99 and for each other.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { darkness, howMany, KINDS, Roads, Traffic } from '../public/walk/travel/cars-logic.js'
import { busAt, LENGTH, routeOf, timetable } from '../public/walk/travel/bus-logic.js'
import { localTime, traffic, wave } from '../public/walk/crowd/crowd-plan.js'
import { onMap } from '../public/walk/ground/edge-logic.js'
import { inRing } from '../public/walk/engine/lines.js'
import { buildings, read } from './helpers/campus.mjs'

const data = read('ubcv.cars'),
  roads = new Roads(data),
  far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// The same dice every time.
const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647

// Is this spot on road that is drawn, and not on a lawn or an island?
const shapes = list =>
  list.map(([, ...rings]) => {
    const r = rings.map(f => f.flatMap((x, i) => (i % 2 ? [] : [[x, f[i + 1]]]))),
      [xs, zs] = [0, 1].map(k => r[0].map(p => p[k]))
    return { r, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }
  })
const within = (list, x, z) =>
  list.some(
    ({ r: [out, ...holes], box }) =>
      x > box[0] && x < box[1] && z > box[2] && z < box[3] && inRing(out, x, z) && !holes.some(h => inRing(h, x, z)),
  )
const world = read('ubcv.world'),
  paved = shapes([...world.hard, ...read('ubcv.roads').hard].filter(h => h[0] === 'road')),
  planted = shapes(world.soft),
  onRoad = (x, z) => within(paved, x, z) && !within(planted, x, z)

// Busy places: the bus loop, 16th and Wesbrook, the Village, the west side.
const PLACES = [
  { x: 450, z: -150 },
  { x: 1000, z: 900 },
  { x: 1150, z: 1250 },
  { x: -100, z: 300 },
]
function touching(a, b) {
  return a.body.some(p => b.body.some(q => far(p, q) < 1.5))
}

test('lanes are on the road that is drawn', () => {
  let on = 0,
    all = 0
  for (const { line } of roads.lanes)
    for (let s = 0; s < line.length; s += 14) {
      const p = line.at(s)
      all++
      if (onRoad(p.x, p.z)) on++
    }
  assert.ok(all > 5000)
  assert.ok(on / all > 0.99, `${((100 * on) / all).toFixed(1)}% of ${all}`)
})

test('everyone keeps right', () => {
  let pairs = 0
  const spots = roads.lanes
    .filter(l => !l.inside)
    .flatMap(l => [0.3, 0.5, 0.7].map(k => ({ l, ...l.line.at(l.line.length * k) })))
  for (const a of spots)
    for (const b of spots) {
      if (a.l === b.l || Math.abs(a.x - b.x) > 6 || Math.abs(a.z - b.z) > 6 || Math.cos(a.yaw - b.yaw) > -0.95) continue
      // Right of a car facing yaw is (cos, -sin). Whoever is coming the other way has to be on the left.
      const right = (b.x - a.x) * Math.cos(a.yaw) - (b.z - a.z) * Math.sin(a.yaw)
      assert.ok(right < -1.8, `${a.x.toFixed()}, ${a.z.toFixed()}: ${right.toFixed(1)} m`)
      pairs++
    }
  assert.ok(pairs > 200, `${pairs} pairs`)
})

for (const [i, you] of PLACES.entries())
  test(`traffic flows without touching near ${you.x}, ${you.z}`, () => {
    const t = new Traffic(roads, dice(11 + i))
    let moved = 0,
      n = 0,
      off = 0
    for (let k = 0; k < 30 * 100; k++) {
      t.update(1 / 30, { you, people: [], bus: null, want: 14, hidden: (x, z) => far({ x, z }, you) > 240 })
      if (k % 10) continue
      for (const a of t.cars) {
        n++
        moved += a.v
        if (k % 90 === 0 && !onRoad(a.x, a.z)) off++
        assert.ok(a.held < 90, `car ${a.id} is stuck at ${a.x.toFixed()}, ${a.z.toFixed()}`)
        for (const b of t.cars)
          assert.ok(a.id >= b.id || !touching(a, b), `${a.id} and ${b.id} touch at ${a.x.toFixed()}, ${a.z.toFixed()}`)
      }
    }
    assert.ok(t.cars.length >= 12)
    assert.ok(moved / n > 3, `average ${(moved / n).toFixed(1)} m/s`)
    assert.ok(off < n / 9 / 50, `${off} off the road`)
  })

// One car alone on a long lane, and what it does about you.
function alone(people, seconds, at = 60) {
  const t = new Traffic(roads, dice(3)),
    lane = roads.lanes.filter(l => !l.inside && !l.cross.length).sort((a, b) => b.line.length - a.line.length)[0],
    car = t.add(lane, at),
    you = lane.line.at(at + 40)
  t.last = you
  let low = Infinity
  const steps = []
  for (let k = 0; k < seconds * 30; k++) {
    const list = people(lane, k / 30, car)
    t.update(1 / 30, { you, people: list, bus: null, want: 0, hidden: () => false })
    for (const p of list) low = Math.min(low, ...car.body.map(b => far(b, p)))
    steps.push(car.v)
  }
  return { car, low, steps }
}
test('a car stops for someone in the road and drives on when they leave', () => {
  const { low, steps } = alone((lane, t) => (t < 12 ? [{ ...lane.line.at(100), vx: 0, vz: 0 }] : []), 20)
  assert.ok(low > 2, `${low.toFixed(1)} m`)
  assert.equal(steps[11 * 30], 0)
  assert.ok(steps.at(-1) > 5)
})
test('someone on the pavement does not stop anyone', () => {
  const { steps } = alone(lane => {
    const p = lane.line.at(100)
    return [{ x: p.x + Math.cos(p.yaw) * 3, z: p.z - Math.sin(p.yaw) * 3, vx: 0, vz: 0 }]
  }, 6)
  assert.ok(Math.min(...steps.slice(30)) > 5)
})
test('a car cannot stop for someone who jumps out right in front', () => {
  let spot = null
  const { low } = alone((lane, t, car) => {
    if (t > 2) spot ??= { ...lane.line.at(car.s + 2.5), vx: 0, vz: 0 }
    return spot ? [spot] : []
  }, 4)
  assert.ok(low < 1, `${low.toFixed(1)} m`)
})
test('a car lets people walk onto a crossing', () => {
  const lane = roads.lanes.find(l => !l.inside && l.cross.some(s => s > 60 && s < l.line.length - 20)),
    s = lane.cross.find(s => s > 60),
    c = lane.line.at(s),
    t = new Traffic(roads, dice(3)),
    car = t.add(lane, s - 45)
  t.last = c
  let stopped = false
  // From the right, 7 m away, at a walk, then across.
  for (let k = 0; k < 30 * 16; k++) {
    const side = 7 - (k / 30) * 1.35,
      p = {
        x: c.x + Math.cos(c.yaw) * side,
        z: c.z - Math.sin(c.yaw) * side,
        vx: -Math.cos(c.yaw) * 1.35,
        vz: Math.sin(c.yaw) * 1.35,
      }
    t.update(1 / 30, { you: c, people: [p], bus: null, want: 0, hidden: () => false })
    if (side > -3) assert.ok(car.s < s, 'waits before the crossing')
    stopped ||= car.v < 0.5
  }
  assert.ok(stopped)
  assert.ok(car.s > s || car.pieces[1] !== lane, 'and then goes')
})

test('the 99 waits for nobody, so cars keep out of its way', () => {
  const route = routeOf(read('ubcv.bus')),
    table = timetable(route),
    { line } = route
  let met = 0
  for (const [i, from] of [20, 150, 320].entries()) {
    const t = new Traffic(roads, dice(21 + i))
    for (let k = 0; k < 30 * 75; k++) {
      const bus = busAt(table, from + k / 30),
        body = [],
        ahead = []
      for (let d = 0; d <= LENGTH; d += 1.6) body.push(line.at(bus.s - d))
      for (let d = 1.6; d < 5 + bus.v * 4.5; d += 1.6) ahead.push(line.at(bus.s + d))
      const you = body[0]
      t.update(1 / 30, { you, people: [], bus: { body, ahead }, want: 16, hidden: (x, z) => far({ x, z }, you) > 200 })
      if (k % 5 === 0)
        for (const c of t.cars) {
          const near = Math.min(...c.body.flatMap(p => body.map(b => far(p, b))))
          if (near < 8) met++
          assert.ok(
            near > 1.5,
            `car ${c.id} is ${near.toFixed(1)} m from the bus at ${c.x.toFixed()}, ${c.z.toFixed()}`,
          )
        }
    }
  }
  assert.ok(met > 20, `they met ${met} times`)
})
test('a car in front of the 99 gets out of its lane, and comes back once it has gone by', () => {
  const t = new Traffic(roads, dice(5)),
    lane = roads.lanes.filter(l => !l.inside && l.next.length).sort((a, b) => b.line.length - a.line.length)[0],
    car = t.add(lane, 60),
    at = s => lane.line.at(s)
  let most = 0
  for (let k = 0, s = 20; k < 30 * 14; k++, s += 9.4 / 30) {
    const body = [],
      ahead = []
    for (let d = 0; d <= LENGTH; d += 1.6) body.push(at(s - d))
    for (let d = 1.6; d < 5 + 9.4 * 4.5; d += 1.6) ahead.push(at(s + d))
    t.update(1 / 30, { you: car, people: [], bus: s < 160 ? { body, ahead } : null, want: 0, hidden: () => false })
    if (s < 160)
      for (const p of car.body)
        assert.ok(
          body.every(b => far(p, b) > 2.2),
          `under the bus at ${s} m`,
        )
    most = Math.max(most, car.aside)
  }
  assert.ok(most > 2.5)
  assert.equal(car.aside, 0)
  assert.ok(car.v > 1, 'and drives on')
})

test('more cars around class changes, hardly any at night', () => {
  // A Wednesday in term.
  const cars = (h, m = 0) => {
    const t = localTime(2027, 1, 20, h, m)
    return howMany(3, traffic(t), wave(t), 18)
  }
  assert.ok(cars(3) <= 2, `${cars(3)} at 3 am`)
  assert.ok(cars(10, 54) > cars(10, 30), `${cars(10, 54)} and ${cars(10, 30)}`)
  assert.ok(cars(10, 30) > 3 * cars(3))
  assert.ok(howMany(50, 1, 1, 18) === 18)
})
test('headlights follow the sun over Vancouver', () => {
  const at = (month, day, h) => darkness(Date.UTC(2027, month - 1, day, h + 8))
  assert.equal(at(1, 20, 12), 0)
  assert.equal(at(1, 20, 20), 1)
  assert.equal(at(1, 20, 6), 1)
  // Summer time is an hour on: this is 9 pm in June, just before sunset.
  assert.ok(at(6, 21, 20) < 0.7)
  assert.equal(at(6, 21, 23), 1)
})

test('parked cars are in car parks, out of the way', () => {
  const houses = buildings({ extras: read('ubcv.extras') })
  assert.ok(data.parked.length > 500)
  for (const [x, z, , kind] of data.parked) {
    assert.ok(KINDS[kind])
    assert.ok(onMap(x, z))
    assert.ok(
      !houses.some(b =>
        b.polys.some(p =>
          inRing(
            p[0].map(v => [v.x, v.y]),
            x,
            z,
          ),
        ),
      ),
      `${x}, ${z} is in a building`,
    )
  }
  for (const { line, k } of roads.lanes)
    for (let s = 0; s < line.length; s += 6) {
      const p = line.at(s)
      for (const [x, z] of data.parked)
        assert.ok(Math.abs(x - p.x) > 2 || Math.hypot(x - p.x, z - p.z) > 2, `${x}, ${z} is in lane ${k}`)
    }
})
