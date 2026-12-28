// The buildings you can walk into: in through the door, round every room, and out again.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildings as read, land as ground } from './helpers/campus.mjs'
import { Walls } from '../public/walk/buildings/campus.js'
import { footing } from '../public/walk/ground/edge-logic.js'
import { buildInside } from '../public/walk/buildings/inside-build.js'
import { Flight } from '../public/walk/play/items-logic.js'
import { RUN, WALK } from '../public/walk/people/pace.js'
import { makePerson } from '../public/walk/people/people.js'
import { measure, Rag, startPoints } from '../public/walk/people/shove.js'
import { INSIDES } from '../public/walk/buildings/inside-data.js'
import { cutGround, cutOut, layFloors, met, PIECES } from '../public/walk/buildings/inside-logic.js'

const land = ground(),
  buildings = read()
layFloors(land, buildings)
const walls = new Walls(buildings, []),
  open = buildings.filter(b => b.indoors),
  ladha = open.find(b => b.id === 'VBL10163'),
  inn = ladha.indoors,
  R = 0.38 // how wide you are, as in you.js

// Walks from spot to spot in the plan, the way you.js does it. Gives where it ended up, in the plan.
function walk(path, { pace = WALK } = {}) {
  const [x, z] = inn.out(...path[0]),
    pos = { x, z }
  for (const goal of path.slice(1)) {
    const [gx, gz] = inn.out(...goal)
    for (let i = 0; i < 1200 && Math.hypot(gx - pos.x, gz - pos.z) > 0.12; i++) {
      const d = Math.hypot(gx - pos.x, gz - pos.z),
        step = Math.min(pace / 60, d),
        was = { ...pos }
      walls.step(pos, ((gx - pos.x) / d) * step, ((gz - pos.z) / d) * step, R, buildings, 2026)
      if (!footing(land, was, pos)) Object.assign(pos, was)
    }
  }
  return inn.plan(pos.x, pos.z)
}
const reached = (at, goal, what) =>
  assert.ok(Math.hypot(at[0] - goal[0], at[1] - goal[1]) < 0.2, `${what}: stopped at ${at.map(v => v.toFixed(2))}`)
const room = ([x, z]) => inn.room(x, z)?.id ?? null

const STREET = [32, 13],
  BY_2055 = [21.4, 12.6],
  PORCH = [17.5, 12.5],
  IN_104 = [20.85, 8],
  TO_104 = [STREET, ...[BY_2055, [18.2, 12.53], PORCH, [17.5, 11.3], [18.9, 9.9], [19.3, 7.95]], IN_104],
  BY_MALL = [STREET, [29, 4.6], [27, 4.66], [23, 4.8], [21.9, 5.9], [19.5, 6.1], [19.3, 7.95], IN_104]

test('you can walk from the street into room 104 and back, by either door', () => {
  for (const [path, name] of [
    [TO_104, 'the door on the south side'],
    [BY_MALL, 'the door on East Mall'],
  ]) {
    const at = walk(path)
    reached(at, IN_104, name)
    assert.equal(room(at), '104')
    const back = walk([...path].reverse())
    reached(back, STREET, `back by ${name}`)
    assert.equal(room(back), null)
  }
  // Running too.
  reached(walk(TO_104, { pace: RUN }), IN_104, 'at a run')
})

test('room 104 is labelled 104, beside its door', () => {
  for (const id of ['103', '104', '105']) {
    const d = inn.table.doors.find(d => d.label === id),
      [x0, x1, z0, z1] = d.gap,
      beside = [
        [x0 - 0.3, (z0 + z1) / 2],
        [x1 + 0.3, (z0 + z1) / 2],
        [(x0 + x1) / 2, z0 - 0.3],
        [(x0 + x1) / 2, z1 + 0.3],
      ].map(room)
    assert.ok(beside.includes(id), `the door marked ${id} opens into ${beside}`)
    assert.ok(Math.hypot(d.plate[0] - (x0 + x1) / 2, d.plate[1] - (z0 + z1) / 2) < 1.2)
  }
})

test('the rooms have what the student society says is in them', () => {
  const inside = id => inn.furniture.filter(f => room([f.px, f.pz]) === id)
  assert.equal(inside('103').filter(f => f.kind === 'chair').length, 8)
  assert.equal(inside('104').filter(f => f.kind === 'chair').length, 8)
  assert.equal(inside('105').filter(f => f.kind === 'chair').length, 5)
})

