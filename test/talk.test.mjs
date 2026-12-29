// What students say: that it varies, that it is true, and that some things are never said.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readBuildings, Walls } from '../public/walk/buildings/campus.js'
import { changesOn, localTime, Network, Plan, sayTime } from '../public/walk/crowd/crowd-plan.js'
import { Crowd, QUEUE, SIT, Solid, TALK, WALK } from '../public/walk/crowd/crowd-walk.js'
import { LINES, NAMES, spoken, stopped, studies, today, UNNAMED, Voices } from '../public/walk/crowd/crowd-talk.js'
import { BYE, EXCHANGES, HELLO, MORE, OPEN, PLACE, TIPS } from '../public/walk/crowd/crowd-lines.js'
import { partOfYear } from '../public/walk/crowd/term-dates.js'
import { chance } from '../public/walk/engine/maths.js'
import { student } from '../public/walk/crowd/students.js'
import { read, treeList } from './helpers/campus.mjs'

const campus = read('ubcv'),
  street = read('ubcv.street'),
  world = read('ubcv.world'),
  spots = read('ubcv.spots'),
  net = new Network(read('ubcv.paths')),
  props = campus.buildings.features.map(f => f.properties),
  plan = new Plan(net, props, street.stops, street.benches)
const trees = treeList()
const solid = new Solid(new Walls(readBuildings(campus, world, read('ubcv.scan')), trees))
const places = Array.from({ length: 14 }, (_, i) => ({
  name: spots.places[i].name,
  far: 80 + i * 40,
  way: ['north', 'east', 'south', 'west'][i % 4],
}))

// Half an hour on Main Mall from `start`, talking to whoever is closest and new every 20 seconds.
function halfHour(start, seed, each) {
  const crowd = new Crowd(net, plan, solid),
    voices = new Voices(plan, props, { random: chance(seed) }),
    met = new Set()
  let t = start,
    talks = 0
  for (let s = 0; s < 1800; s += 0.25) {
    // Up and down between the Nest end and the fountain, at a walk.
    const u = Math.abs(((s / 280) % 2) - 1),
      me = { x: -60 - 60 * u, z: -230 + 330 * u, speed: 1.3 }
    crowd.step(0.25, (t += 0.25 / 60), me)
    if (s % 20) continue
    const p = crowd.people
      .filter(p => !met.has(p.id) && [WALK, TALK, SIT, QUEUE].includes(p.mode) && p.group)
      .sort((a, b) => a.d2 - b.d2)[0]
    if (!p) continue
    met.add(p.id)
    p.called = NAMES[p.look % NAMES.length]
    const doing = p.mode === SIT ? 'sit' : p.mode === TALK ? 'talk' : p.mode === QUEUE ? 'queue' : 'walk',
      f = voices.facts(p, { day: today(t), doing, places, look: student(p.look % 64) })
    talks++
    each({ f, p, s, t, voices, me })
  }
  return talks
}
const plain = s => s.replace(/^.*?(I’m [A-Z][a-z]+|nice to meet you)\. /, '')
const WHEN = {
  'a Tuesday at lunch': localTime(2026, 10, 13, 12, 10),
  'a Wednesday evening': localTime(2026, 11, 18, 19, 0),
  'a Saturday': localTime(2027, 2, 6, 13, 0),
  exams: localTime(2026, 12, 15, 11, 0),
  'winter break': localTime(2026, 12, 28, 13, 0),
}

test('nobody near you repeats what you have just heard', () => {
  for (const [name, start] of Object.entries(WHEN)) {
    const said = new Map()
    let lines = 0,
      again = 0
    const talks = halfHour(start, 5, ({ f, s, voices }) => {
      for (const l of voices.chat(f, s).map(plain)) {
        lines++
        if (s - (said.get(l) ?? -1e9) < 900) again++
        said.set(l, s)
      }
      const two = voices.exchange(f, s)
      if (two) assert.ok(two.length >= 2)
    })
    assert.ok(talks > 20, `${name}: only ${talks} people to talk to`)
    assert.ok(again / lines < 0.03, `${name}: ${again} of ${lines} lines were repeats`)
  }
})

test('two students side by side never say the same thing', () => {
  const voices = new Voices(plan, props, { random: chance(3) }),
    last = []
  for (let i = 0; i < 400; i++) {
    const kind = Object.keys(LINES)[i % 7],
      text = voices.react(kind, i * 1.2)
    assert.ok(!last.slice(-4).includes(text), text)
    last.push(text)
  }
})

