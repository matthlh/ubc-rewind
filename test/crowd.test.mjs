import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inside, readBuildings, Walls } from '../public/walk/buildings/campus.js'
import {
  bustle,
  changesOn,
  KEPT,
  localTime,
  Network,
  nextChange,
  Plan,
  traffic,
  vancouver,
  wave,
} from '../public/walk/crowd/crowd-plan.js'
import { Crowd, ENTER, LIMP, SIT, Solid, TALK, WALK } from '../public/walk/crowd/crowd-walk.js'
import { inFlatRing } from '../public/walk/engine/lines.js'
import { LINES, NAMES, spoken } from '../public/walk/crowd/crowd-talk.js'
import { file, read, treeList } from './helpers/campus.mjs'
import { twoCrowds, within } from './helpers/two-crowds.mjs'

const paths = read('ubcv.paths'),
  campus = read('ubcv'),
  street = read('ubcv.street'),
  world = read('ubcv.world')
const buildings = readBuildings(campus, world, read('ubcv.scan'))
const net = new Network(paths, buildings)
const trees = treeList()
const walls = new Walls(buildings, trees)
const solid = new Solid(walls),
  plan = new Plan(
    net,
    campus.buildings.features.map(f => f.properties),
    street.stops,
    street.benches,
  )
const indoors = (x, z) =>
  buildings.find(b => x > b.box[0] && x < b.box[1] && z > b.box[2] && z < b.box[3] && inside(b, x, z))
const pools = world.pools.map(([, r]) => r)
const wet = (x, z) => pools.some(ring => inFlatRing(ring, x, z))
// 2026-10-14 is a Wednesday in term
const wed = (h, m) => localTime(2026, 10, 14, h, m),
  sun = (h, m) => localTime(2026, 10, 18, h, m)
const leaving = t => plan.departures(Math.floor(t)).reduce((n, g) => n + g.size, 0)
const over = (t, minutes) => {
  let n = 0
  for (let i = 0; i < minutes; i++) n += leaving(t + i)
  return n / minutes
}

test('the crowd reaches the IKB terrace from the south steps without crossing the glass', () => {
  const b = buildings.find(b => b.id === 'VBL10080')
  const { door, via } = b.hand.approach
  const original = new Network(paths)
  const { node } = net.doors.find(
    d => d.building === b.id && Math.hypot(net.x[d.node] - door[0], net.z[d.node] - door[1]) < 0.3,
  )
  const edge = net.out[net.from[node]],
    other = net.other(edge, node)
  assert.ok(Math.hypot(net.x[other] - via[0], net.z[other] - via[1]) < 0.3)
  assert.equal(paths.edges[4 * edge + 1], original.b[edge])
  assert.equal(net.b.filter((v, i) => v !== original.b[i]).length, 1)
})

test('the path file is small, credited and all in one piece', () => {
  assert.ok(file('ubcv.paths.json').length < 300e3)
  for (const [n] of [...paths.doors, ...paths.benches, ...paths.stops])
    assert.ok(Number.isInteger(n) && n < net.count, 'every door, bench and stop is on the network')
  assert.match(paths.credit, /OpenStreetMap/)
  assert.match(paths.credit, /ODbL|Open Database/)
  const seen = new Uint8Array(net.count),
    queue = [0]
  seen[0] = 1
  while (queue.length) {
    const n = queue.pop()
    for (let k = net.from[n]; k < net.from[n + 1]; k++) {
      const o = net.other(net.out[k], n)
      if (!seen[o]) {
        seen[o] = 1
        queue.push(o)
      }
    }
  }
  assert.equal(
    seen.reduce((a, b) => a + b, 0),
    net.count,
  )
})

test('paths stay out of buildings and fountains', () => {
  let metres = 0,
    wrong = 0
  const link = paths.kinds.indexOf('link')
  for (let e = 0; e < net.edges; e++) {
    if (net.kind[e] === link) continue
    const { x, z } = net,
      a = net.a[e],
      b = net.b[e],
      n = Math.ceil(net.len[e] / 1)
    for (let i = 0; i <= n; i++) {
      metres++
      const px = x[a] + ((x[b] - x[a]) * i) / n,
        pz = z[a] + ((z[b] - z[a]) * i) / n
      if (indoors(px, pz) || wet(px, pz)) wrong++
    }
  }
  assert.ok(wrong / metres < 0.002, `${wrong} of ${metres} m of path are indoors`)
})

