import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLACES, quiet, room, WORKS } from '../public/walk/art/quiet.js'
import { Props } from '../server/props.mjs'
import {
  AFTER,
  ARRIVE,
  asleep,
  CLEAR,
  clearWay,
  DIVE,
  FIRST,
  FriendsGull,
  GAP,
  Gull,
  isFood,
  MARGIN,
  spared,
  WARN,
} from '../public/walk/play/gulls-logic.js'
import gulls from '../public/walk/play/gulls.js'
import { ITEMS, KINDS } from '../public/walk/play/items-logic.js'
import { localTime } from '../public/walk/crowd/crowd-plan.js'
import { COURT } from '../public/walk/play/volley-logic.js'
import * as THREE from 'three'

const seeded = n => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646,
  DT = 1 / 60,
  open = { started: true, food: true, act: '', low: 0 },
  SAFE = {
    'not started': { started: false },
    'no food': { food: false },
    indoors: { indoors: true },
    quiet: { quiet: true },
    night: { night: true },
    riding: { riding: true },
    playing: { playing: true },
    busy: { act: 'lift' },
    menu: { menu: true },
    crouched: { low: 1 },
  }
// Someone standing at the origin with food held out in front of them.
const person = (more = {}) => ({ x: 0, y: 30, z: 0, speed: 0, spared: '', hx: 0.1, hy: 31.3, hz: -0.5, ...more })
// Runs a gull for secs seconds. see(what, t) hears everything that happens. Gives back what happened, in order.
function run(gull, you, secs, see) {
  const all = []
  for (let t = 0; t < secs; t += DT) {
    const what = gull.step(DT, typeof you === 'function' ? you(t) : you)
    if (what) all.push(what)
    see?.(what, t)
  }
  return all
}
// Runs until something happens, and says what and when.
function next(gull, you, most = 3600) {
  for (let t = 0; t < most; t += DT) {
    const what = gull.step(DT, you)
    if (what) return { what, t }
  }
  return { what: null, t: most }
}

test('food is what the list of things marks as food, and some of it lies around campus', () => {
  assert.ok(isFood('wrap'))
  assert.ok(isFood('cup'))
  for (const kind of ['basketball', 'soccer', 'disc', 'backpack', 'notebook', 'cone', 'marker', 'nothing', undefined])
    assert.ok(!isFood(kind), `${kind}`)
  for (const kind of Object.keys(KINDS).filter(isFood))
    assert.ok(
      ITEMS.some(i => i[0] === kind),
      kind,
    )
})

test('a gull leaves you alone unless you hold food outside, and are doing nothing else', () => {
  assert.equal(spared(open), '')
  for (const [why, change] of Object.entries(SAFE)) assert.equal(spared({ ...open, ...change }), why)
  assert.equal(spared({ ...open, limp: true }), 'busy')
  // Every pose of a game or a ride keeps it off. Sitting on a bench does not.
  for (const act of ['bike', 'scooter', 'board', 'lift', 'pair', 'bump', 'set', 'spike', 'block', 'serve', 'down'])
    assert.equal(spared({ ...open, act }), 'busy', act)
  for (const act of ['', 'sit', 'wave', 'phone']) assert.equal(spared({ ...open, act }), '', act)
})

const NOON = localTime(2026, 6, 10, 12),
  NIGHT = localTime(2026, 6, 10, 1)
test('it sleeps at the real night on the shared clock, whatever anyone set for their own screen', () => {
  const skies = [
    undefined,
    { night: false, real: false },
    { night: false, real: true, bright: true },
    { night: false, real: false, bright: true },
    { night: true, real: true },
  ]
  for (const daylight of skies) {
    assert.equal(asleep({ clock: { t: NIGHT }, daylight }), true)
    assert.equal(asleep({ clock: { t: NOON }, daylight }), false)
  }
  // With no clock it goes by the time it is.
  assert.equal(asleep({}, Date.UTC(2026, 5, 10, 8)), true)
  assert.equal(asleep(undefined, Date.UTC(2026, 5, 10, 20)), false)
})

test('it never comes for any of the reasons that spare you, however long you wait', () => {
  for (const why of Object.keys(SAFE)) {
    const gull = new Gull({ random: () => 0 })
    assert.deepEqual(run(gull, person({ spared: why }), 1800), [], why)
    assert.equal(gull.mode, 'away')
    assert.ok(!gull.seen)
  }
})

