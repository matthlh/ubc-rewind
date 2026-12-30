import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { STARTS } from '../public/walk/play/carry-logic.js'
import makeGuide from '../public/walk/screen/guide.js'
import { CARDS, ERRANDS, SKIPPED } from '../public/walk/screen/guide-cards.js'
import { BESIDE, closer, findBall, FirstDay, STOPS, swung, TALK } from '../public/walk/screen/guide-logic.js'
import { ITEMS } from '../public/walk/play/items-logic.js'
import { onRing } from '../public/walk/screen/minimap.js'
import { FIVE, hands, momentOf, Pair } from '../public/walk/people/pairs-logic.js'

// Someone who has just started, a little way from the guide, with the ball and a bike about.
const START = {
  guide: 20,
  ball: 6,
  bike: 35,
  nest: 460,
  holding: null,
  ride: null,
  thrown: 0,
  fives: 0,
  app: '',
  led: false,
  missing: false,
  busy: false,
}
// What a player does for each card, as what then changes.
const DO = [
  ['walk-to-guide', { guide: 2 }],
  ['pick-up-basketball', { holding: 'basketball', ball: Infinity }],
  ['throw-basketball', { holding: null, ball: 8, thrown: 1 }],
  ['high-five', { fives: 1 }],
  ['open-map', { app: 'map', busy: true }],
  ['show-way-to-nest', { led: true }],
  ['take-bike', { ride: 'bike' }],
  ['ride-to-nest', { nest: 9, led: false }],
  ['choose-photo-building', { app: 'photos', missing: true, busy: true }],
]
function begin(changes = {}) {
  const day = new FirstDay(),
    now = { ...START, ...changes }
  day.start({ ...now })
  return {
    day,
    now,
    id: () => day.card?.id,
    // Changes how things stand, and gives what the next step says.
    then(more = {}, dt = 0.05) {
      Object.assign(now, more)
      return day.step({ ...now }, dt)
    },
    // Until another card comes.
    wait() {
      for (let i = 0; i < 400; i++) if (this.then() === 'next') return
      assert.fail(`nothing came after ${this.id()}`)
    },
    // Does the first n things, and puts the phone away after each.
    through(n) {
      for (const [, change] of DO.slice(0, n)) {
        this.then(change)
        Object.assign(now, { app: '', busy: false })
        this.wait()
      }
    },
  }
}

test('six errands in order, each ticked off by doing it, and then the last card', () => {
  const d = begin()
  for (const [id, change] of DO) {
    assert.equal(d.id(), id)
    for (let i = 0; i < 100; i++) assert.equal(d.then(), '', `${id} waits for you`)
    assert.ok(!d.day.ticked.has(id))
    assert.equal(d.then(change), 'done', id)
    assert.ok(d.day.ticked.has(id))
    d.now.app = ''
    d.now.busy = false
    d.wait()
  }
  assert.equal(d.id(), 'last-card')
  assert.equal(d.day.ticked.size, CARDS.length - 1)
  assert.deepEqual(
    [...new Set(CARDS.map(c => c.errand).filter(Boolean))],
    Array.from({ length: ERRANDS }, (_, i) => i + 1),
  )
})

test('the last card asks a question, so it stays until you answer', () => {
  const d = begin()
  d.through(DO.length)
  assert.equal(d.id(), 'last-card')
  for (let i = 0; i < 100; i++) assert.equal(d.then({}, 1), '')
  assert.ok(d.day.on)
  d.day.stop()
  assert.ok(!d.day.on)
})

test('skipping goes to the last card from any errand, and only promises the hoodie to whoever earned it', () => {
  const says = d => d.day.says(d.now).say({ phone: false, key: k => k })
  for (let n = 0; n < DO.length; n++) {
    const d = begin()
    d.through(n)
    d.day.skip(d.now)
    assert.equal(d.id(), 'last-card')
    assert.ok(d.day.on, 'it still asks')
    assert.equal(d.day.says(d.now), SKIPPED)
    assert.doesNotMatch(says(d).join(' '), /hoodie/)
    assert.match(says(d)[1], /menu to start your first day again/)
    for (let i = 0; i < 100; i++) assert.equal(d.then({}, 1), '')
  }
  const all = begin()
  all.through(DO.length)
  assert.match(says(all)[1], /hoodie/)
})

