import test from 'node:test'
import assert from 'node:assert/strict'
import { HOME } from '../public/walk/play/carry-logic.js'
import { fair } from '../public/walk/online/fair.js'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { room } from '../public/walk/art/quiet.js'
import {
  along,
  clock,
  Field,
  GATES,
  heard,
  LANES,
  LEFT,
  LENGTH,
  newRace,
  newRun,
  nth,
  place,
  readBest,
  RIGHT,
  spotAt,
  step,
  Trail,
  YAW,
} from '../public/walk/travel/race-logic.js'
import { finder, KINDS, newRide, ride } from '../public/walk/travel/rides-logic.js'
import { read } from './helpers/campus.mjs'
import { campus } from './helpers/feet.mjs'
import { serve, until, wait } from './helpers/server.mjs'

// Down the mall along a list of [d, side], at 9 m/s and 30 frames a second. Returns the run and what happened when.
function go(points) {
  let [[d, side], ...rest] = points
  const from = spotAt(d, side),
    run = newRun(from.x, from.z),
    did = []
  for (const [toD, toSide] of rest) {
    const steps = Math.ceil(Math.hypot(toD - d, toSide - side) / 0.3)
    for (let i = 1; i <= steps; i++) {
      const { x, z } = spotAt(d + ((toD - d) * i) / steps, side + ((toSide - side) * i) / steps),
        what = step(run, x, z, 1 / 30)
      if (what) did.push(what)
    }
    d = toD
    side = toSide
  }
  return { run, did }
}

test('the course runs north from the E, between the trees', () => {
  const start = spotAt(0)
  assert.ok(Math.hypot(start.x - HOME.x, start.z - HOME.z) < 30, 'it starts by the E')
  const a = along(...Object.values(spotAt(100, 5)))
  assert.ok(Math.abs(a.d - 100) < 1e-9 && Math.abs(a.side - 5) < 1e-9)
  const b = spotAt(10),
    ahead = { x: start.x - Math.sin(YAW) * 10, z: start.z - Math.cos(YAW) * 10 }
  assert.ok(Math.hypot(ahead.x - b.x, ahead.z - b.z) < 1e-6, 'YAW points down it')
  assert.ok(GATES.every((g, i) => g - (GATES[i - 1] ?? 0) > 100) && LENGTH > 700 && LENGTH < 800)
})

test('nothing of it stands near an Indigenous work or place', () => {
  const quietest = LANDMARKS.filter(p => p.nation)
  assert.ok(quietest.length > 10)
  for (const d of [0, ...GATES])
    for (let side = LEFT - 1; side <= RIGHT + 1; side++) {
      const { x, z } = spotAt(d, side)
      assert.ok(room(x, z) > 10, `the line at ${d} m is in a quiet place`)
      for (const p of quietest) assert.ok(Math.hypot(p.x - x, p.z - z) > 60, `${p.name} is by the line at ${d} m`)
    }
})

test('both ways down the mall are open, and paved at the lines', () => {
  const { walls, buildings, land } = campus(),
    soft = finder(read('ubcv.world').soft),
    solid = (x, z) => {
      const p = { x, z }
      walls.push(p, 0.45, 2026)
      return walls.within(x, z, buildings, 2026) || Math.hypot(p.x - x, p.z - z) > 0.01
    }
  for (const [a, b] of LANES)
    for (let d = -10; d <= LENGTH + 30; d += 0.5) {
      const { x, z } = spotAt(d, (a + b) / 2)
      assert.ok(!solid(x, z), `something stands in the way at ${d} m`)
      assert.ok(land.at(x, z) > 80)
    }
  for (const d of [0, LENGTH])
    for (const [a, b] of LANES)
      for (let side = a + 0.2; side < b; side += 0.4) {
        const { x, z } = spotAt(d, side)
        assert.ok(!soft(x, z), `grass under the line at ${d} m, ${side}`)
      }
  for (let i = 0; i < 12; i++) assert.ok(!solid(place(i).x, place(i).z) && !soft(place(i).x, place(i).z), `place ${i}`)
})