test('it takes no interest until food has been out a while, then warns you, then takes it', () => {
  for (let seed = 1; seed < 30; seed++) {
    const gull = new Gull({ random: seeded(seed) }),
      you = person(),
      spot = next(gull, you)
    assert.equal(spot.what, 'spot', `seed ${seed}`)
    assert.ok(spot.t >= FIRST - 0.05, `after ${spot.t} s`)
    assert.ok(gull.seen)
    const dive = next(gull, you)
    assert.equal(dive.what, 'dive')
    assert.ok(dive.t >= ARRIVE + WARN - 0.05, `only ${dive.t} s of warning`)
    const take = next(gull, you)
    assert.equal(take.what, 'take')
    assert.ok(Math.abs(take.t - DIVE) < 0.05)
    assert.ok(Math.hypot(gull.x - you.hx, gull.y - you.hy, gull.z - you.hz) < 0.05, 'it ends at the food')
    assert.equal(next(gull, person({ spared: 'no food' })).what, 'gone')
    assert.ok(!gull.seen)
  }
})

test('the very luckiest gull still waits, warns and takes its time', () => {
  const gull = new Gull({ random: () => 0 }),
    you = person()
  assert.ok(next(gull, you).t >= FIRST - 0.05)
  assert.ok(next(gull, you).t >= ARRIVE + WARN - 0.05)
})

test('anyone who asked for less motion gets a longer warning', () => {
  const gull = new Gull({ random: () => 0, calm: true }),
    you = person()
  next(gull, you)
  assert.ok(next(gull, you).t >= (ARRIVE + WARN) * 1.5 - 0.05)
})

test('standing still with food brings one sooner than walking', () => {
  const wait = speed => {
    let sum = 0
    for (let seed = 1; seed <= 300; seed++) sum += next(new Gull({ random: seeded(seed * 7) }), person({ speed })).t
    return sum / 300
  }
  const still = wait(0),
    walking = wait(3)
  assert.ok(still < walking * 0.95, `${still} s still, ${walking} s walking`)
  const gull = new Gull()
  gull.out = 500
  assert.equal(gull.chance(0), gull.chance(3) * 2)
  gull.out = FIRST - 1
  assert.equal(gull.chance(0), 0)
})

test('until it turns in it keeps its distance, and it never jumps from place to place', () => {
  for (let seed = 1; seed < 12; seed++) {
    const gull = new Gull({ random: seeded(seed) }),
      // Walking in a slow curve, as someone carrying lunch might.
      you = t =>
        person({ x: Math.sin(t / 9) * 20, z: t * 1.2, hx: Math.sin(t / 9) * 20, hz: t * 1.2 - 0.5, speed: 1.4 })
    let was = null
    run(gull, you, 900, (what, t) => {
      const p = you(t)
      for (const v of [gull.x, gull.y, gull.z]) assert.ok(Number.isFinite(v))
      if (!gull.seen || what === 'spot') return (was = null)
      if (gull.mode === 'come' || gull.mode === 'circle')
        assert.ok(Math.hypot(gull.x - p.x, gull.y - p.y - 1.3, gull.z - p.z) > CLEAR, `too close while ${gull.mode}`)
      assert.ok(gull.y > p.y + 1, 'never at your feet')
      if (was)
        assert.ok(Math.hypot(gull.x - was[0], gull.y - was[1], gull.z - was[2]) < 0.6, `a jump while ${gull.mode}`)
      was = [gull.x, gull.y, gull.z]
    })
  }
})

test('crouching, putting the food away or going inside saves it, at any moment before it has it', () => {
  for (const why of ['crouched', 'no food', 'indoors', 'quiet', 'riding', 'playing']) {
    for (const [stage, late, said] of [
      ['come', 1, 'left'],
      ['circle', ARRIVE + 2, 'left'],
      ['dive', ARRIVE + WARN + DIVE * 0.8, 'miss'],
    ]) {
      const gull = new Gull({ random: () => 0 })
      assert.equal(next(gull, person()).what, 'spot')
      const seen = run(gull, person(), late)
      assert.equal(gull.mode, stage)
      seen.push(...run(gull, person({ spared: why }), 10))
      assert.ok(!seen.includes('take'), `${why} during ${stage}`)
      assert.deepEqual(seen.slice(-2), [said, 'gone'])
      assert.ok(gull.rest >= AFTER.miss - 11, 'and it stays away a while')
      // Straight back out with the food: nothing for a good while.
      assert.deepEqual(run(gull, person(), AFTER.miss - 12), [])
    }
  }
})