test('walls stop you from both sides, at any speed', () => {
  let n = 1
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647
  for (const { r } of inn.solids) {
    const [x0, x1, z0, z1] = r
    for (let k = 0; k < 12; k++) {
      // From just off one side, run at the other.
      const across = k % 2 ? 'x' : 'z',
        u = random(),
        from = across === 'x' ? [x0 - 0.6, z0 + (z1 - z0) * u] : [x0 + (x1 - x0) * u, z0 - 0.6],
        to = across === 'x' ? [x1 + 0.6, from[1]] : [from[0], z1 + 0.6],
        [a, b] = k % 4 < 2 ? [from, to] : [to, from],
        [x, z] = inn.out(...a),
        [gx, gz] = inn.out(...b),
        pos = { x, z },
        d = Math.hypot(gx - x, gz - z)
      if (inn.solid(...a)) continue
      for (let i = 0; i < 60; i++) {
        walls.step(pos, ((gx - x) / d) * 0.12, ((gz - z) / d) * 0.12, R, buildings, 2026)
        const [px, pz] = inn.plan(pos.x, pos.z)
        assert.ok(!inn.solid(px, pz), `in the wall at ${px.toFixed(2)}, ${pz.toFixed(2)}`)
      }
    }
  }
})

test('a ball thrown indoors never goes through a wall', () => {
  let n = 11
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647,
    world = {
      ground: (x, z) => land.at(x, z),
      block(p, r) {
        const off = inn.stop(p, r),
          lid = inn.lid(p.x, p.z)
        if (p.y <= lid - r) return off
        p.y = lid - r
        return off ?? [0, -1, 0]
      },
    }
  for (let k = 0; k < 400; k++) {
    const at = [random() * 26, random() * 12],
      near = inn.solids.some(({ r }) => at[0] > r[0] - R && at[0] < r[1] + R && at[1] > r[2] - R && at[1] < r[3] + R)
    if (!inn.room(...at) || near) continue
    const [x, z] = inn.out(...at),
      a = random() * Math.PI * 2,
      fast = 4 + random() * 15,
      f = new Flight('basketball', x, inn.y + 1.5, z, Math.cos(a) * fast, random() * 6 - 1, Math.sin(a) * fast)
    let was = at
    for (let i = 0; i < 900 && !f.still; i++) {
      f.step(world)
      const to = inn.plan(f.x, f.z)
      for (const { r, look } of inn.solids)
        if (look !== 'rope') assert.equal(met(r, was, to), null, `through the ${look} at ${to.map(v => v.toFixed(2))}`)
      was = to
    }
  }
})

test('someone knocked over indoors stays on their side of the wall', () => {
  const place = { at: (x, z) => land.at(x, z), near: () => ({ walls: [], trunks: [], indoors: inn }) }
  for (const spot of [IN_104, [19.4, 5.2], PORCH])
    for (let k = 0; k < 16; k++) {
      const [x, z] = inn.out(...spot),
        body = makePerson(7)
      body.position.set(x, inn.y, z)
      body.rotation.y = k
      const shape = measure(body),
        rag = new Rag(shape, startPoints(body, shape), place),
        a = (k * Math.PI) / 8
      rag.throw(Math.cos(a) * 11, 2, Math.sin(a) * 11, 0.3)
      let was = spot
      for (let i = 0; i < 400 && !rag.calm; i++) {
        rag.run(1 / 60)
        const p = rag.p,
          to = inn.plan((p[3] + p[6] + p[9] + p[12]) / 4, (p[5] + p[8] + p[11] + p[14]) / 4)
        for (const { r, look } of inn.solids)
          assert.equal(met(r, was, to), null, `through the ${look} at ${to.map(v => v.toFixed(2))}`)
        was = to
      }
      for (let i = 0; i < rag.p.length; i += 3) {
        assert.ok(!inn.solid(...inn.plan(rag.p[i], rag.p[i + 2])), 'a limb was left in a wall')
        assert.ok(rag.p[i + 1] < inn.lid(rag.p[i], rag.p[i + 2]))
      }
    }
})

test('nowhere inside traps you, and you never end up behind the walls', () => {
  // Spread out from the door in small steps, as someone trying every way would.
  const seen = new Map(),
    G = 0.25,
    key = ([x, z]) => `${Math.round(x / G)},${Math.round(z / G)}`,
    queue = [PORCH],
    go = (from, dx, dz) => {
      const [x, z] = inn.out(...from),
        [wx, wz] = inn.way(dx, dz),
        pos = { x, z }
      for (let i = 0; i < 4; i++) walls.step(pos, (wx * G) / 4, (wz * G) / 4, R, buildings, 2026)
      return inn.plan(pos.x, pos.z)
    }
  seen.set(key(PORCH), PORCH)
  const rooms = new Set()
  while (queue.length) {
    const at = queue.pop()
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const to = go(at, dx, dz)
      if (to[0] < -3 || to[0] > 32 || to[1] < -3 || to[1] > 18 || seen.has(key(to))) continue
      seen.set(key(to), to)
      queue.push(to)
      const r = room(to)
      if (r) rooms.add(r)
      if (inn.covers(...to))
        assert.ok(r || inn.gaps.some(g => to[0] >= g[0] - 0.01 && to[0] <= g[1] + 0.01), `loose at ${to}`)
    }
  }
  assert.deepEqual([...rooms].sort(), ['103', '104', '105', 'lobby', 'porch', 'study'])
  // From every spot it found indoors there is a way to move.
  for (const at of seen.values()) {
    if (!room(at)) continue
    const most = Math.max(
      ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => {
        const to = go(at, Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4))
        return Math.hypot(to[0] - at[0], to[1] - at[1])
      }),
    )
    assert.ok(most > 0.1, `stuck at ${at.map(v => v.toFixed(2))}`)
  }
})

