import assert from 'node:assert/strict'
import test from 'node:test'
import { ACHIEVEMENTS, BEACH, BUS_STOP, FACULTIES, PLACES } from '../public/walk/play/achievements-data.js'
import { HINTS } from '../public/walk/play/achievements-hints.js'
import { howTo, owns, Progress } from '../public/walk/play/achievements.js'
import { COSTUMES } from '../public/walk/people/costumes.js'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { onSand } from '../public/walk/ground/edge.js'
import { buildings, land, read } from './helpers/campus.mjs'

// Saves the way a browser does, as text.
function shop(start = {}) {
  const kept = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]))
  return { get: (k, d) => JSON.parse(kept.get(k) ?? 'null') ?? d, set: (k, v) => kept.set(k, JSON.stringify(v)) }
}
const fresh = (store = shop()) => {
  const got = []
  return { store, got, p: new Progress(store, { earned: a => got.push(a.id) }) }
}
const costume = id => COSTUMES.find(c => c.id === id)

test('the list holds together', () => {
  const ids = ACHIEVEMENTS.map(a => a.id)
  assert.ok(ids.length >= 25)
  assert.equal(new Set(ids).size, ids.length)
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.name && a.how, a.id)
    assert.ok((a.goal ?? 1) >= 1)
    if (a.gives) assert.ok(costume(a.gives), `${a.id} gives ${a.gives}`)
  }
  // Agreed with the features that send these.
  for (const id of ['first-throw', 'first-drawing', 'carried-e', 'found-wreck-beach', 'first-voice', 'hosted-lobby'])
    assert.ok(ids.includes(id), id)
  assert.equal(ACHIEVEMENTS.find(a => a.id === 'finds').goal, COSTUMES.filter(c => c.at).length)
  assert.equal(ACHIEVEMENTS.find(a => a.id === 'faculties-all').goal, Object.keys(FACULTIES).length)
  for (const goal of ACHIEVEMENTS.filter(a => a.of === 'spots').map(a => a.goal))
    assert.ok(goal <= read('ubcv.spots').places.length)
  const works = new Set(LANDMARKS.filter(l => l.about).map(l => l.name)),
    nations = new Set(LANDMARKS.filter(l => l.about && l.nation).map(l => l.name))
  assert.ok(works.size >= 20)
  assert.ok(nations.size >= ACHIEVEMENTS.find(a => a.id === 'indigenous-art').goal)
  // Learning about these works is its own thing, never a price for a costume.
  assert.equal(ACHIEVEMENTS.find(a => a.id === 'indigenous-art').gives, undefined)
})

test('every place to find is really there', () => {
  const ids = new Set(buildings({ extras: read('ubcv.extras') }).map(b => b.id))
  for (const id of Object.keys(FACULTIES)) assert.ok(ids.has(id), id)
  for (const p of PLACES) {
    assert.ok(
      ACHIEVEMENTS.some(a => a.id === p.id),
      p.id,
    )
    assert.ok(p.at || ids.has(p.building) || LANDMARKS.some(l => l.name === p.landmark), p.id)
  }
  assert.equal(LANDMARKS.filter(l => l.name === 'Searchlight tower').length, 2)
})

test('an award counts once, and is still there next time', () => {
  const { p, got, store } = fresh()
  assert.equal(p.award('beat-99'), true)
  assert.equal(p.award('beat-99'), false)
  assert.equal(p.award('no-such-thing'), false)
  assert.equal(p.award('__proto__'), false)
  assert.deepEqual(got, ['beat-99'])
  const later = fresh(store)
  assert.ok(later.p.done.has('beat-99'))
  assert.equal(later.p.award('beat-99'), false)
  assert.deepEqual(later.got, [])
})

test('counts add up, and one counter can finish several', () => {
  const { p, got, store } = fresh()
  p.count('walk', 600)
  assert.deepEqual(got, [])
  p.count('walk', 600)
  assert.deepEqual(got, ['walk-1'])
  for (const bad of [NaN, -5, 0, Infinity, '9000', null]) p.count('walk', bad)
  p.count('nothing', 5)
  assert.equal(p.value('walk'), 1200)
  p.save()
  const later = fresh(store).p
  assert.equal(later.value('walk'), 1200)
  assert.equal(later.of(ACHIEVEMENTS.find(a => a.id === 'walk-5')), 1200)
  later.count('walk', 1e6)
  assert.equal(later.of(ACHIEVEMENTS.find(a => a.id === 'walk-20')), 20000)
})