test('after it has your food it stays away for minutes, and never comes twice in a row', () => {
  for (let seed = 1; seed < 8; seed++) {
    const gull = new Gull({ random: seeded(seed) }),
      takes = []
    let clock = 0
    run(gull, person(), 3 * 3600, what => {
      clock += DT
      if (what === 'take') takes.push(clock)
    })
    assert.ok(takes.length >= 5, `only ${takes.length} in three hours of holding food out`)
    for (let i = 1; i < takes.length; i++)
      assert.ok(takes[i] - takes[i - 1] >= AFTER.take + ARRIVE + WARN, `${takes[i] - takes[i - 1]} s apart`)
  }
  const gull = new Gull({ random: () => 0 })
  next(gull, person())
  assert.deepEqual(
    run(gull, person(), 30).filter(w => w !== 'gone'),
    ['dive', 'take'],
  )
  assert.deepEqual(run(gull, person(), AFTER.take - 30), [], 'holding the next lunch out at once')
})

test('food put down for a while has to be out again before one notices', () => {
  const gull = new Gull({ random: () => 0 })
  run(gull, person(), FIRST - 1)
  run(gull, person({ spared: 'no food' }), FIRST)
  assert.equal(gull.out, 0)
  assert.ok(next(gull, person()).t >= FIRST - 0.05)
})

test('the gull keeps well clear of every quiet area, and no food lies in one', () => {
  assert.ok(MARGIN >= 9, 'its circle is 9 m wide at most')
  for (const [kind, x, z] of ITEMS) if (isFood(kind)) assert.ok(!quiet(x, z) && room(x, z) > 2, `${kind} at ${x}, ${z}`)
})

test('a straight way is clear only if no part of it is in a quiet area', () => {
  // From one side of a work to the other: both ends are fine, the middle is not.
  const [x, z] = [262.2, 604.6]
  assert.ok(!quiet(x - 45, z) && !quiet(x + 45, z))
  assert.equal(clearWay(x - 45, z, x + 45, z), false)
  assert.equal(clearWay(x - 45, z, x - 45, z), true)
  assert.equal(clearWay(x, z, x, z), false)
  // The same answer as looking every 10 cm along it, for ways all over campus.
  const random = seeded(7)
  let blocked = 0
  for (let i = 0; i < 1500; i++) {
    const [ax, az] = [random() * 1800 - 700, random() * 1800 - 700],
      [bx, bz] = [ax + random() * 90 - 45, az + random() * 90 - 45]
    let least = Infinity
    for (let k = 0; k <= 1; k += 0.001) least = Math.min(least, room(ax + (bx - ax) * k, az + (bz - az) * k))
    if (Math.abs(least - GAP) < 0.1) continue // too close to call by looking
    assert.equal(clearWay(ax, az, bx, bz), least > GAP, `${ax}, ${az} to ${bx}, ${bz}`)
    if (least < GAP) blocked++
  }
  assert.ok(blocked > 100)
})

test('no gull ever flies over a quiet area, wherever you stand and wherever you run', () => {
  const random = seeded(11),
    around = [...WORKS.map(([x, z]) => [x, z, 25]), ...PLACES.map(([x, z, r]) => [x, z, r + 25])]
  let came = 0,
    took = 0
  for (const [cx, cz, r] of around)
    for (let i = 0; i < 24; i++) {
      // Just far enough out for one to come, then standing still, or running at the quiet area, along it or away.
      const side = random() * Math.PI * 2,
        far = r + MARGIN + 0.5 + random() * 40,
        way = random() * Math.PI * 2,
        speed = i % 3 ? 10.8 : 0,
        gull = new Gull({ random })
      let x = cx + Math.cos(side) * far,
        z = cz + Math.sin(side) * far,
        look = 0,
        spared = ''
      gull.out = 500
      for (let t = 0; t < 40; t += DT) {
        if (gull.seen) {
          x += Math.cos(way) * speed * DT
          z += Math.sin(way) * speed * DT
        }
        // gulls.js looks at where you are five times a second, not every frame.
        if ((look -= DT) <= 0) {
          look = 0.2
          spared = room(x, z) < MARGIN ? 'quiet' : ''
        }
        const what = gull.step(DT, person({ x, z, hx: x, hz: z, speed, spared }))
        if (what === 'spot') came++
        if (what === 'take') took++
        if (gull.seen) assert.ok(room(gull.x, gull.z) >= GAP - 1e-6, `${gull.mode} over ${gull.x}, ${gull.z}`)
      }
    }
  assert.ok(came > 100 && took > 50, `${came} came and ${took} took something`)
})

