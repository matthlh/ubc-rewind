// Playing volleyball: volley.js as it runs in the game, with one or two people at the court.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as V from '../public/walk/play/volley-logic.js'
import { player, together } from './helpers/volley.mjs'

const { COURT } = V
// Someone behind the back line on side 0 with the ball in their hands.
function server(more) {
  const p = player({ at: [-COURT.long - 0.7, 0.7], ...more })
  p.run()
  p.pickUp()
  p.run()
  assert.equal(p.S.phase, 'held')
  assert.equal(p.body.userData.holding, 2, 'both hands on the ball')
  return p
}

test('your hands come down however the ball leaves them', () => {
  const ways = {
    'put down with Q': p => p.mod.key('KeyQ'),
    'walked off with it': p => p.put(-16, 0),
    'gone somewhere else at once': p => p.put(-400, 0),
    'a new game': p => p.volley.chooseGame(1),
    'a new lobby': p => p.mod.fresh(),
    served(p) {
      p.volley.down()
      p.volley.up()
      assert.ok(p.until(() => p.S.phase === 'live', 1) !== null)
    },
    'knocked over': p => (p.body.userData.limp = true),
  }
  for (const [how, go] of Object.entries(ways)) {
    const p = server()
    go(p)
    for (let i = 0; i < 3; i++) p.run()
    assert.equal(p.body.userData.holding, 0, how)
  }
})

test('your hands come down when the ball goes to somebody else, and theirs when it leaves them', () => {
  const a = server(),
    b = player({ id: 2, at: [-4, 2] }),
    go = together(a, b),
    seen = (p, id) => p.game.others.people.get(id).body.userData.holding
  go(2)
  assert.equal(b.S.by, 1)
  assert.equal(seen(b, 1), 2, 'they see who has it')
  // Nobody serves for a while, so it goes to the next one.
  go(25, () => b.S.by !== 1 || b.S.who)
  go(0.2)
  assert.equal(a.body.userData.holding, 0)
  assert.equal(seen(b, 1), 0)
  // And a friend who puts it down.
  const c = server(),
    d = player({ id: 2, at: [-4, 2] }),
    on = together(c, d)
  on(2)
  assert.equal(seen(d, 1), 2)
  c.mod.key('KeyQ')
  on(0.2)
  assert.deepEqual([c.body.userData.holding, seen(d, 1)], [0, 0])
})

test('what you carry stays in your hand', () => {
  const p = server()
  p.game.hands.item = { kind: 'cup' }
  p.body.userData.holding = 1 // as items.js does every frame
  p.run()
  assert.equal(p.S.phase, 'idle', 'the ball is put down')
  assert.equal(p.body.userData.holding, 1)
})