test('different things count once each', () => {
  const { p, got, store } = fresh()
  for (const ride of ['bike', 'bike', 'scooter', 'bike']) p.count('rides', 1, ride)
  assert.equal(p.value('rides'), 2)
  assert.deepEqual(got, [])
  const later = fresh(store)
  later.p.count('rides', 1, 'board')
  assert.deepEqual(later.got, ['every-ride'])
})

test('reach takes a total from somewhere else and never goes down', () => {
  const { p, got } = fresh()
  p.reach('spots', 12)
  p.reach('spots', 3)
  assert.equal(p.value('spots'), 12)
  assert.deepEqual(got, ['spots-10'])
})

test('two tabs do not undo each other', () => {
  const store = shop(),
    a = fresh(store).p,
    b = fresh(store).p
  a.award('cairn')
  a.count('finds', 1, 'goose')
  b.award('emote')
  b.count('finds', 1, 'hard-hat')
  const later = fresh(store).p
  assert.deepEqual([...later.done].sort(), ['cairn', 'emote'])
  assert.equal(later.value('finds'), 2)
})

test('broken saves are ignored', () => {
  for (const bad of [
    7,
    [],
    'x',
    { done: 'all', n: [1], things: { finds: 4 } },
    { done: ['fake', 3], n: { walk: 'far', fake: 2 }, things: { fake: ['a'], finds: [1, {}] } },
  ]) {
    const { p } = fresh(shop({ 'rewind-progress': bad }))
    assert.equal(p.done.size, 0)
    assert.equal(p.value('walk') + p.value('finds'), 0)
    assert.equal(p.award('cairn'), true)
  }
})

test('costumes unlock by achievement or by being found', () => {
  const { p } = fresh()
  assert.deepEqual(
    COSTUMES.filter(c => owns(p, c)).map(c => c.id),
    ['toque'],
  )
  p.award('ride-99')
  assert.ok(owns(p, costume('headphones')))
  // Both races are gone. Whoever finished one keeps what it gave, and nobody is told to.
  for (const id of ['beat-99', 'race-mall']) {
    const winner = fresh(shop({ 'rewind-progress': { done: [id] } })).p
    assert.ok(owns(winner, costume('headphones')))
  }
  assert.equal(howTo(costume('headphones')), 'Ride the 99 bus')
  assert.ok(!owns(p, costume('goose')))
  p.count('finds', 1, 'goose')
  assert.ok(owns(p, costume('goose')))
  assert.ok(!owns(p, costume('lab-coat')))
  for (const c of COSTUMES) assert.ok(howTo(c).length > 5, c.id)
  // Without achievements running, only the free ones are yours.
  assert.ok(owns(undefined, costume('toque')) && !owns(undefined, costume('goose')))
})

test('everything still to do has a hint, and nothing secret or gone gives itself away', () => {
  const wanted = ACHIEVEMENTS.filter(a => !a.secret && !a.retired).map(a => a.id)
  assert.deepEqual(Object.keys(HINTS).sort(), wanted.sort())
  for (const [id, hint] of Object.entries(HINTS))
    for (const phone of [true, false]) {
      const text = hint({ phone, key: code => code.replace('Key', ''), rides: ['bike', 'longboard'] })
      assert.match(text, /^[A-Z].*\.$/, id)
      assert.doesNotMatch(text, /undefined|!/, id)
      if (phone) assert.doesNotMatch(text, /[Pp]ress |Hold /, id)
    }
})

test('the first day says how to start it, or to go on with it once it is on', () => {
  for (const phone of [true, false]) {
    assert.match(HINTS['first-day']({ phone, guided: false }), /(Esc|Menu), then Start your first day\.$/)
    // The menu has no Start your first day while it is on.
    assert.doesNotMatch(HINTS['first-day']({ phone, guided: true }), /Start your first day/)
  }
})

test('nobody is sent to a key that does something else now', () => {
  // L is the flashlight, and N does nothing. The list of spots is an app on the phone.
  for (const a of ACHIEVEMENTS) assert.doesNotMatch(a.how ?? '', /\b[LN]\b/, a.id)
  assert.match(ACHIEVEMENTS.find(a => a.id === 'spots-10').how, /phone/)
})

test('the way to the beach and to the 99 ends in the right place', () => {
  assert.ok(onSand(land(), BEACH.x, BEACH.z), 'on the sand')
  const near = read('ubcv.bus').out.stops.map(([x, z]) => Math.hypot(x - BUS_STOP.x, z - BUS_STOP.z))
  assert.ok(Math.min(...near) < 5)
})