test('it can reach every place food lies', () => {
  for (const [kind, x, z] of ITEMS.filter(i => isFood(i[0]))) {
    if (room(x, z) < MARGIN) continue
    const gull = new Gull({ random: () => 0 })
    assert.equal(next(gull, person({ x, z, hx: x, hz: z })).what, 'spot', `${kind} at ${x}, ${z}`)
  }
})

test('the wraps are last in the list, and a server that does not know them yet says nothing back', () => {
  const first = ITEMS.findIndex(i => i[0] === 'wrap')
  assert.ok(first > 0 && ITEMS.slice(first).every(i => i[0] === 'wrap'))
  // To an old server a wrap is a number past the end of its list.
  const props = new Props(),
    me = { id: 1, x: 0, z: 0 }
  props.enter('lobby', me)
  for (const [k, n] of [
    ['grab', [ITEMS.length]],
    ['throw', [0, 1, 0, 1, 1, 1]],
    ['rest', [ITEMS.length, 0, 0, 0]],
    ['home', [ITEMS.length]],
  ])
    // prettier-ignore
    assert.deepEqual(props.act('lobby', me, k, n), {}, k)
})

// The gull after someone's food, on their screen and on a friend's, each drawing at their own speed.
function both({ seed = 1, fps = 25, spared = () => '', secs = 20 } = {}) {
  const gull = new Gull({ random: seeded(seed) }),
    theirs = new FriendsGull(),
    places = [new Map(), new Map()],
    sent = [],
    walk = t => person({ x: t * 1.3, hx: t * 1.3 + 0.1 })
  gull.out = 500
  while (gull.mode === 'away') gull.step(DT, walk(0))
  sent.push(gull.news('spot'))
  assert.ok(theirs.told(sent[0]))
  const keep = (map, g, t) => map.set(Math.round(t * 1000), [g.x, g.y, g.z, g.mode])
  let next = 0
  for (let i = 1; i <= secs * 60; i++) {
    const t = i / 60,
      what = gull.step(DT, { ...walk(t), spared: spared(t) }),
      news = what && gull.news(what)
    while (next + 1 / fps <= t + 1e-9) theirs.step(1 / fps, walk((next += 1 / fps)))
    if (news) {
      sent.push(news)
      theirs.told(news)
    }
    if (i % 60 === 0) {
      keep(places[0], gull, t)
      keep(places[1], theirs, t)
    }
  }
  return { gull, theirs, places, sent }
}
test('a friend sees the same gull in the same place, from two messages for each theft', () => {
  for (const seed of [1, 2, 3]) {
    const { gull, theirs, places, sent } = both({ seed })
    assert.equal(sent.length, 2)
    for (const n of sent) assert.ok(n.length <= 6 && n.every(v => Number.isFinite(v) && Math.abs(v) < 5000))
    for (const [t, [x, y, z, mode]] of places[0]) {
      const q = places[1].get(t)
      if (mode === 'away' && q[3] === 'away') continue
      assert.ok(Math.hypot(q[0] - x, q[1] - y, q[2] - z) < 0.8, `${mode} and ${q[3]} at ${t}`)
    }
    assert.deepEqual([gull.seen, theirs.seen], [false, false])
    assert.ok(
      [...places[1].values()].some(p => p[3] === 'off'),
      'with the food',
    )
  }
})
test('a friend sees it leave with nothing when you save your food', () => {
  const { theirs, places, sent } = both({ spared: t => (t > 4 ? 'crouched' : '') })
  assert.equal(sent.length, 2)
  assert.ok([...places[1].values()].some(p => p[3] === 'flee') && ![...places[1].values()].some(p => p[3] === 'off'))
  assert.ok(!theirs.seen)
})
test('a gull whose owner says nothing more flies off by itself, and nonsense brings none', () => {
  const { sent } = both(),
    lost = new FriendsGull()
  lost.told(sent[0])
  for (let t = 0; t < 14; t += DT) lost.step(DT, person())
  assert.ok(!lost.seen)
  for (const n of [[], [0, 0, NaN, 0, 0, 1], [7, 0, 0, 0, 0, 1], [1, 0, 0, 0], [0, 0, 1, 1, 1, 90]]) {
    assert.ok(!lost.told(n))
    assert.ok(!lost.seen)
  }
})

