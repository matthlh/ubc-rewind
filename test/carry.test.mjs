import test from 'node:test'
import assert from 'node:assert/strict'
import { Walls } from '../public/walk/buildings/campus.js'
import {
  DRIES,
  facing,
  HOME,
  need,
  onto,
  onTop,
  PACE,
  place,
  PLACES,
  stands,
  start,
  STARTS,
  STAY,
  WIDE,
  Ways,
} from '../public/walk/play/carry-logic.js'
import { STOPS } from '../public/walk/screen/guide-logic.js'
import { clear } from '../public/walk/play/spots.js'
import { buildings, land as campus, read } from './helpers/campus.mjs'
import { Props } from '../server/props.mjs'

const ways = new Ways(read('ubcv.paths'))

test('it takes more people when there are more of them, but never everyone in a crowd', () => {
  assert.equal(need(1), 1)
  assert.equal(need(2), 2)
  for (let n = 2; n < 40; n++) assert.ok(need(n) >= 2 && need(n) <= 4 && need(n) <= Math.max(2, n), `${n} people`)
  assert.equal(need(30), 4)
  const hands = Array.from({ length: PLACES }, (_, i) => place(HOME, i))
  for (const [i, a] of hands.entries())
    for (const b of hands.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1, 'room for each of them')
})

test('fifty people arrive without standing inside each other, a building or a tree', () => {
  const list = buildings(),
    land = campus(),
    walls = new Walls(list, land.trees),
    open = (x, z) => clear(x, z, 0.3, { buildings: list, walls }) && ways.gap(x, z) > 0,
    here = []
  assert.deepEqual(start([], open), STARTS[0], 'the best place is free')
  for (let i = 0; i < 50; i++) {
    const s = start(here, open)
    for (const t of here) assert.ok(Math.hypot(t.x - s.x, t.z - s.z) > 0.45, `number ${i}`)
    assert.ok(open(s.x, s.z), 'on the grass')
    const far = Math.hypot(s.x - HOME.x, s.z - HOME.z)
    assert.ok(far > 8 && far < 20, 'in front of the E, not on it')
    assert.ok(s.z > HOME.z, 'on the side its picture is taken from')
    assert.ok(Math.hypot(s.x - STOPS.e.x, s.z - STOPS.e.z) > 5, 'not beside the guide already')
    here.push(s)
  }
  assert.ok(STARTS.length > 60)
})

test('the first place to start has the E and the guide in view, also on a phone held upright', () => {
  const s = start([]),
    off = o => Math.abs(Math.atan2(s.x - o.x, s.z - o.z) - facing(s)) * (180 / Math.PI)
  // A phone shows about 18 degrees to either side.
  assert.ok(off(HOME) < 6, `the E is ${off(HOME)} degrees off`)
  assert.ok(off(STOPS.e) < 14, `the guide is ${off(STOPS.e)} degrees off`)
})

test('three people fit on top of the E, wherever it is', () => {
  const e = { x: 20, z: 5, turn: 1.3 }
  for (let i = 0, on = []; i < 3; i++) {
    const s = onto(e, on)
    assert.ok(onTop(e, s.x, s.z, 0.1))
    on.push(s)
  }
})

test('the E can stand on the grass but not where it blocks a path', () => {
  assert.ok(stands(HOME.x, HOME.z, ways))
  const { nodes, edges } = read('ubcv.paths')
  let checked = 0
  for (let i = 0; i < edges.length; i += 400) {
    const [a, b] = [edges[i] * 2, edges[i + 1] * 2],
      x = (nodes[a] + nodes[b]) / 20,
      z = (nodes[a + 1] + nodes[b + 1]) / 20
    if (Math.hypot(x - HOME.x, z - HOME.z) < 1) continue
    assert.ok(!stands(x, z, ways), `the path at ${x}, ${z}`)
    checked++
  }
  assert.ok(checked > 10)
  assert.ok(ways.gap(HOME.x, HOME.z) > WIDE)
})

// The server's side, with a clock of our own.
function group(n) {
  let now = 5000
  const props = new Props(() => now),
    people = Array.from({ length: n }, (_, i) => ({ id: i + 1, x: HOME.x + 1.5, z: HOME.z }))
  for (const p of people) props.enter('g', p)
  const go = (p, k, ...n) => props.act('g', p, k, n)
  return { props, people, go, later: s => (now += s), e: () => props.of('g').e }
}
const grass = () => {
  for (let r = 6; r < 40; r += 2)
    for (let a = 0; a < 6; a += 0.3) {
      const x = HOME.x + Math.sin(a) * r,
        z = HOME.z + Math.cos(a) * r
      if (stands(x, z, ways)) return { x, z }
    }
}