// The real guide.js on a pretend page, with quests that are on already.
function pretend() {
  const list = { add() {}, remove() {} },
    el = (tag, props = {}) => ({
      ...{ style: { setProperty() {} }, classList: list, append() {}, replaceChildren() {}, setAttribute() {} },
      ...{ getAttribute() {}, dataset: {}, ...props },
    }),
    hud = el('div')
  globalThis.document = { createElement: el }
  globalThis.ResizeObserver = class {
    observe() {}
  }
  const game = {
    ...{ THREE, el, $: () => hud, phone: false, keyName: k => k, resume() {}, busy: () => false },
    ...{ me: { pos: { x: 0, y: 0, z: 0 } }, body: { userData: {} }, land: { at: () => 0 }, state: { year: 2026 } },
    buildings: [
      {
        id: 'VBL10407',
        year: 2015,
        doors: [{ x: 213, z: -80, nx: 0, nz: 1, main: true }],
        box: [0, 0, 0, 0],
        walls: [],
      },
    ],
    store: { get: (k, d) => d, set() {} },
    quests: { on: true, start: () => (game.quests.on = true), stop: () => (game.quests.on = false) },
  }
  return { game, mod: makeGuide(game) }
}
test('Skip on the last card means free play, even with quests on from before', () => {
  for (const [last, quests] of [
    ['KeyG', false],
    ['Digit2', false],
    ['Digit1', true],
  ]) {
    const { game, mod } = pretend()
    game.guide.start()
    assert.ok(game.guide.on)
    assert.ok(mod.key('KeyG'))
    assert.ok(game.guide.on && game.quests.on, 'the first press only goes to the question')
    assert.ok(mod.key(last))
    assert.ok(!game.guide.on)
    assert.equal(game.quests.on, quests, last)
  }
})

test('nothing but the thing itself ticks a card off', () => {
  const not = {
    'walk-to-guide': { guide: 6 },
    'pick-up-basketball': { holding: 'soccer', ball: 0.5 },
    'throw-basketball': { holding: null, ball: 0.3 },
    'high-five': { guide: 0.8 },
    'open-map': { app: 'photos', busy: true },
    'show-way-to-nest': { app: 'map', busy: true },
    'take-bike': { ride: 'longboard', bike: 0.5 },
    'ride-to-nest': { ride: 'bike', nest: 40 },
    'choose-photo-building': { app: 'photos', busy: true },
  }
  const d = begin()
  for (const [id, change] of DO) {
    const before = { ...d.now }
    assert.equal(d.then(not[id]), '', id)
    Object.assign(d.now, before, change)
    assert.equal(d.then(), 'done', id)
    d.now.app = ''
    d.now.busy = false
    d.wait()
  }
})

test('a tick waits until you can see the card', () => {
  const d = begin()
  d.through(4)
  assert.equal(d.then({ app: 'map', busy: true }), 'done')
  for (let i = 0; i < 200; i++) assert.equal(d.then(), '')
  assert.equal(d.then({ app: '', busy: false }), 'ticked')
  // Whoever picked the Nest in the same go is not asked to open the map again.
  d.now.led = true
  d.wait()
  assert.equal(d.id(), 'take-bike')
  assert.ok(d.day.ticked.has('show-way-to-nest'))
})

test('with someone else holding the ball, the day goes on without it', () => {
  const d = begin({ ball: Infinity })
  d.then({ guide: 1 })
  d.wait()
  assert.equal(d.id(), 'high-five')
  // And if they take it while the card for it is up.
  const late = begin()
  late.then({ guide: 1 })
  late.wait()
  assert.equal(late.id(), 'pick-up-basketball')
  late.now.ball = Infinity
  assert.equal(late.then(), '', 'they may put it down again')
  late.wait()
  assert.equal(late.id(), 'high-five')
  assert.ok(!late.day.ticked.has('pick-up-basketball'))
})

test('throwing it before the card for that comes counts', () => {
  const d = begin()
  d.then({ guide: 1 })
  d.wait()
  d.then({ holding: 'basketball', ball: Infinity })
  d.then({ holding: null, ball: 9, thrown: 1 })
  d.wait()
  assert.equal(d.id(), 'high-five')
  assert.ok(d.day.ticked.has('throw-basketball'))
})

test('with no bike close by the trip starts at once, and arriving on foot counts', () => {
  for (const bike of [Infinity, 300]) {
    const d = begin({ bike })
    d.through(6)
    assert.equal(d.id(), 'ride-to-nest')
    assert.equal(d.then({ nest: 100 }), '')
    assert.equal(d.then({ nest: 9 }), 'done')
  }
})

test('walking all the way while the card still says to take a bike is not a dead end', () => {
  const d = begin()
  d.through(6)
  assert.equal(d.id(), 'take-bike')
  Object.assign(d.now, { nest: 5, bike: 60 })
  d.wait()
  assert.equal(d.id(), 'choose-photo-building')
  assert.ok(d.day.ticked.has('ride-to-nest') && !d.day.ticked.has('take-bike'))
})