test('you can walk between the big buildings, by a sensible route', () => {
  const door = re => {
    const s = plan.sources.find(s => re.test(s.name))
    assert.ok(s, `${re} has a door`)
    return net.doors[s.doors[0]]
  }
  const places = [
    /Student Nest/,
    /Koerner Library/,
    /Barber Learning/,
    /Hebb/,
    /Life Sciences Centre/,
    /Scarfe/,
    /Forest Sciences/,
    /Buchanan/,
    /Orchard Commons/,
  ].map(door)
  for (const a of places)
    for (const b of places)
      if (a !== b) {
        const way = net.walk(a.node, b.node),
          straight = Math.hypot(a.x - b.x, a.z - b.z)
        assert.ok(way, 'there is a way')
        assert.ok(way.metres < straight * 1.8 + 80, `${way.metres.toFixed()} m to go ${straight.toFixed()} m`)
      }
})

test('the clock is Vancouver time, summer and winter', () => {
  assert.equal(vancouver(Date.UTC(2026, 9, 14, 21, 50)), wed(14, 50))
  assert.equal(vancouver(Date.UTC(2025, 0, 15, 22, 50)), localTime(2025, 1, 15, 14, 50)) // BC stopped changing its clocks in 2026, so look at a winter before that
})

test('a wave comes right after 2:50 and is gone 15 minutes later', () => {
  assert.ok(changesOn(Math.floor(wed(0, 0) / 1440)).some(c => c.at === wed(14, 50)))
  const before = over(wed(14, 35), 8),
    peak = over(wed(14, 50), 3),
    after = over(wed(15, 5), 8)
  assert.ok(peak > before * 12, `${before} people a minute before, ${peak} at the peak`)
  assert.ok(after < before * 1.6 + 10 && after > before * 0.5, `${after} a minute afterwards`)
  assert.equal(wave(wed(14, 49)), 0)
  assert.ok(wave(wed(14, 54)) > 0.9)
  assert.equal(wave(wed(15, 5)), 0)
  assert.deepEqual(plan.departures(wed(14, 51)), plan.departures(wed(14, 51)))
})

test('nights are quiet, and no class lets out on Sundays and holidays', () => {
  const day = over(wed(14, 35), 8)
  assert.ok(over(wed(3, 0), 20) < day * 0.15)
  for (const t of [sun(14, 53), localTime(2026, 12, 25, 14, 53), localTime(2026, 11, 11, 14, 53)])
    assert.equal(wave(t), 0)
  const next = nextChange(sun(14, 0))
  assert.equal(Math.floor(next.at / 1440), Math.floor(sun(0, 0) / 1440) + 1)
})

test('days off are as busy as an ordinary day in term, at every hour, and mornings stay empty', () => {
  const daysOff = [
    [2027, 1, 1], // New Year's Day
    [2027, 1, 2], // a Saturday in winter break
    [2027, 1, 4], // a Monday in winter break
    [2026, 10, 18], // a Sunday in term
    [2027, 2, 16], // midterm break
  ]
  for (const day of daysOff) {
    for (let h = 0; h < 24; h++) assert.equal(bustle(localTime(...day, h, 30)), bustle(wed(h, 30)), `${day} at ${h}:30`)
    assert.ok(bustle(localTime(...day, 6)) < 0.15)
    assert.ok(bustle(localTime(...day, 8)) < bustle(localTime(...day, 10)))
    assert.deepEqual(changesOn(Math.floor(localTime(...day) / 1440)), [])
  }
  // Exams and summer keep their own weekdays.
  assert.ok(Math.abs(bustle(localTime(2026, 12, 15, 13)) - 0.7) < 1e-9)
  assert.ok(Math.abs(bustle(localTime(2027, 6, 2, 13)) - 0.775) < 1e-9)
})

test('cars still thin out on days off', () => {
  assert.equal(traffic(wed(13, 0)), 1)
  assert.equal(traffic(localTime(2027, 1, 1, 13)), 0.4)
  assert.equal(traffic(localTime(2027, 1, 4, 13)), 0.5)
  assert.equal(traffic(localTime(2027, 2, 6, 13)), 0.48)
  assert.equal(traffic(sun(13, 0)), 0.42)
})