test('one person cannot move the E while others are around, and enough people together can', () => {
  const { people, go, later, e } = group(4),
    [a, b] = people,
    to = grass()
  assert.ok(!go(a, 'e', HOME.x, HOME.z, 0, 1).pass, 'not without holding it')
  go(a, 'lift', 0)
  assert.ok(!go(a, 'e', HOME.x, HOME.z, 0, 1).pass, 'too heavy for one')
  assert.ok(!e().up)
  const [lift] = go(b, 'lift', 0).all
  assert.equal(lift.n[0], 1, 'that place is taken, so they get the next one')
  assert.ok(go(a, 'e', HOME.x, HOME.z, 0, 1).pass)
  // Along the way there, no faster than people carry it.
  const far = Math.hypot(to.x - HOME.x, to.z - HOME.z)
  for (let d = 0; d <= far; d += 0.3) {
    later(0.3 / PACE)
    const k = d / far,
      [x, z] = [HOME.x + (to.x - HOME.x) * k, HOME.z + (to.z - HOME.z) * k]
    for (const p of [a, b]) Object.assign(p, { x, z })
    assert.ok(go(a, 'e', x, z, 0, 1).pass)
  }
  assert.ok(!go(a, 'e', to.x + 60, to.z, 0, 1).pass, 'it does not jump')
  assert.ok(go(a, 'e', to.x, to.z, 0, 0).pass)
  assert.deepEqual([e().x, e().z, e().up], [to.x, to.z, false])
})

test('it is refused on a path and by Indigenous works, and drops back if someone lets go', () => {
  const { props, people, go, later, e } = group(2),
    [a, b] = people
  go(a, 'lift', 0)
  go(b, 'lift', 1)
  go(a, 'e', HOME.x, HOME.z, 0, 1)
  let on
  for (let r = 1; r < 40 && !on; r += 0.5)
    for (let t = 0; t < 6.2; t += 0.2)
      if (ways.gap(HOME.x + Math.sin(t) * r, HOME.z + Math.cos(t) * r) < 0)
        on ??= [HOME.x + Math.sin(t) * r, HOME.z + Math.cos(t) * r]
  later(30)
  assert.ok(go(a, 'e', ...on, 0, 1).pass, 'over a path is fine')
  assert.ok(!go(a, 'e', ...on, 0, 0).pass, 'but it cannot be left there')
  // One lets go: it is back on the last clear spot, and everyone is told.
  const { all } = go(b, 'lift', -1)
  assert.ok(all.some(m => m.k === 'e' && m.n[3] === 0))
  assert.ok(stands(e().x, e().z, ways) && !e().up)
  // Nobody carries it into a quiet area, however long they walk.
  go(b, 'lift', 1)
  const g = props.of('g')
  Object.assign(g.e, { x: 100, z: 45, up: true, at: props.now() })
  later(20)
  assert.ok(!go(a, 'e', 100, 30, 0, 1).pass)
})

test('leaving lets go, and someone new is told where the E is until it goes home', () => {
  const { props, people, go, later, e } = group(2),
    [a, b] = people
  go(a, 'lift', 0)
  go(b, 'lift', 1)
  go(a, 'e', HOME.x, HOME.z, 0, 1)
  props.leave('g', b)
  assert.ok(e().up, 'the one who is left can carry it alone')
  const to = grass()
  later(30)
  Object.assign(a, to)
  assert.ok(go(a, 'e', to.x, to.z, 0, 0).pass)
  go(a, 'lift', -1)
  go(a, 'paint', 3)
  const told = k => props.enter('g', { id: 9, x: 0, z: 0 }).find(m => m.k === k)
  assert.deepEqual(told('e').n.slice(0, 2), [to.x, to.z])
  assert.equal(told('paint').n[0], 3)
  later(DRIES + 1)
  assert.ok(!told('paint'), 'the engineers were back')
  later(STAY)
  assert.ok(!told('e'), 'it is home again')
  assert.ok(!go(a, 'paint', 999).pass)
})