test('every checkpoint counts, in order, and none can be skipped', () => {
  const clean = go([
    [-2, 9.4],
    [LENGTH + 5, 9.4],
  ])
  assert.deepEqual(clean.did, [...GATES.slice(1).map(() => 'gate'), 'finish'])
  assert.ok(clean.run.done && clean.run.fair)
  assert.ok(Math.abs(clean.run.t - (LENGTH + 2) / 9) < 0.05, `${clean.run.t} s`)
  // Round the outside of the trees at the second one, then on to the end.
  const round = go([
    [-2, 9.4],
    [200, 9.4],
    [215, 25],
    [260, 25],
    [275, 9.4],
    [LENGTH + 20, 9.4],
  ])
  assert.deepEqual(round.did, ['gate'])
  assert.equal(round.run.done, false)
  assert.equal(round.run.missed, true)
  // Going back for it puts that right, but it has to be passed the right way.
  const back = go([
    [-2, 9.4],
    [200, 9.4],
    [215, 25],
    [260, 25],
    [275, 9.4],
    [230, 9.4],
    [LENGTH + 5, 9.4],
  ])
  assert.equal(back.did.at(-1), 'finish')
  assert.equal(back.run.next, GATES.length)
})

test('jumping there on the map passes nothing and does not count', () => {
  const run = newRun(...Object.values(spotAt(-2, 9.4))),
    { x, z } = spotAt(130, 9.4)
  assert.equal(step(run, x, z, 1 / 60), '')
  assert.equal(run.next, 0)
  assert.equal(run.fair, false)
})

test('a bike takes a bit over a minute, and nothing else is quicker', () => {
  const time = k => {
    const s = newRide()
    let d = 0,
      t = 0
    while (d < LENGTH) {
      ride(s, { gas: 1, sprint: true }, k, 1 / 60)
      d += s.went
      t += 1 / 60
    }
    return t
  }
  assert.ok(time(KINDS.bike) > 60 && time(KINDS.bike) < 75, `${time(KINDS.bike)} s`)
  assert.ok(time(KINDS.scooter) > time(KINDS.bike) && time(KINDS.board) > time(KINDS.bike))
})

test('your best run comes back as it was', () => {
  const trail = new Trail()
  for (let t = 0; t < 70; t += 1 / 60) trail.add(t, t * 10, 9 + Math.sin(t), YAW + 6.283185)
  const best = readBest(JSON.parse(JSON.stringify({ t: 69.9, trail: trail.list })))
  assert.equal(best.t, 69.9)
  const at = best.trail.at(30.1)
  assert.ok(Math.abs(at.d - 301) < 0.4 && Math.abs(at.side - 9 - Math.sin(30.1)) < 0.1 && Math.abs(at.yaw - YAW) < 0.02)
  assert.ok(Math.abs(best.trail.when(301) - 30.1) < 0.05)
  assert.equal(best.trail.when(5000), null)
  assert.ok(Number.isFinite(best.trail.at(500).d), 'it waits at the end')
  assert.ok(JSON.stringify(trail.list).length < 6000, 'small enough to keep')
  for (const bad of [null, 7, {}, { t: 3 }, { t: 'x' }, { t: 1e9 }]) assert.equal(readBest(bad), null)
  assert.equal(readBest({ t: 70, trail: ['x'] }).trail, null)
})

test('times and places read like times and places', () => {
  assert.equal(clock(65.25), '1:05.3')
  assert.equal(clock(9), '0:09.0')
  assert.equal(clock(59.97), '1:00.0')
  assert.deepEqual([1, 2, 3, 4, 11, 12, 21].map(nth), ['1st', '2nd', '3rd', '4th', '11th', '12th', '21st'])
})

test('who is ahead', () => {
  const f = new Field(5, 12)
  f.at(7, 0, 0)
  f.at(30, 0, 0)
  assert.deepEqual(
    [7, 12, 30].map(id => f.slot(id)),
    [0, 1, 2],
  )
  f.at(12, 130, 1)
  f.at(7, 140, 0) // went past the first checkpoint outside it
  f.at(30, 90, 0)
  assert.deepEqual(
    f.order().map(r => r.id),
    [12, 7, 30],
  )
  f.end(30, 80)
  f.end(12, 75)
  f.end(12, 50)
  f.at(12, 3, 0)
  f.out(7)
  assert.deepEqual(
    f.order().map(r => [r.id, r.t]),
    [
      [12, 75],
      [30, 80],
      [7, null],
    ],
  )
  assert.equal(f.rank(30), 2)
  assert.equal(f.going, 0)
})