test('the floor is flat inside, and meets the ground at both doors', () => {
  for (const r of inn.rooms)
    for (const [x0, x1, z0, z1] of r.parts)
      for (const [x, z] of [
        [x0 + 0.1, z0 + 0.1],
        [x1 - 0.1, z1 - 0.1],
      ])
        assert.equal(land.at(...inn.out(x, z)), inn.y)
  for (const { gap } of inn.exits) {
    const z = (gap[2] + gap[3]) / 2
    let was = inn.y
    for (let x = gap[0]; x < gap[1] + 3; x += 0.05) {
      const y = land.at(...inn.out(x, z))
      assert.ok(Math.abs(y - was) < 0.03, `a step of ${(y - was).toFixed(2)} m at ${x.toFixed(2)}`)
      was = y
    }
  }
  // And away from the doors the ground is what it always was.
  assert.equal(land.at(...inn.out(30, 9)), land.bare(...inn.out(30, 9)))
})

test('every seat can be reached, and has room round it', () => {
  for (const s of inn.seats) {
    const [px, pz] = inn.plan(s.x, s.z)
    assert.ok(!inn.solid(px, pz), `a seat in a wall at ${px}, ${pz}`)
    assert.equal(inn.seatAt(s.x, s.z), s.high)
    const near = [0, 1, 2, 3, 4, 5, 6, 7].some(k => {
      const at = { x: s.x + Math.cos((k * Math.PI) / 4) * 0.7, z: s.z + Math.sin((k * Math.PI) / 4) * 0.7 },
        was = { ...at }
      walls.step(at, 0, 0, R, buildings, 2026)
      return Math.hypot(at.x - was.x, at.z - was.z) < 0.25 && inn.open(at.x, at.z)
    })
    assert.ok(near, `nobody can get to the seat at ${px}, ${pz}`)
  }
  assert.equal(inn.seat(...inn.out(...IN_104), 0.1), null)
  // Someone sitting there leaves the next one along.
  const [x, z] = inn.out(22.1, 8.7),
    first = inn.seat(x, z, 1.5),
    next = inn.seat(x, z, 1.5, (a, b) => a === first.x && b === first.z)
  assert.ok(next && (next.x !== first.x || next.z !== first.z))
})

test('only the inside counts as inside', () => {
  assert.ok(!walls.within(...inn.out(...IN_104), buildings, 2026), 'someone in 104 is not in the way')
  assert.ok(walls.within(...inn.out(3, 4), buildings, 2026), 'behind the closed doors is')
  assert.equal(inn.lid(...inn.out(...STREET)), Infinity)
  assert.ok(inn.lid(...inn.out(...IN_104)) < inn.y + 3)
})

test('the ground is cut away under a floor, and nowhere else', () => {
  const n = 9,
    position = [],
    normal = [],
    index = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      position.push(i, i * 0.1, j)
      normal.push(0, 1, 0)
      if (i + 1 < n && j + 1 < n) {
        const a = i * n + j
        index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
      }
    }
  const hole = [
      [2.3, 2.4],
      [5.6, 2.4],
      [5.6, 4.7],
      [2.3, 4.7],
    ],
    cut = cutGround({ position, normal, index }, [hole]),
    area = ({ position: p, index: t }) => {
      let sum = 0
      for (let i = 0; i < t.length; i += 3) {
        const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3],
          k = (p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a])
        assert.ok(k < 0, 'a triangle was turned over')
        sum -= k / 2
      }
      return sum
    }
  assert.ok(Math.abs(area(cut) - (64 - 3.3 * 2.3)) < 0.01)
  for (let i = 0; i < cut.position.length; i += 3)
    assert.ok(Math.abs(cut.position[i + 1] - cut.position[i] * 0.1) < 1e-5, 'the slope was lost')
  assert.deepEqual(
    cutOut([0, 4, 0, 4], [[1, 2, 1, 2]]).reduce((s, [a, b, c, d]) => s + (b - a) * (d - c), 0),
    15,
  )
})

test('everything inside can be drawn, is lit, and is not too much', async () => {
  const { out, glass, words } = await buildInside(inn)
  assert.ok(out.position.length / 9 < 26000, `${out.position.length / 9} triangles`)
  assert.equal(out.position.length / 3, out.lit.length / 4)
  assert.ok(out.lit.every(v => v >= 0 && v < 6))
  assert.ok(out.position.every(Number.isFinite) && glass.position.every(Number.isFinite))
  for (const id of ['103', '104', '105', 'EXIT', '2055 EAST MALL']) assert.ok(words.some(w => w.text === id))
  for (const t of Object.values(INSIDES))
    for (const [kind] of t.furniture)
      assert.ok(kind in PIECES || ['screen', 'whiteboard', 'sockets', 'exit'].includes(kind), kind)
})