test('the last errand counts even when it is ticked off without its card coming up', () => {
  const d = begin()
  d.through(6)
  assert.equal(d.id(), 'take-bike')
  assert.equal(d.day.finished, false)
  // At the Nest on foot, with a building already open in Photos.
  d.then({ nest: 9, app: 'photos', missing: true, busy: true })
  for (let i = 0; i < 100 && d.id() === 'take-bike'; i++) d.then()
  assert.equal(d.id(), 'last-card')
  assert.equal(d.day.finished, true)
})

test('with the ball put down again, the words go back to picking it up', () => {
  const d = begin()
  d.through(2)
  const says = () => [d.id(), d.day.says(d.now).id]
  assert.deepEqual(says(), ['throw-basketball', 'throw-basketball'])
  d.then({ holding: null, ball: 1 })
  assert.deepEqual(says(), ['throw-basketball', 'pick-up-basketball'])
  d.then({ holding: 'basketball', ball: Infinity })
  assert.deepEqual(says(), ['throw-basketball', 'throw-basketball'])
})

test('the first errand is done from talking distance, and not from where you start', () => {
  const d = begin()
  d.then({ guide: TALK + 0.1 })
  assert.ok(d.day.full < 1)
  d.then({ guide: TALK })
  assert.equal(d.day.full, 1)
  for (const s of STARTS) assert.ok(Math.hypot(s.x - STOPS.e.x, s.z - STOPS.e.z) > TALK + 0.5)
})

test('it can be left at any time and started again from the first errand', () => {
  const d = begin()
  d.then({ guide: 1 })
  d.wait()
  d.day.stop()
  assert.ok(!d.day.on)
  assert.equal(d.then({ holding: 'basketball' }), '')
  d.day.start({ ...START })
  assert.equal(d.id(), 'walk-to-guide')
  assert.equal(d.day.ticked.size, 0)
})

// Plays a high five through, a frame at a time. Gives when each side has swung, or null.
function five(a, b, dt) {
  const pair = new Pair(FIVE, { x: 0, z: 0, yaw: 0 })
  pair.choose('a', a)
  pair.choose('b', b)
  for (; !pair.over; pair.step(dt)) if (swung(hands(pair, a, b))) return pair
  return null
}
test('a high five counts once you swing, even at a few frames a second and even if a hand is pulled away', () => {
  for (const [mine, theirs] of [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ])
    for (const dt of [1 / 60, 1 / 15, 1 / 5]) {
      const at = five(mine, theirs, dt)
      assert.ok(at, `${mine} ${theirs} at ${1 / dt} a second`)
      assert.equal(at.stage, 'act', 'not while a hand is only held up')
      assert.ok(at.t < momentOf(FIVE) + 0.25)
    }
  assert.ok(!swung(null) && !swung(undefined) && !swung({ twist: 0 }))
})

test('nothing to pick up lies in the way of the guide by the E, so E starts the first day', () => {
  // items.js offers what is within 1.9 metres, and the guide what is within BESIDE - 0.8.
  for (const [kind, x, z] of ITEMS)
    assert.ok(Math.hypot(x - STOPS.e.x, z - STOPS.e.z) > BESIDE - 0.8 + 1.5, `${kind} is ${x}, ${z}`)
})

test('the ball a card means is the nearest free basketball by the E', () => {
  const home = { x: 0, z: 0 },
    ball = (x, by = 0, kind = 'basketball') => ({ kind, x, z: 0, by }),
    me = { x: 0, z: 0 },
    near = ball(9),
    find = (...list) => findBall(list, home, 60, me)
  assert.equal(find(ball(20), near, ball(2, 0, 'soccer')), near)
  assert.equal(find(ball(4, 'me'), ball(5, 7), near), near, 'not one somebody holds')
  assert.equal(find(ball(500)), null, 'not one on a court across campus')
  near.x = 30
  assert.equal(find(near), near, 'still that one after a kick')
})

test('getting nearer fills the bar, never empties it, and leaves the last bit for doing it', () => {
  assert.equal(closer(20, 20), 0)
  assert.ok(closer(20, 10) > 0.3 && closer(20, 10) < 0.6)
  assert.equal(closer(20, 0.5), 0.85)
  assert.equal(closer(20, 40), 0)
  assert.equal(closer(1, 3), 0, 'walking off from right beside it')
  const d = begin()
  d.then({ guide: 8 })
  const half = d.day.full
  assert.ok(half > 0.3)
  d.then({ guide: 19 })
  assert.equal(d.day.full, half)
})

test('north is at the top of the corner map facing north, and goes round as you turn', () => {
  const near = (a, b) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-9))
  near(onRing(0, 0, 50, 40), [50, 10])
  near(onRing(Math.PI / 2, 0, 50, 40), [90, 50])
  near(onRing(0, Math.PI, 50, 40), [50, 90])
})