/* ---------- gulls.js itself, with a stand-in for the game. Nothing is drawn, so this shows what it does, not how it looks ---------- */
// A game with you standing outside, holding kind. Math.random is 0 here, so a gull comes as soon as it may.
function world(t, kind = 'wrap') {
  t.mock.method(Math, 'random', () => 0)
  const saved = {},
    w = { homes: 0, toasts: [], awards: [], shown: new Set() },
    hold = kind => (hands.item = { kind, k: KINDS[kind], x: 0.1, y: 31.3, z: -0.5, mesh: new THREE.Object3D() }),
    hands = {
      item: null,
      home() {
        w.homes++
        this.item = null
      },
    }
  hold(kind)
  w.game = {
    id: 'ubcv',
    scene: { add: o => w.shown.add(o), remove: o => w.shown.delete(o) },
    me: { pos: { x: 0, y: 30, z: 0 }, vx: 0, vz: 0, act: '', low: 0 },
    body: { userData: {} },
    state: { started: true },
    clock: { t: NOON },
    land: { at: () => 30 },
    store: { get: (k, or) => saved[k] ?? or, set: (k, v) => (saved[k] = v) },
    mods: [{ where: () => ({ x: 2, z: 2, yaw: 0 }) }],
    busy: () => false,
    indoors: () => null,
    toast: text => w.toasts.push(text),
    keyName: code => code.slice(3),
    award: id => w.awards.push(id),
    hands,
  }
  const mod = gulls(w.game)
  let now = 0
  return Object.assign(w, {
    hold,
    hands,
    mod,
    wait: secs => {
      for (let i = 0; i < secs * 60; i++) mod.update(DT, (now += 1000 * DT))
    },
  })
}
const birds = w => [...w.shown].filter(o => o.visible)

test('in the game: it warns you, takes the wrap, and the wrap goes home once', t => {
  const w = world(t)
  w.wait(FIRST + 1)
  assert.equal(w.toasts.length, 1, 'the hint, as it flies in')
  assert.match(w.toasts[0], /Crouch with C or put it down with Q/)
  assert.equal(birds(w).length, 1)
  assert.equal(w.homes, 0)
  w.wait(ARRIVE + WARN + DIVE + 0.5)
  assert.equal(w.homes, 1)
  assert.equal(w.hands.item, null)
  assert.deepEqual(w.awards, ['gull-took'])
  assert.equal(w.toasts[1], 'A seagull took the wrap. It is back in its usual place.')
  assert.equal(birds(w).length, 2, 'the bird, and what it carries')
  w.wait(5)
  assert.equal(birds(w).length, 0, 'and then it is gone')
  assert.equal(w.shown.size, 1, 'what it carried is taken out of the scene')
  // The next lunch, straight away: nothing for minutes, and then no hint is needed for the cup's name.
  w.hold('cup')
  w.wait(AFTER.take - 10)
  assert.equal(w.homes, 1)
  w.wait(60)
  assert.equal(w.homes, 2)
  assert.equal(w.toasts.at(-1), 'A seagull took the coffee cup. It is back in its usual place.')
})

test('in the game: the hint is shown three times, ever', t => {
  const w = world(t)
  for (let i = 0; i < 5; i++) {
    w.hold('wrap')
    w.wait(AFTER.take + 60)
  }
  assert.equal(w.homes, 5)
  assert.equal(w.toasts.filter(text => text.includes('Crouch')).length, 3)
})

test('in the game: nothing but food is ever taken', t => {
  for (const kind of ['basketball', 'backpack', 'marker', 'cone']) {
    const w = world(t, kind)
    w.wait(600)
    assert.equal(w.homes, 0, kind)
    assert.equal(w.shown.size, 0, 'no bird was even made')
    assert.deepEqual(w.toasts, [])
  }
  // Swapped for a ball while it is on its way down.
  const w = world(t)
  w.wait(FIRST + ARRIVE + WARN + DIVE * 0.5)
  w.hold('basketball')
  w.wait(10)
  assert.equal(w.homes, 0)
  assert.equal(birds(w).length, 0)
})