test('no class lets out during exams, and the next one is after the break', () => {
  const exam = localTime(2026, 12, 15, 14, 53) // a Tuesday
  assert.equal(wave(exam), 0)
  assert.ok(over(exam, 8) > 1, 'but people are about')
  const day = Math.floor(localTime(2027, 1, 5) / 1440)
  for (const t of [exam, localTime(2026, 12, 26, 14, 0)]) assert.equal(Math.floor(nextChange(t).at / 1440), day)
})

test('nobody walks into a wall or a fountain, and the crowd swells and clears', () => {
  for (const [x, z] of [
    [-10, 100],
    [60, 250],
  ]) {
    const crowd = new Crowd(net, plan, solid),
      me = { x, z, speed: 0 },
      shown = []
    let t = wed(14, 48)
    const run = seconds => {
        for (let i = 0; i < seconds * 15; i++) crowd.step(1 / 15, (t += 1 / 900), me)
      },
      inWall = p => p.alive && p.mode === WALK && (indoors(p.x, p.z) || wet(p.x, p.z))
    for (let m = 0; m < 20; m++) {
      run(59)
      // Far away, where they think less often, someone may brush a corner. A second later they are past it.
      const brushed = crowd.people.filter(inWall)
      run(1)
      assert.ok(!brushed.some(inWall), 'nobody is stuck')
      shown.push(crowd.people.length)
      for (const p of crowd.people) assert.ok(Number.isFinite(p.x + p.z + p.yaw))
    }
    assert.ok(Math.max(...shown) > shown[0] * 2.5, shown.join(' '))
    assert.ok(Math.max(...shown) <= 300)
    assert.ok(shown.at(-1) < Math.max(...shown) * 0.6, shown.join(' '))
  }
})

test('a lower graphics level thins the crowd from far away, a few at a time', () => {
  const crowd = new Crowd(net, plan, solid, { most: 300 }),
    me = { x: -90, z: -190, speed: 0 }
  let t = wed(14, 55)
  const run = seconds => {
    for (let i = 0; i < seconds * 15; i++) crowd.step(1 / 15, (t += 1 / 900), me)
  }
  run(5)
  assert.ok(crowd.people.length > 200, `${crowd.people.length} to begin with`)
  crowd.most = 120
  let last = new Map(crowd.people.map(p => [p.id, p]))
  for (let i = 0; i < 50 * 15; i++) {
    const seen = new Map([...last].map(([id, p]) => [id, { fade: p.fade, d2: p.d2, mode: p.mode, leaving: p.leaving }]))
    run(1 / 15)
    const now = new Set(crowd.people.map(p => p.id))
    for (const [id, p] of seen)
      if (!now.has(id) && p.leaving && p.d2 < 200 ** 2 && p.mode !== ENTER) {
        assert.ok(p.fade < 0.1, 'they fade before they go')
        assert.ok(p.d2 > 50 ** 2, 'nobody close by goes')
      }
    last = new Map(crowd.people.map(p => [p.id, p]))
  }
  assert.ok(crowd.people.length <= 125, `${crowd.people.length} 50 seconds later`)
  assert.ok(crowd.people.length > 60, `${crowd.people.length} are left`)
  crowd.most = 300
  const few = crowd.people.length
  run(20)
  assert.ok(crowd.people.length > few, 'and it fills up again')
})

test('someone knocked over gets up where they landed and carries on', () => {
  const crowd = new Crowd(net, plan, solid),
    me = { x: -90, z: -190, speed: 0 }
  let t = wed(14, 52)
  crowd.step(0.05, t, me)
  const p = crowd.people.find(p => p.mode === WALK && p.d2 < 3600)
  crowd.fall(p)
  const { x, z } = p
  for (let i = 0; i < 40; i++) crowd.step(0.05, (t += 0.05 / 60), me)
  assert.equal(p.mode, LIMP)
  assert.deepEqual([p.x, p.z], [x, z])
  crowd.rise(p, x + 1.5, z)
  for (let i = 0; i < 400; i++) crowd.step(0.05, (t += 0.05 / 60), me)
  assert.notEqual(p.mode, LIMP)
  assert.ok(Math.hypot(p.x - x - 1.5, p.z - z) > 3, 'walked on')
})

