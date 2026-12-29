// Costumes, things to throw, drawings and the E all belong to one lobby. These run the real server.
import test from 'node:test'
import assert from 'node:assert/strict'
import { HOME } from '../public/walk/play/carry-logic.js'
import { ITEMS } from '../public/walk/play/items-logic.js'
import { pack } from '../public/walk/play/marker-logic.js'
import * as V from '../public/walk/play/volley-logic.js'
import { serve, until, wait } from './helpers/server.mjs'

const BALL = ITEMS.findIndex(i => i[0] === 'basketball'),
  MARKER = ITEMS.findIndex(i => i[0] === 'marker')
const drawing = () => {
  const [, x, z, ink] = ITEMS[MARKER]
  return pack(
    ink,
    null,
    [0, 0.5, 1].map(d => ({ x: x + d, y: 95, z })),
  )
}
const did = (p, k, id) => p.got.filter(m => m.t === 'do' && m.k === k && (id === undefined || m.id === id))
// The server takes ten a second.
const acts = async (p, ...list) => {
  for (const [k, ...n] of list) {
    p.send({ t: 'do', k, n })
    await wait(110)
  }
}
async function come(player, i, more) {
  const p = await player(more)
  Object.assign(p, await p.heard('room'), { t: undefined })
  p.send({ t: 'at', x: ITEMS[i][1], y: 0, z: ITEMS[i][2], r: 0 })
  return p
}

test('what happens in one lobby stays there', async t => {
  const { player } = await serve(t),
    host = await come(player, BALL, { make: true }),
    friend = await come(player, MARKER, { room: host.room }),
    other = await come(player, BALL)
  assert.equal(friend.room, host.room)
  assert.notEqual(other.room, host.room)

  host.send({ t: 'wear', wear: 'toque+' })
  host.send({ t: 'look', look: 777 })
  await acts(host, ['grab', BALL], ['paint', 3], ['lift', 0])
  await acts(friend, ['grab', MARKER], ['draw', ...drawing()], ['lift', 1])
  await acts(host, ['e', HOME.x, HOME.z, 0, 1])
  assert.equal((await friend.heard('wear')).wear, 'toque+')
  assert.equal((await friend.heard('look')).look, 777)
  for (const k of ['grab', 'paint', 'lift', 'e']) await until(() => did(friend, k, host.id).length, `their ${k}`)
  await until(() => did(host, 'draw', friend.id).length, 'the drawing')

  // The other lobby has its own ball, and an E nobody has touched.
  await acts(other, ['grab', BALL])
  assert.equal(did(other, 'lost').length, 0)
  assert.deepEqual(
    other.got.filter(m => ['who', 'wear', 'look', 'do'].includes(m.t)),
    [],
  )
  assert.equal(did(host, 'grab', other.id).length, 0)

  // Someone late to each finds only what happened there.
  const late = await player({ room: host.room }),
    early = await player()
  await until(() => did(late, 'lift').length === 2, 'both lifting')
  assert.deepEqual([...new Set(did(late, 'grab').map(m => m.n[0]))].sort(), [BALL, MARKER].sort())
  for (const k of ['lines', 'e', 'paint']) assert.equal(did(late, k).length, 1, k)
  assert.equal(late.got.find(m => m.t === 'who' && m.id === host.id).wear, 'toque+')
  await until(() => did(early, 'grab', other.id).length, 'the ball in the other lobby')
  assert.equal(early.got.filter(m => m.t === 'do').length, 1)
})

test('leaving puts down what you held, for that lobby alone', async t => {
  const { player } = await serve(t),
    a = await come(player, BALL, { make: true }),
    b = await come(player, BALL, { room: a.room }),
    other = await come(player, BALL)
  await acts(a, ['grab', BALL], ['lift', 2])
  a.ws.close()
  await b.heard('bye')
  await until(() => did(b, 'rest').length, 'the ball to drop')
  assert.deepEqual(did(b, 'lift', a.id).at(-1).n, [-1], 'and their hands are off the E')
  await acts(b, ['grab', BALL])
  assert.equal(did(b, 'lost').length, 0)
  assert.equal(did(other, 'rest').length, 0)
})