test('everything filled in is true', () => {
  const floors = new Map(),
    known = new Set()
  for (const p of props) {
    if (UNNAMED.has(p.id)) continue
    const n = spoken(p.name)
    known.add(n)
    floors.set(n, [...(floors.get(n) ?? []), p.floors])
  }
  let checked = 0
  for (const start of Object.values(WHEN))
    halfHour(start, 11, ({ f, p, t }) => {
      const day = Math.floor(t / 1440)
      for (const b of [f.to, f.from, f.near]) {
        if (!b?.name) continue
        checked++
        assert.ok(known.has(b.name), b.name)
        if (b.floors) assert.ok(floors.get(b.name).includes(b.floors), `${b.name} ${b.floors}`)
      }
      if (f.to) {
        // Never shorter than the straight line, never a wild detour, and at a pace people walk at.
        const d = net.doors[p.goal],
          far = Math.hypot(net.x[d.node] - p.x, net.z[d.node] - p.z)
        assert.ok(f.to.metres > far - 25 && f.to.metres < far * 2.5 + 400, `${f.to.name}: ${f.to.metres} for ${far}`)
        assert.ok(
          f.to.metres / f.to.minutes < 140 && (f.to.minutes === 1 || f.to.metres / f.to.minutes > 45),
          'at a walk',
        )
      }
      const changes = changesOn(day).filter(c => c.main)
      assert.equal(
        f.next > 0,
        changes.some(c => c.at > t),
      )
      if (f.next) assert.ok(changes.some(c => sayTime(c.at) === f.nextAt && Math.ceil(c.at - t) === f.next))
      if (f.between) assert.ok(changes.some(c => t >= c.at && t < c.at + 10 && sayTime(c.at + 10) === f.starts))
      if (f.class) assert.ok(f.between && f.term && f.to.teach)
      assert.equal(f.exams, partOfYear(day)?.kind === 'exams')
      assert.equal(f.time, sayTime(t))
    })
  assert.ok(checked > 300)
})

test('every line can be said, reads well and keeps to what it knows', () => {
  const seen = new Set(),
    lists = { HELLO, OPEN, PLACE, TIPS, MORE, BYE, EXCHANGES }
  for (const [name, list] of Object.entries(lists))
    assert.equal(new Set(list.map(l => l[0])).size, list.length, `${name} has two with one name`)
  const look = text => {
    assert.ok(text.length <= 125 && !/[—–]|undefined|null|NaN| {2}|\.\.|\b0 (min|met)/.test(text), text)
    assert.ok(/^[A-Z\d]/.test(text) && /[.?!]$/.test(text), text)
  }
  const starts = [
    ...Object.values(WHEN),
    localTime(2026, 9, 9, 14, 50),
    localTime(2026, 12, 4, 14, 51),
    localTime(2027, 2, 16, 9, 0),
    localTime(2026, 10, 14, 9, 52),
    localTime(2026, 10, 16, 16, 45),
    localTime(2026, 10, 14, 23, 0),
  ]
  for (const start of starts)
    halfHour(start, 1, ({ f }) => {
      // As they are, and as if they were in line for a bus, or going somewhere they would not name.
      const { to } = f
      for (const more of [
        { again: true },
        {},
        { doing: 'queue', class: false, to: null, bus: stopped('UBC Exchange Bay 5') },
        { doing: 'queue', class: false, to: null, bus: stopped('University Blvd (WB) at Acadia Rd') },
        { doing: 'walk', class: false, to: to && { ...to, name: '', res: false } },
      ])
        for (const place of places)
          for (const [name, list] of Object.entries(lists))
            for (const [id, when, say] of list) {
              const g = { ...f, place, ...more }
              if (!when(g)) continue
              seen.add(`${name} ${id}`)
              for (const s of [say(g)].flat()) look(s)
            }
    })
  const never = Object.entries(lists).flatMap(([name, list]) =>
    list.map(l => `${name} ${l[0]}`).filter(id => !seen.has(id)),
  )
  // Hardly anyone sits or queues beside this walk, so a few lines there are not met.
  assert.ok(never.length < 3, `never said: ${never.join(', ')}`)
})

test('buildings that are not ours to talk about are never named', () => {
  assert.deepEqual([...UNNAMED].sort(), [...spots.leaveAlone].sort())
  const voices = new Voices(plan, props)
  for (const s of plan.sources)
    if (UNNAMED.has(s.id)) {
      const b = voices.building(s)
      assert.deepEqual([b.name, b.floors], ['', 0], s.name)
    }
  const words = JSON.stringify([LINES, ...[HELLO, OPEN, PLACE, TIPS, MORE, BYE, EXCHANGES].flat(2).map(String)])
  assert.ok(!/totem|longhouse|indigenous|musqueam|first nation|museum of anthropology|\bpoles?\b/i.test(words))
})

test('names of buildings, stops and faculties are said the way people say them', () => {
  assert.equal(spoken('UBC Bookstore / NCE'), 'the UBC Bookstore')
  assert.equal(
    spoken('Institute for Computing Information and Cognitive Systems / Computer Science Building'),
    'the Computer Science Building',
  )
  assert.deepEqual(stopped('UBC Exchange Bay 5'), { exchange: true, bay: '5', street: '' })
  assert.equal(stopped('University Blvd (WB) at Acadia Rd').street, 'University Boulevard')
  assert.equal(stopped('').street, '')
  for (const s of street.stops) assert.ok(!/Malll|\(|undefined/.test(stopped(s[4]).street), s[4])
  assert.equal(studies({ prints: { back: { design: 'forestry' } } }), 'forestry')
  assert.equal(studies({}), '')
})

test('on a day off nobody is off to class or says campus is empty', () => {
  for (const start of [localTime(2027, 1, 1, 12, 45), localTime(2027, 1, 2, 12, 45), localTime(2027, 2, 16, 12, 45)])
    halfHour(start, 3, ({ f }) => {
      assert.equal(f.class, false)
      assert.equal(f.between, 0)
      const said = [HELLO, OPEN, MORE, BYE, EXCHANGES].flatMap(list =>
        list.filter(([, when]) => when(f)).flatMap(([, , say]) => say(f)),
      )
      for (const s of said)
        assert.ok(!/quiet|many of us|(got|have) class|to class|my next class|more class|let out/i.test(s), s)
    })
})
