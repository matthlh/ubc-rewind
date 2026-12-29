import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import WebSocket from 'ws'
import { form, serve, until, wait } from './helpers/server.mjs'

const LADNER = 'VBL10376'
// Every position someone has been sent, as [id, x, y, z, turn, pose?].
const rows = p => p.got.filter(m => m.t === 'all').flatMap(m => m.people)

test('people see each other, and only from the same site', async t => {
  const { port, base, player } = await serve(t)
  const stranger = new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: 'https://elsewhere.example' })
  await once(stranger, 'error')

  const a = await player({ name: 'Ada' }),
    b = await player({ name: 'Bo' })
  assert.equal((await a.heard('who')).name, 'Bo')
  assert.equal((await b.heard('who')).name, 'Ada')
  a.send('not json')
  a.send({ t: 'at', x: 'NaN', y: 0, z: 0, r: 0 })
  a.send('null')
  a.send({ t: 'at', x: 10, y: 0, z: 20, r: 1 })
  b.send({ t: 'at', x: 1, y: 0, z: 2, r: 0 })
  assert.deepEqual((await b.heard('all')).people[0].slice(1), [10, 0, 20, 1])
  a.send({ t: 'say', text: 'x'.repeat(500) })
  assert.equal((await b.heard('say')).text.length, 140)

  const data = form({
    kind: 'words',
    year: 2020,
    body: 'Hello',
    placeId: LADNER,
    lng: '-123.25',
    lat: '49.26',
    facing: '1.5',
  })
  const { memory } = await (await fetch(`${base}/api/memories`, { method: 'POST', body: data })).json()
  assert.deepEqual([memory.lng, memory.lat, memory.facing], [-123.25, 49.26, 1.5])
  assert.equal((await b.heard('memory')).memory.id, memory.id)

  a.ws.close()
  await b.heard('bye')
  // A few steps is not a walk, so nothing is kept.
  assert.deepEqual(await (await fetch(`${base}/api/trails?campus=ubcv`)).json(), [])

  const page = await fetch(base)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-security-policy'), /script-src 'self' 'sha256-/)
  assert.match(
    page.headers.get('content-security-policy'),
    /frame-src https:\/\/embed\.reddit\.com/,
    'only Reddit posts open in a frame',
  )
})

test('messages made to cause trouble do not stop the server', async t => {
  const { base, player } = await serve(t),
    trap = { toString: 1, valueOf: 1 }
  const bad = await player({ hi: false })
  for (const m of [
    [],
    7,
    { t: trap },
    { t: 'constructor' },
    { t: 'hi', campus: trap },
    { t: 'hi', campus: 'constructor' },
    { t: 'hi', campus: 'ubcv', name: trap, look: trap },
    { t: 'constructor' },
    { t: 'at', x: trap, y: 0, z: 0, r: 0 },
    { t: 'do', k: 'push', n: [trap, 1e9, 2], to: trap },
    { t: 'say', text: trap },
  ])
    bad.send(m)
  const good = await player({ name: 'Ada' })
  assert.deepEqual(await good.heard('who'), { t: 'who', id: 1, name: '', look: 0 })
  assert.equal((await fetch(base)).status, 200)
})

test('someone who floods the server is cut off, and nobody else is', async t => {
  const { player } = await serve(t),
    calm = await player(),
    loud = await player()
  let closed = false
  loud.ws.on('close', () => (closed = true))
  for (let i = 0; i < 3000; i++) loud.send({ t: 'at', x: i / 10, y: 0, z: 0, r: 0 })
  await until(() => closed, 'the line to close')
  await calm.heard('bye')
  assert.equal(calm.ws.readyState, WebSocket.OPEN)
})

test('you hear about people when they move, less often far away, and always where they end up', async t => {
  const { player } = await serve(t),
    me = await player(),
    close = await player(),
    distant = await player(),
    ids = me.got
  await until(() => ids.filter(m => m.t === 'who').length === 2, 'both people')
  const [closeId, distantId] = ids.filter(m => m.t === 'who').map(m => m.id)
  const at = (p, x) => p.send({ t: 'at', x, y: 0, z: 0, r: 0 })
  at(me, 0)
  for (let i = 0; i <= 12; i++) {
    at(close, 10 + i)
    at(distant, 1000 + i)
    await wait(100)
  }
  const of = id => rows(me).filter(r => r[0] === id)
  await until(() => of(distantId).at(-1)?.[1] === 1012, 'the far one to arrive')
  assert.equal(of(closeId).at(-1)[1], 22)
  assert.ok(of(closeId).length >= 8, `${of(closeId).length} times close by`)
  assert.ok(of(distantId).length <= 3, `${of(distantId).length} times far away`)
  // Nobody is moving now, so there is nothing to say.
  const heard = me.got.length
  await wait(350)
  assert.equal(me.got.length, heard)
  // Someone new still hears where everyone is standing.
  const late = await player()
  at(late, 5)
  await until(() => new Set(rows(late).map(r => r[0])).size === 3, 'everyone to show up')
})

test('a real walk is kept, even when the server stops first', async t => {
  const { app, dir, player } = await serve(t, { players: { step: 20 } }),
    a = await player()
  for (let i = 0; i < 40; i++) {
    a.send({ t: 'at', x: i * 4, y: 0, z: 0, r: 0 })
    await wait(20)
  }
  let left = false
  app.once('close', () => (left = true))
  await app.stop()
  assert.ok(left)
  const db = new DatabaseSync(join(dir, 'rewind.db'))
  const [walk, ...more] = db.prepare('SELECT campus, points FROM trails').all()
  db.close()
  assert.equal(more.length, 0)
  assert.ok(walk.campus === 'ubcv' && JSON.parse(walk.points).length > 10)
})

test('lines that say nothing are closed, and a full house takes no more', async t => {
  const { port, base, player } = await serve(t, { players: { hello: 80, crowd: 2 } }),
    quiet = await player({ hi: false }),
    here = await player()
  await assert.rejects(once(new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: base }), 'open'))
  await once(quiet.ws, 'close')
  assert.equal(here.ws.readyState, WebSocket.OPEN)
  await player()
})

test('a line that went dead goes as soon as its player is back, and a second window stays', async t => {
  const { player } = await serve(t),
    a = await player({ name: 'Ada' }),
    { id, room, pass } = await a.heard('room'),
    window2 = await player({ name: 'Ada', room, pass }),
    { id: id2 } = await window2.heard('room'),
    b = await player({ name: 'Bo', room }),
    left = () => b.got.filter(m => m.t === 'bye').map(m => m.id)
  await b.heard('room')
  // Nothing is read from this one any more, so nothing is answered either, as when Wi-Fi drops.
  a.ws.pause()
  const back = await player({ name: 'Ada', room, pass })
  await back.heard('room')
  await until(() => left().includes(id), 'the frozen copy to go', 250)
  await wait(300)
  assert.ok(!left().includes(id2))
  assert.equal(window2.ws.readyState, WebSocket.OPEN)
  assert.equal(back.ws.readyState, WebSocket.OPEN)
  a.ws.terminate()
})
