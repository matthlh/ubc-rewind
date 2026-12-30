// IKB as a drawing during a first day, and finished for everyone else. See buildings/ikb-look.js.
import assert from 'node:assert/strict'
import test from 'node:test'
import { draft, DRAFT_V, dressIkb } from '../public/walk/buildings/ikb-look.js'
import { IKB, ikbLook } from '../public/walk/buildings/ikb-look-logic.js'
import { buildings, read } from './helpers/campus.mjs'

test('IKB is the only building the shaders can take for it', () => {
  const [, year] = /aYear - (\d+)\./.exec(DRAFT_V.main),
    all = buildings({ extras: read('ubcv.extras') })
  assert.deepEqual(
    all.filter(b => Math.abs(b.year - year) < 1).map(b => b.id),
    [IKB],
  )
})

test('it is a drawing only while a first day is about to start or has its photo to come', () => {
  const look = (coming, errands, added) => ikbLook({ coming, errands, added })
  assert.equal(look(true, false, false), 'draft', 'a new player on the start screen')
  assert.equal(look(false, true, false), 'draft', 'on the errands')
  assert.equal(look(false, true, true), 'finished', 'with the sample photo in')
  assert.equal(look(false, false, false), 'finished', 'skipped, done, or never on it')
  assert.equal(look(false, false, true), 'finished')
})

test('it changes over a second or two, at once when asked, and waits while a phone is in the way', () => {
  dressIkb('draft')
  assert.equal(draft.value, 1)
  dressIkb('finished', 0)
  assert.equal(draft.value, 1)
  let time = 0
  for (let was = 1; draft.value > 0; time += 0.05) {
    dressIkb('finished', 0.05)
    assert.ok(draft.value < was)
    was = draft.value
  }
  assert.ok(time > 0.8 && time < 3, `${time} seconds`)
  dressIkb('finished', 9)
  assert.equal(draft.value, 0)
})
