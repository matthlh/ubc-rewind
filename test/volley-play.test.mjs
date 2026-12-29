// Playing volleyball: volley.js as it runs in the game, with one or two people at the court.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as V from '../public/walk/play/volley-logic.js'
import { lucky, player, together } from './helpers/volley.mjs'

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

// Plays on by itself: whoever has to serve does, and nobody moves. Gives every serve as { side, role }, with who won it.
function points(all, go, most = 14, seconds = 240) {
  const list = [],
    [a] = all
  let was = ''
  go(seconds, () => {
    const { S } = a
    for (const p of all)
      if (p.S.phase === 'held' && !p.S.who && p.S.by === p.id && p.volley.clock - p.S.since > 0.3) {
        const s = Math.sign(p.at.u)
        p.put(s * (COURT.long + 0.7), 0.7, [-s, 0])
        p.volley.down()
        p.volley.up()
      }
    if (S.kind === 'serve' && was !== 'serve') {
      const who = S.who ? a.volley.bots[S.who - 1] : a.volley.folk.find(p => p.id === `p${S.by}`)
      list.push({ side: who.side, role: who.role, id: who.id })
    }
    if (S.phase === 'dead' && was !== 'dead' && S.counts && list.length) list.at(-1).to = S.first
    was = S.phase === 'live' ? S.kind : S.phase
    return list.length >= most && S.phase === 'dead'
  })
  return list
}
// The same one again while they win, and the next one on the team when they win the serve back. turns: whose turn it was on each
// side when the first of these was served. Gives how often it went on.
function inOrder(list, turns) {
  const last = [...turns]
  let gone = 0
  assert.equal(list[0].role, last[list[0].side], 'the first one')
  list.slice(1).forEach(({ side, role }, i) => {
    const before = list[i]
    assert.equal(side, before.to, 'whoever won the point serves')
    if (before.to !== before.side) {
      last[side] = (last[side] + 1) % 6
      gone++
    }
    assert.equal(role, last[side], `serve ${i + 2}`)
  })
  return gone
}

test('by yourself with bots you serve in turn with them, and not every time', () => {
  lucky(7)
  const p = server(),
    go = together(p),
    list = points([p], go, 24, 600)
  assert.ok(list.length >= 24, `${list.length}`)
  assert.equal(list[0].id, 'p1', 'whoever picks it up starts')
  assert.ok(inOrder(list, [1, -1]) > 2)
  const ours = list.filter(s => s.side === 0)
  assert.ok(
    ours.some(s => s.id !== 'p1'),
    JSON.stringify(ours),
  )
})

test('everyone works out the same server, also someone who joined halfway when the others leave', () => {
  lucky(7)
  const a = server({ id: 1 }),
    b = player({ id: 2, at: [-4, 2] }),
    go = together(a, b)
  go(2)
  const list = points([a, b], go, 6)
  inOrder(list, [1, -1])
  assert.deepEqual(a.S.turns, b.S.turns)
  // A third one arrives, and the other two are gone before the next serve, which is a bot's.
  const c = player({ id: 3, at: [5, 2] }),
    all = together(a, b, c)
  all(2)
  assert.deepEqual(c.S.turns, a.S.turns, 'they hear whose turn it was')
  points([a, b, c], all, 1)
  all(60, () => a.S.phase === 'held' && a.S.who && c.S.seq === a.S.seq)
  const { turns } = a.S
  c.game.others.people.clear()
  assert.ok(inOrder(points([c], together(c), 8), turns) > 0)
})

test('whoever has the ball and does not serve loses the turn to the next one on the team', () => {
  const a = server(),
    b = player({ id: 2, at: [-4, 2] }),
    go = together(a, b)
  go(2)
  assert.equal(b.S.by, 1)
  const { role } = b.volley.folk.find(p => p.id === 'p1')
  go(25, () => b.S.by !== 1 || b.S.who)
  assert.equal(b.S.phase, 'held')
  const now = b.S.who ? b.volley.bots[b.S.who - 1].role : b.volley.folk.find(p => p.n === b.S.by).role
  assert.equal(now, (role + 1) % 6)
  go(0.5)
  assert.deepEqual([a.S.who, a.S.by, a.S.turns], [b.S.who, b.S.by, b.S.turns])
})