test('in the game: not indoors, in a quiet area, at night, on a ride or the 99, in a game, or with a menu open', t => {
  const cases = {
    indoors: g => (g.indoors = () => ({ id: 'VBL' })),
    'in a quiet area': g => Object.assign(g.me.pos, { x: 262.2, z: 604.6 }),
    'just outside a quiet area': g => Object.assign(g.me.pos, { x: 262.2 + 25 + MARGIN - 1, z: 604.6 }),
    'at night': g => (g.clock.t = NIGHT),
    'at night, with the screen kept bright': g => {
      g.clock.t = NIGHT
      g.daylight = { night: false, real: false, bright: true }
    },
    'on a bike': g => (g.ride = { kind: 'bike' }),
    'on the 99': g => (g.me.act = 'sit'),
    'in a volleyball game': g => {
      g.volley = { S: { phase: 'rally' } }
      Object.assign(g.me.pos, { x: COURT.x + 3, z: COURT.z })
    },
    'in a game from the boards': g => (g.modes = [{ playing: () => true }]),
    'carrying the E': g => (g.me.act = 'lift'),
    'fallen over': g => (g.body.userData.limp = true),
    'with the menu open': g => (g.busy = () => true),
    crouched: g => (g.me.low = 1),
    'before you press Play': g => (g.state.started = false),
  }
  for (const [name, change] of Object.entries(cases)) {
    const w = world(t)
    change(w.game)
    w.wait(900)
    assert.equal(w.homes, 0, name)
    assert.equal(w.shown.size, 0, name)
    assert.deepEqual(w.toasts, [], name)
  }
  // The same places, without what made them safe.
  const bench = world(t)
  bench.game.me.act = 'sit'
  bench.game.mods = []
  bench.wait(60)
  assert.equal(bench.homes, 1, 'sitting on a bench is no help')
  const court = world(t)
  court.game.volley = { S: { phase: 'idle' } }
  Object.assign(court.game.me.pos, { x: COURT.x + 3, z: COURT.z })
  court.wait(60)
  assert.equal(court.homes, 1, 'nobody is playing')
})

test('in the game: crouching, or dropping the food, as it comes down saves it', t => {
  const low = world(t)
  low.wait(FIRST + ARRIVE + 2)
  low.game.me.low = 1
  low.wait(20)
  assert.equal(low.homes, 0)
  assert.equal(birds(low).length, 0)
  assert.ok(low.hands.item, 'still in your hand')
  const drop = world(t)
  drop.wait(FIRST + ARRIVE + WARN + DIVE * 0.7)
  drop.hands.item = null
  drop.wait(20)
  assert.equal(drop.homes, 0)
  assert.equal(birds(drop).length, 0)
})

test('in the game: a new lobby sends the gull away', t => {
  const w = world(t)
  w.wait(FIRST + ARRIVE + 1)
  assert.equal(birds(w).length, 1)
  w.hands.item = null // items.js sends everything home in a new lobby
  w.mod.fresh()
  w.wait(1)
  assert.equal(birds(w).length, 0)
  assert.equal(w.homes, 0)
})

test('another campus gets no gulls', () => {
  assert.deepEqual(gulls({ id: 'somewhere-else' }), {})
})

test('in the game: a friend beside you sees it come, and fly off with a copy of your wrap', t => {
  const w = world(t),
    friend = world(t, 'cone'),
    mine = w.hands.item
  w.game.tell = (k, n) => friend.mod.hear(4, { k, n })
  // Your body and your wrap, on the friend's screen.
  friend.game.others = { people: new Map([[4, { body: { visible: true, position: w.game.me.pos } }]]) }
  friend.hands.list = [{ by: 4, kind: 'wrap', x: 0.1, y: 31.3, z: -0.5, mesh: mine.mesh }]
  const run = secs => {
    for (let i = 0; i < secs * 10; i++) {
      w.wait(0.1)
      friend.wait(0.1)
    }
  }
  run(FIRST + ARRIVE + 1)
  assert.equal(birds(friend).length, 1)
  const [a] = birds(w),
    [b] = birds(friend)
  assert.ok(a.position.distanceTo(b.position) < 1.5, 'a tenth of a second behind, at most')
  run(WARN + DIVE)
  assert.equal(birds(friend).length, 2, 'the bird, and what it carries')
  assert.equal(friend.homes, 0, 'nothing of theirs is taken')
  assert.deepEqual(friend.toasts, [])
  run(5)
  assert.equal(friend.shown.size, 0, 'and then there is nothing left of it')
})