test('only sensible messages about a race count, from a server or from a friend hosting', () => {
  assert.deepEqual(heard('race-call', [9, 12.5]), { k: 'race-call', race: 9, left: 12.5 })
  assert.deepEqual(heard('race-end', [9, 71.2]), { k: 'race-end', race: 9, t: 71.2 })
  assert.deepEqual(heard('race-out', [9]), { k: 'race-out', race: 9 })
  for (const [k, n] of [
    ['race-call', [9, 500]],
    ['race-call', [0, 5]],
    ['race-call', [1.5, 5]],
    ['race-at', [9, 100, 99]],
    ['race-at', [9]],
    ['race-end', [9, 1]],
    ['race-end', [9, NaN]],
    ['race-win', [9]],
    ['toString', [9]],
    ['race-out', 'x'],
  ])
    assert.equal(heard(k, n), null, `${k} ${n}`)
  const check = fair()
  for (const [k, n] of [
    ['race-call', [9, 12.5]],
    ['race-at', [9, 100.5, 1]],
    ['race-end', [9, 71.2]],
    ['race-out', [9]],
  ]) {
    const m = check(JSON.stringify({ t: 'do', id: 3, k, n, to: 0 }))
    assert.ok(heard(m.k, m.n), `${k} gets through`)
  }
  assert.equal(check(JSON.stringify({ t: 'do', id: 3, k: 'race-end', n: ['fast'], to: 0 })), null)
  for (const r of [0, 0.5, 0.999999]) assert.ok(heard('race-out', [newRace(() => r)]))
})

test('two friends race through the real server, and a third lobby hears nothing', async t => {
  const { player } = await serve(t),
    a = await player({ make: true, name: 'A' }),
    { room: code, id: idA } = await a.heard('room'),
    b = await player({ room: code, name: 'B' }),
    { id: idB } = await b.heard('room'),
    other = await player()
  await other.heard('room')
  const race = newRace(),
    fields = { a: new Field(race, idA), b: new Field(race, idB) }
  const listen = (p, f) => {
    for (const m of p.got.splice(0)) {
      const h = m.t === 'do' && heard(m.k, m.n)
      if (!h || h.race !== race) continue
      if (h.k === 'race-at') f.at(m.id, h.d, h.next)
      if (h.k === 'race-end') f.end(m.id, h.t)
    }
  }
  const tell = async (p, k, ...n) => {
    p.send({ t: 'do', k, n: [race, ...n] })
    await wait(110)
  }
  await tell(a, 'race-call', 12)
  await until(() => b.got.find(m => m.k === 'race-call' && m.n[1] === 12), 'the call')
  await tell(b, 'race-at', 0, 0)
  await tell(a, 'race-at', 130.5, 1)
  await tell(b, 'race-at', 90.2, 0)
  await until(() => a.got.filter(m => m.k === 'race-at').length === 2, 'how far they are')
  listen(a, fields.a)
  listen(b, fields.b)
  fields.a.at(idA, 130.5, 1)
  fields.b.at(idB, 90.2, 0)
  assert.deepEqual([fields.a.rank(idA), fields.b.rank(idB)], [1, 2])
  await tell(b, 'race-end', 70.4)
  await tell(a, 'race-end', 71.9)
  await until(() => a.got.find(m => m.k === 'race-end') && b.got.find(m => m.k === 'race-end'), 'the times')
  listen(a, fields.a)
  listen(b, fields.b)
  fields.a.end(idA, 71.9)
  fields.b.end(idB, 70.4)
  assert.deepEqual(
    fields.a.order().map(r => [r.id, r.t]),
    fields.b.order().map(r => [r.id, r.t]),
  )
  assert.equal(fields.a.order()[0].id, idB)
  assert.ok(!other.got.some(m => m.t === 'do'))
})