test('a shove never puts someone who is standing about through a wall', () => {
  const crowd = new Crowd(net, plan, solid),
    me = { x: -90, z: -190, speed: 0 }
  let t = wed(14, 52),
    tried = 0
  crowd.step(0.05, t, me)
  const p = crowd.people.find(p => p.mode === WALK)
  for (const b of buildings) {
    const w = b.walls.find(w => w.len > 12)
    if (!w) continue
    const x = (w.a.x + w.b.x) / 2 + w.nx * 0.45,
      z = (w.a.y + w.b.y) / 2 + w.nz * 0.45
    if (indoors(x, z)) continue
    Object.assign(p, { x, z, tx: x, tz: z, face: 0, mode: TALK, until: Infinity, wx: 0, wz: 0, vx: 0, vz: 0 })
    crowd.nudge(p, -w.nx * 3.4, -w.nz * 3.4)
    for (let i = 0; i < 60; i++) {
      crowd.steer(p, 1 / 60, null)
      p.x += p.vx / 60
      p.z += p.vz / 60
    }
    crowd.steer(p, 1 / 60, null)
    assert.ok(!indoors(p.x, p.z), `inside ${b.name}`)
    if (++tried > 60) break
  }
  assert.ok(tried > 40)
})

test('people react in a few words, and every line fits in a bubble', () => {
  assert.deepEqual(Object.keys(LINES).sort(), ['blocked', 'bump', 'dodge', 'runby', 'stumble', 'up', 'witness'])
  for (const [kind, list] of Object.entries(LINES)) {
    assert.ok(list.length > 0, kind)
    assert.equal(new Set(list).size, list.length, kind)
    for (const s of list) assert.ok(typeof s === 'string' && s.length > 0 && s.length <= 100 && !/[—–]/.test(s), s)
  }
  assert.ok(NAMES.length > 20)
})

test('someone you talk to stops, turns to you, and then walks on', () => {
  const crowd = new Crowd(net, plan, solid),
    me = { x: -90, z: -190, speed: 0 }
  let t = wed(14, 52)
  const run = n => {
    for (let i = 0; i < n; i++) crowd.step(0.05, (t += 0.05 / 60), me)
  }
  run(20)
  const p = crowd.people.filter(p => p.mode === WALK && p.group.size === 1).sort((a, b) => a.d2 - b.d2)[0]
  assert.ok(crowd.chat(p, 6))
  run(20)
  const { x, z } = p
  run(80)
  assert.ok(Math.hypot(p.x - x, p.z - z) < 0.3, 'stood still')
  const off = p.yaw - Math.atan2(p.x - me.x, p.z - me.z)
  assert.ok(Math.cos(off) > 0.95, 'faced you')
  run(300)
  assert.ok(Math.hypot(p.x - x, p.z - z) > 3 || p.gone, 'walked on')
  crowd.fall(p)
  assert.equal(crowd.chat(p, 6), false)
})

test('someone who went out of range can come back in another group without vanishing', () => {
  const crowd = new Crowd(net, plan, solid),
    me = { x: -90, z: -190, speed: 0 }
  let t = wed(14, 52)
  const step = () => crowd.step(0.05, (t += 0.05 / 60), me)
  for (let i = 0; i < 20; i++) step()
  // The two furthest groups, so neither is about to walk in through a door.
  const [first, second] = [...new Set(crowd.people.toSorted((a, b) => b.d2 - a.d2).map(p => p.group))]
  crowd.part(second)
  crowd.part(first)
  const left = crowd.spare.length
  first.over = false
  crowd.turnIntoPeople(first)
  assert.ok(crowd.spare.length < left, 'made of people who were there before')
  const back = crowd.people.slice(-first.size).map(p => p.id)
  step()
  for (const id of back)
    assert.ok(
      crowd.people.some(p => p.id === id),
      'still there on the next step',
    )
})

test('someone pushed off a bench leaves the seat free and walks away', () => {
  const crowd = new Crowd(net, plan, solid)
  let t = wed(12, 20),
    p = null
  for (const s of plan.seats) {
    const me = { x: s.x, z: s.z, speed: 0 }
    crowd.step(0.05, (t += 0.01), me)
    for (let i = 0; i < 30; i++) crowd.step(0.1, (t += 0.1 / 60), me)
    p = crowd.people.find(p => p.mode === SIT)
    if (!p) continue
    const { x, z } = p
    crowd.fall(p)
    crowd.rise(p, x + 1.2, z)
    for (let i = 0; i < 100; i++) crowd.step(0.05, (t += 0.05 / 60), me)
    assert.notEqual(p.mode, SIT)
    break
  }
  assert.ok(p, 'somebody was sitting on a bench at lunch')
})