test('people who blocked each other share the ball and the E, but not drawings or pushes', async t => {
  const { player } = await serve(t),
    a = await come(player, BALL),
    b = await come(player, MARKER)
  a.send({ t: 'block', to: b.id })
  await b.heard('bye')
  await acts(
    b,
    ['grab', MARKER],
    ['draw', ...drawing()],
    ['push', 1, 0, 1],
    ['throw', ITEMS[MARKER][1], 96, ITEMS[MARKER][2], 1, 1, 1],
  )
  await acts(b, ['lift', 0], ['e', HOME.x, HOME.z, 0, 1])
  // Neither counts the other, so one pair of hands is enough here.
  await until(() => did(a, 'e', b.id).length, 'the E to go up')
  assert.equal(did(b, 'e').length, 0, 'and it was not refused')
  for (const k of ['grab', 'throw', 'lift']) assert.equal(did(a, k, b.id).length, 1, k)
  for (const k of ['draw', 'push']) assert.equal(did(a, k).length, 0, k)

  const { pass } = a
  a.ws.close()
  const back = await player({ pass })
  await until(() => did(back, 'e').length, 'the E')
  assert.equal(did(back, 'lines').length, 0, 'nor on the next visit')
  const c = await player()
  await until(() => did(c, 'lines').length, 'anyone else sees it')
})

// Only someone at the volleyball court can say what happened in the game, or change the teams.
const rally = seq =>
  V.pack({
    ball: new V.Ball(0, 1, 0, 0, 0, 0, 0),
    phase: 'dead',
    kind: 'spike',
    who: 0,
    by: 2,
    side: 0,
    touches: 1,
    first: 0,
    counts: true,
    why: 1,
    score: [14, 0],
    seq,
  })
test('the volleyball score, the teams and whose serve it is come only from someone at the court', async t => {
  const { player } = await serve(t),
    a = await player({ make: true })
  Object.assign(a, await a.heard('room'))
  const b = await player({ room: a.room })
  Object.assign(b, await b.heard('room'))
  assert.equal(b.room, a.room)
  a.send({ t: 'at', x: V.COURT.x, y: 0, z: V.COURT.z, r: 0 })
  const from = (k, id) => did(a, k, id).length
  // From the other end of campus: nobody hears it.
  b.send({ t: 'at', x: -2000, y: 0, z: -2000, r: 0 })
  await wait(150)
  await acts(b, ['volley', ...rally(100)], ['teams', 1, 2, 2, 5], ['turns', 2, 4])
  // And just outside the court's reach.
  b.send({ t: 'at', x: V.COURT.x + V.NEAR + 1, y: 0, z: V.COURT.z, r: 0 })
  await wait(150)
  await acts(b, ['volley', ...rally(101)], ['teams', 1, 2, 2, 6], ['turns', 2, 4])
  await wait(300)
  assert.equal(from('volley', b.id), 0)
  assert.equal(from('teams', b.id), 0)
  assert.equal(from('turns', b.id), 0)
  // At the court it goes through as before.
  b.send({ t: 'at', x: V.COURT.x + 3, y: 0, z: V.COURT.z - 2, r: 0 })
  await wait(150)
  await acts(b, ['volley', ...rally(102)], ['teams', 1, 2, 2, 7], ['turns', 2, -1])
  await until(() => ['volley', 'teams', 'turns'].every(k => from(k, b.id)), 'the volley, the teams and the turns')
  assert.deepEqual(V.unpack(did(a, 'volley', b.id)[0].n)?.seq, 102)
  assert.deepEqual(did(a, 'turns', b.id)[0].n, [2, -1])
  // Nonsense is not passed on, even from the court.
  await acts(b, ['volley', 1, 2, 3], ['teams', 1, 2, 2, 8, 9], ['turns', 2, 6])
  await wait(300)
  assert.equal(from('volley', b.id), 1)
  assert.equal(from('teams', b.id), 1)
  assert.equal(from('turns', b.id), 1)
})
