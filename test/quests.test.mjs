// Quests: one goal at a time, in order, saved in the browser. See play/quests-logic.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { firstOf, mayShow, nearestTo, Quests, QUESTS } from '../public/walk/play/quests-logic.js'
import { ACHIEVEMENTS } from '../public/walk/play/achievements-data.js'

const shop = (has = {}) => {
  const all = structuredClone(has)
  return { all, get: (k, other) => all[k] ?? other, set: (k, v) => void (all[k] = structuredClone(v)) }
}
const ORDER = ['carry-e', 'ride-99', 'wreck-beach', 'basket', 'read-board', 'add-photo']
// Until another card comes, or there are none left.
function wait(q) {
  for (let i = 0; i < 400; i++) {
    const what = q.step(false, 0.05)
    if (what === 'next' || what === 'over') return what
  }
  assert.fail(`nothing came after ${q.quest?.id}`)
}
const hears = id => QUESTS.find(q => q.id === id).hears

test('six quests in order, one at a time, and then they end', () => {
  const q = new Quests(shop())
  assert.ok(!q.on && !q.quest)
  q.start()
  for (const id of ORDER) {
    assert.equal(q.quest.id, id)
    for (let i = 0; i < 100; i++) assert.equal(q.step(false, 1), '', `${id} waits for you`)
    assert.equal(q.hear(hears(id)), true)
    assert.equal(q.quest.id, id, 'its card stays for the tick')
    assert.equal(wait(q), id === 'add-photo' ? 'over' : 'next')
  }
  assert.ok(!q.on && !q.quest)
})

test('what is already an achievement is heard by its own id', () => {
  const ids = new Set(ACHIEVEMENTS.map(a => a.id))
  for (const id of ['carry-e', 'ride-99', 'wreck-beach']) assert.ok(ids.has(hears(id)), id)
  // The rest are not, so they can never be mistaken for one.
  for (const id of ['basket', 'read-board', 'add-photo']) assert.ok(!ids.has(hears(id)), id)
})

test('nothing counts while quests are off, and other news never does', () => {
  const q = new Quests(shop())
  assert.equal(q.hear('ride-99'), false)
  q.start()
  assert.equal(q.hear('first-day'), false)
  assert.equal(q.done.size, 0)
  assert.equal(q.quest.id, 'carry-e')
})

test('one you did out of turn is not asked for again', () => {
  const q = new Quests(shop())
  q.start()
  assert.equal(q.hear('ride-99'), false, 'no tick, since its card is not up')
  assert.equal(q.quest.id, 'carry-e')
  q.hear('carried-e')
  wait(q)
  assert.equal(q.quest.id, 'wreck-beach')
})

test('a tick waits until you can see the card', () => {
  const q = new Quests(shop())
  q.start()
  q.hear('carried-e')
  for (let i = 0; i < 100; i++) assert.equal(q.step(true, 1), '')
  assert.equal(q.step(false, 0.05), 'ticked')
  assert.equal(wait(q), 'next')
})

test('how far you are is saved', () => {
  const s = shop(),
    q = new Quests(s)
  q.start()
  q.hear('carried-e')
  // Leaving in the middle of the tick does not ask for it again.
  const back = new Quests(shop(s.all))
  assert.ok(back.on)
  assert.equal(back.quest.id, 'ride-99')
  back.stop()
  const later = new Quests(shop(s.all))
  assert.ok(later.on, 'the first copy of the shop never heard stop')
  const t = shop(s.all),
    off = new Quests(t)
  off.stop()
  const again = new Quests(shop(t.all))
  assert.ok(!again.on && !again.quest)
  again.start()
  assert.equal(again.quest.id, 'ride-99', 'on again carries on')
})

test('how many are left is known with quests off too, for the mark over the guide', () => {
  const s = shop(),
    q = new Quests(s)
  assert.equal(q.undone, ORDER.length)
  q.start()
  q.hear('carried-e')
  q.stop()
  assert.equal(q.undone, ORDER.length - 1)
  const all = new Quests(shop({ 'rewind-quests': { on: false, done: ORDER } }))
  assert.equal(all.undone, 0)
})

test('something odd in the browser is the same as nothing', () => {
  for (const bad of [7, 'x', [], { on: 1 }, { on: true, done: 'x' }, { on: true, done: ['nope', 4, null] }]) {
    const q = new Quests(shop({ 'rewind-quests': bad }))
    assert.equal(q.done.size, 0)
    q.start()
    assert.equal(q.quest.id, 'carry-e')
  }
})

test('a quest can be skipped, and so can the last one, which ends them', () => {
  const s = shop(),
    q = new Quests(s)
  q.start()
  for (const id of ORDER.slice(0, -1)) {
    assert.equal(q.quest.id, id)
    assert.equal(q.skip(), 'next')
    assert.deepEqual(new Quests(shop(s.all)).quest?.id, ORDER[ORDER.indexOf(id) + 1], 'and that is saved')
  }
  assert.ok(q.quest.last)
  assert.equal(q.skip(), 'over')
  assert.ok(!q.on && !new Quests(shop(s.all)).on)
  // Another go is from the top.
  q.start()
  assert.equal(q.quest.id, 'carry-e')
  assert.equal(q.done.size, 0)
})

test('the first day and quests never have a card up at the same time', () => {
  const all = [false, true]
  for (const on of all)
    for (const guide of all)
      for (const started of all)
        for (const playing of all) {
          const shows = mayShow({ on, guide, started, playing })
          assert.ok(!(shows && guide), 'the first day goes first')
          assert.equal(shows, on && started && !guide && !playing)
        }
})

test('the photo quest is done by a first photo of a building from outside, and by no other', () => {
  const m = { id: 1, placeId: 'A', year: 2026, kind: 'outside', mediaType: 'image' }
  assert.ok(firstOf(m, [m]))
  assert.ok(firstOf(m, [m, { ...m, id: 2, placeId: 'B' }, { ...m, id: 3, year: 2025 }]))
  assert.ok(firstOf(m, [m, { ...m, id: 4, kind: 'words', mediaType: null }]))
  assert.ok(!firstOf(m, [m, { ...m, id: 5 }]), 'it had one')
  assert.ok(!firstOf({ ...m, placeId: null }, []))
  assert.ok(!firstOf({ ...m, kind: 'moment' }, []))
  assert.ok(!firstOf({ ...m, mediaType: 'video' }, []))
})

test('the light goes to the nearest one', () => {
  const near = { x: 3, z: 4 }
  assert.equal(nearestTo({ x: 0, z: 0 }, [{ x: 30, z: 0 }, near]), near)
  assert.equal(nearestTo({ x: 0, z: 0 }, []), null)
})

test('every card has words for a computer and for a phone, and a phone is never told to press a key', () => {
  const key = code => `<${code}>`
  for (const q of QUESTS)
    for (const phone of [false, true]) {
      const words = q.say({ phone, key })
      assert.equal(words.length, 2, q.id)
      assert.ok(
        words.every(w => w && /\.$/.test(w)),
        q.id,
      )
      if (phone) assert.doesNotMatch(words.join(' '), /<|Press|Click/, q.id)
    }
})