test('nobody picks the bench the guide sits on, and everyone else picks the bench they would have without a guide', () => {
  const free = new Plan(net, campus.buildings.features.map(f => f.properties), street.stops, street.benches), // prettier-ignore
    kept = plan.seats.findIndex(s => s.x === KEPT.x && s.z === KEPT.z)
  assert.ok(kept >= 0)
  assert.equal(plan.seats.length, net.benches.length)
  free.kept = -1
  let spared = 0
  plan.sources.forEach((_, i) => {
    for (let u = 0; u < 1; u += 0.01) {
      const want = free.bench(i, u)
      assert.equal(plan.bench(i, u), want === kept ? -1 : want)
      if (want === kept) spared++
    }
  })
  assert.ok(spared > 0, 'some would have sat there')
})

const EXCHANGE = plan.halts.find(h => /Exchange/.test(h.name))
test('two players side by side see the same students in the same places', () => {
  const spots = [
    ['the Nest', { x: -90, z: -190 }, 0],
    ['Main Mall', { x: -10, z: 100 }, 240],
    ['the bus loop', EXCHANGE, 0],
  ]
  for (const [name, { x, z }, late] of spots) {
    const { crowds, gaps } = twoCrowds({
      net,
      plan,
      solid,
      from: wed(12, 48),
      minutes: 10,
      players: [
        { x, z, fps: 60, turns: 12, faces: 0.6 },
        { x: x + 10, z: z + 8, fps: 23, turns: 12, faces: 2.5, late },
      ],
    })
    assert.ok(gaps.length > 1000, `${name}: only ${gaps.length} to compare`)
    const same = within(gaps, 1.5)
    assert.ok(same > 0.9, `${name}: ${Math.round(same * 100)}% within 1.5 m`)
    const [here, there] = crowds.map(c => new Map(c.people.map(p => [p.id, p])))
    for (const [id, p] of here) {
      const q = there.get(id)
      if (q) assert.deepEqual([p.look, p.slot, p.group.seed], [q.look, q.slot, q.group.seed], 'an id is one student')
    }
  }
})

test('a student who was held up for a while is soon back where everyone else sees them', () => {
  const at = { x: -10, z: 100 }
  let held = 0
  const { gaps } = twoCrowds({
    net,
    plan,
    solid,
    from: wed(12, 52),
    minutes: 6,
    players: [
      { ...at, fps: 60 },
      { x: at.x + 6, z: at.z, fps: 30 },
    ],
    // One of them stops somebody new every 20 seconds, and the other browser never hears of it.
    act([crowd], second) {
      if (second % 20) return
      const p = crowd.people.filter(p => p.mode === WALK).sort((a, b) => a.d2 - b.d2)[0]
      if (p && crowd.chat(p, 7)) held++
    },
  })
  assert.ok(held > 5)
  assert.ok(within(gaps, 1.5) > 0.9, `${Math.round(within(gaps, 1.5) * 100)}% within 1.5 m`)
})

test('students walk around every player, not only you', () => {
  const me = { x: -10, z: 100, speed: 0 }
  const run = (others, see) => {
    const crowd = new Crowd(net, plan, solid)
    let t = wed(14, 52)
    for (let i = 0; i < 240 * 20; i++) {
      crowd.step(1 / 20, (t += 1 / 1200), me, others)
      for (const p of crowd.people) if (p.mode === WALK && p.d2 > 25 && p.d2 < 400) see(p)
    }
  }
  // Somebody stands where most of them walk.
  const trodden = new Map(),
    spot = p => `${Math.round(p.x)} ${Math.round(p.z)}`
  run([], p => trodden.set(spot(p), (trodden.get(spot(p)) ?? 0) + 1))
  const [x, z] = [...trodden]
    .sort((a, b) => b[1] - a[1])[0][0]
    .split(' ')
    .map(Number)
  const through = others => {
    let n = 0
    run(others, p => Math.hypot(p.x - x, p.z - z) < 0.4 && n++)
    return n
  }
  const alone = through([]),
    stood = through([{ x, z, speed: 0 }])
  assert.ok(alone > 50, `${alone}`)
  assert.ok(stood < alone * 0.3, `${stood} of ${alone}`)
})

test('buildings are named the way people say them', () => {
  assert.equal(spoken('Totem Park Residence - Haida/Salish House'), 'Totem Park Residence')
  assert.equal(spoken('AMS Student Nest'), 'the Nest')
  assert.equal(spoken('The Leonard S. Klinck Building'), 'the Leonard S. Klinck Building')
})
