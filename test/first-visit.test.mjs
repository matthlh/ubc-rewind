import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { roomOf } from '../public/walk/online/invites.js'
import { Progress, owns } from '../public/walk/play/achievements.js'
import { COSTUMES } from '../public/walk/people/costumes.js'
import { keeps, played, startsItself } from '../public/walk/screen/first-visit-logic.js'

const HOODIE = COSTUMES.find(c => c.id === 'ubc-hoodie')
const shop = (has = {}) => {
  const all = structuredClone(has)
  return { get: (k, other) => all[k] ?? other, set: (k, v) => void (all[k] = v) }
}
// What the page itself saves before anyone presses Start.
const OPENED = {
  'rewind-look': 91834,
  'rewind-graphics-auto': 'medium',
  'rewind-progress': { done: [], n: {}, things: {} },
}
const PLAYED = {
  'pressed Start without a name': { 'rewind-name': '' },
  'has a name': { 'rewind-name': 'Sam' },
  'was shown around': { 'rewind-shown': true },
  'wears something': { 'rewind-wear': 'toque' },
  'earned something': { 'rewind-progress': { done: ['emote'], n: {}, things: {} } },
  'walked a while': { 'rewind-progress': { done: [], n: { walk: 164.2 }, things: {} } },
  'found something': { 'rewind-progress': { done: [], n: {}, things: { rides: ['bike'] } } },
}

test('the first day starts by itself for someone who has never played, and for nobody else', () => {
  for (const has of [{}, OPENED]) {
    assert.ok(!played(shop(has).get))
    assert.ok(startsItself(shop(has).get, ''))
  }
  for (const [who, has] of Object.entries(PLAYED)) {
    assert.ok(played(shop(has).get), who)
    assert.ok(!startsItself(shop({ ...OPENED, ...has }).get, ''), who)
  }
  for (const bad of [7, 'x', [], { done: 'x' }, { done: null }])
    assert.equal(typeof played(shop({ 'rewind-progress': bad }).get), 'boolean')
})

test('someone who comes through a link to a lobby is not started on it', () => {
  const room = roomOf('#ubcv/@-123.25,49.26/~h-abc')
  assert.ok(room)
  assert.ok(!startsItself(shop().get, room))
  assert.ok(startsItself(shop().get, roomOf('')))
})

test('whoever played before keeps the UBC hoodie, and a new player earns it', () => {
  const mine = has => owns(new Progress(shop({ ...has, 'rewind-kept': keeps(shop(has).get) })), HOODIE)
  for (const [who, has] of Object.entries(PLAYED)) assert.ok(mine(has), who)
  assert.ok(!mine({}) && !mine(OPENED))
  const p = new Progress(shop({ 'rewind-kept': [] }))
  assert.ok(!owns(p, HOODIE))
  p.award('first-day')
  assert.ok(owns(p, HOODIE))
  for (const bad of [7, 'x', {}, null]) assert.ok(!owns(new Progress(shop({ 'rewind-kept': bad })), HOODIE))
})

test('no checkbox asks about the first day, on the start screen or in the code for it', () => {
  for (const f of ['index.html', 'walk/start.js', 'walk/screen/guide.js'])
    assert.doesNotMatch(
      readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8'),
      /\$\('shown'\)|id="shown"|Show me around/,
      f,
    )
})
