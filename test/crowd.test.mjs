import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { inside, readBuildings, Walls } from '../public/walk/campus.js'
import { changesOn, localTime, Network, nextChange, Plan, vancouver, wave } from '../public/walk/crowd-plan.js'
import { Crowd, LIMP, SIT, Solid, TALK, WALK } from '../public/walk/crowd-walk.js'
import { chatter, LINES, NAMES, spoken } from '../public/walk/crowd-talk.js'

const at = name => new URL(`../public/campuses/${name}`, import.meta.url),
  read = name => JSON.parse(readFileSync(at(name)))
const file = read('ubcv.paths.json'),
  campus = read('ubcv.json'),
  street = read('ubcv.street.json'),
  net = new Network(file),
  world = read('ubcv.world.json')
const buildings = readBuildings(campus, world, read('ubcv.scan.json'))
const packed = gunzipSync(readFileSync(at('ubcv.trees.gz'))),
  ints = new Int16Array(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length)),
  trees = []
for (let i = 0; i < ints.length; i += 4) trees.push([ints[i] / 10, ints[i + 1] / 10, ints[i + 2] / 10])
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
const wet = (x, z) =>
  pools.some(r => {
    let hit = false
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i])
        hit = !hit
    return hit
  })
// 2026-10-14 is a Wednesday in term
const wed = (h, m) => localTime(2026, 10, 14, h, m),
  sun = (h, m) => localTime(2026, 10, 18, h, m)
const leaving = t => plan.departures(Math.floor(t)).reduce((n, g) => n + g.size, 0)
const over = (t, minutes) => {
  let n = 0
  for (let i = 0; i < minutes; i++) n += leaving(t + i)
  return n / minutes
}

test('the path file is small, credited and all in one piece', () => {
  assert.ok(statSync(at('ubcv.paths.json')).size < 300e3)
  for (const [n] of [...file.doors, ...file.benches, ...file.stops])
    assert.ok(Number.isInteger(n) && n < net.count, 'every door, bench and stop is on the network')
  assert.match(file.credit, /OpenStreetMap/)
  assert.match(file.credit, /ODbL|Open Database/)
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
  const link = file.kinds.indexOf('link')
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

test('nights, Sundays and holidays are quiet, but somebody is about', () => {
  const day = over(wed(14, 35), 8)
  assert.ok(over(wed(3, 0), 20) < day * 0.15)
  assert.ok(over(sun(14, 48), 20) < day * 0.6 && over(sun(14, 48), 20) > 1)
  for (const t of [sun(14, 53), localTime(2026, 12, 25, 14, 53), localTime(2026, 11, 11, 14, 53)])
    assert.equal(wave(t), 0)
  const next = nextChange(sun(14, 0))
  assert.equal(Math.floor(next.at / 1440), Math.floor(sun(0, 0) / 1440) + 1)
})

test('no class lets out during exams, and the next one is after the break', () => {
  const exam = localTime(2026, 12, 15, 14, 53) // a Tuesday
  assert.equal(wave(exam), 0)
  assert.ok(over(exam, 8) > over(localTime(2026, 12, 25, 14, 53), 8), 'but people are about')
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
    let t = wed(14, 48),
      trapped = 0
    for (let m = 0; m < 15; m++) {
      for (let i = 0; i < 900; i++) {
        t += 1 / 900
        crowd.step(1 / 15, t, me)
      }
      shown.push(crowd.people.length)
      for (const p of crowd.people) {
        assert.ok(Number.isFinite(p.x + p.z + p.yaw))
        if (p.mode === WALK && (indoors(p.x, p.z) || wet(p.x, p.z))) trapped++
      }
    }
    assert.equal(trapped, 0)
    assert.ok(Math.max(...shown) > shown[0] * 3, shown.join(' '))
    assert.ok(Math.max(...shown) <= 300)
    assert.ok(shown.at(-1) < Math.max(...shown) * 0.5, shown.join(' '))
  }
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
    const { held, spot, x, z } = p
    crowd.fall(p)
    assert.equal(crowd.taken.get(held) & (1 << spot), 0)
    crowd.rise(p, x + 1.2, z)
    for (let i = 0; i < 100; i++) crowd.step(0.05, (t += 0.05 / 60), me)
    assert.notEqual(p.mode, SIT)
    break
  }
  assert.ok(p, 'somebody was sitting on a bench at lunch')
})

test('what people tell you is short, true to where they are going, and ends', () => {
  const place = { name: 'the Nest', far: 120, way: 'north' }
  for (const s of plan.sources)
    for (const seed of [0, 1, 2, 3]) {
      const lines = chatter({ name: 'Mei', doing: 'walk', going: s.name, place, change: '2:50 pm', seed })
      assert.ok(lines.length >= 3 && lines.length <= 4)
      assert.equal(new Set(lines).size, lines.length)
      assert.equal(lines.at(-1), 'See you around.')
      for (const l of lines) assert.ok(l.length <= 110 && !/[—–]|undefined|null| {2}/.test(l), l)
    }
  assert.equal(spoken('Totem Park Residence - Haida/Salish House'), 'Totem Park Residence')
  assert.equal(spoken('AMS Student Nest'), 'the Nest')
  assert.equal(spoken('The Leonard S. Klinck Building'), 'the Leonard S. Klinck Building')
  assert.ok(chatter({ name: 'Mei', doing: 'walk', going: '' })[0].endsWith('to the bus.'))
  assert.ok(chatter({ name: 'Mei', doing: 'sit' }).length >= 3)
})
