// A full server: what it says, and what the page does about it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import WebSocket from 'ws'
import { after, asks, FULL, gap, readHealth, ROOM, SORRY, textOf } from '../public/walk/online/queue-logic.js'
import { serve, until, wait } from './helpers/server.mjs'

test('the words are the ones we agreed on', () => {
  assert.equal(
    FULL,
    'Campus is full. Walk around while you wait. When someone leaves, Connect lights up. First come, first served.',
  )
  assert.equal(ROOM, 'The main server has room.')
  assert.equal(SORRY, 'sorry no server for queue :P')
  assert.deepEqual(['', 'full', 'room', 'joining'].map(textOf), ['', FULL, ROOM, ROOM])
})
test('only a server that answers and says it is full makes anyone wait', () => {
  assert.equal(readHealth({ ok: true, people: 100, full: true }), 'full')
  assert.equal(readHealth({ ok: true, people: 3, full: false }), 'room')
  assert.equal(readHealth({ ok: true, people: 3 }), 'room', 'a server from before this')
  for (const none of [undefined, null, {}, { ok: false, full: true }]) assert.equal(readHealth(none), 'down')
  assert.equal(after('', 'full'), 'full')
  assert.equal(after('', 'room'), '')
  assert.equal(after('', 'down'), '')
})
test('there is room until someone else takes it, and only Connect joins', () => {
  assert.equal(after('full', 'room'), 'room')
  assert.equal(after('room', 'full'), 'full')
  assert.equal(after('full', 'press'), '', 'there is no button then')
  assert.equal(after('room', 'press'), 'joining')
  assert.equal(after('joining', 'full'), 'full', 'someone got there first')
  for (const state of ['full', 'room', 'joining']) {
    assert.equal(after(state, 'in'), '')
    assert.equal(after(state, 'down'), '')
  }
  assert.deepEqual(['', 'full', 'room', 'joining'].filter(asks), ['full', 'room'])
})
test('nobody asks more often than every 15 seconds, or all together', () => {
  assert.equal(gap(0), 15000)
  assert.equal(gap(1), 20000)
  for (let i = 0; i < 100; i++) assert.ok(gap() >= 15000 && gap() <= 20000)
})

const health = async base => (await fetch(`${base}/api/health`)).json()

test('the server says when it is full, and when there is room again', async t => {
  const { base, port, player } = await serve(t, { players: { crowd: 2 } })
  assert.equal((await health(base)).full, false)
  const a = await player()
  await player()
  assert.equal((await health(base)).full, true)
  await once(new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: base }), 'error')
  a.ws.close()
  await until(() => a.ws.readyState === 3)
  await wait(50)
  assert.equal((await health(base)).full, false)
  await player()
})

// The real page files, against a real server, with just enough of a page for them to write on.
test('a visitor to a full server waits, is told of room, and gets in by pressing Connect', async t => {
  const { app, base, port, player } = await serve(t, { players: { crowd: 2 } })
  const node = (tag, props = {}, ...kids) => ({
    ...{ kids: [], append: (...k) => k, after() {}, setAttribute() {} },
    replaceChildren(...k) {
      this.kids = k
    },
    ...{ ...props, tag },
    ...(kids.length && { kids }),
  })
  Object.assign(globalThis, {
    location: { protocol: 'http:', host: `127.0.0.1:${port}`, hash: '' },
    history: { replaceState() {} },
    addEventListener() {},
  })
  const { Others } = await import('../public/walk/people/people.js'),
    { default: makeLobby } = await import('../public/walk/online/lobby.js'),
    { default: makeQueue } = await import('../public/walk/online/queue.js')
  const others = new Others({ add() {} }, { land: { at: () => 0 }, onCount() {}, onMemory() {} }),
    nodes = {},
    said = [],
    game = {
      ...{ others, id: 'ubcv', phone: true, el: node, mods: [], state: { started: true } },
      ...{ busy: () => false, resume() {}, toast: text => said.push(text), keyName: k => k, card() {} },
      store: { get: (k, or) => or, set() {} },
      $: id => (nodes[id] ??= node('div')),
    }
  let tries = 0
  others.line = () => {
    tries++
    const ws = new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: base })
    ws.on('error', () => {})
    return ws
  }
  await makeLobby(game)
  let box
  game.$('company').after = made => (box = made)
  const mod = makeQueue(game),
    later = () => mod.update(0, performance.now() + 60e3),
    is = state => until(() => game.queue.state === state, `"${state}"`),
    leave = async p => {
      p.ws.close()
      await until(() => p.ws.readyState === 3)
      await wait(50)
    }
  t.after(() => others.quit())

  const a = await player(),
    b = await player()
  others.join('ubcv', 'Cy', 1)
  await is('full')
  assert.equal(box.hidden, false)
  assert.equal(box.kids[0].textContent, FULL)
  assert.equal(box.kids[1].textContent, SORRY)
  await wait(1300)
  assert.equal(tries, 1, 'it does not keep trying by itself')
  assert.equal(others.lost, false, 'so it does not say it is reconnecting')
  assert.ok(!mod.key('KeyJ'), 'nothing to press yet')

  await game.lobby.start()
  assert.deepEqual(said.splice(0), [FULL], 'no private lobby either')
  assert.equal(tries, 1)

  await leave(a)
  mod.update(0, performance.now())
  await wait(100)
  assert.equal(game.queue.state, 'full', 'too soon to ask again')
  later()
  await is('room')
  assert.equal(box.kids[0].textContent, ROOM)
  assert.equal(box.kids[1].kids[0], 'Connect')
  await wait(100)
  assert.equal(tries, 1, 'only Connect joins')

  const quicker = await player()
  box.kids[1].onclick()
  assert.equal(game.queue.state, 'joining')
  await is('full')
  assert.equal(tries, 2)

  await leave(quicker)
  later()
  await is('room')
  assert.ok(mod.key('KeyJ'))
  await is('')
  await until(() => game.lobby.id, 'a lobby')
  assert.equal(game.lobby.open, true)
  assert.equal(box.hidden, true)

  // Someone playing on a full server keeps their place when they ask for a private lobby.
  const { room } = game.lobby
  await game.lobby.start()
  assert.deepEqual(said.splice(0), [FULL])
  assert.equal(game.lobby.room, room)
  assert.equal(others.ws.readyState, 1)

  // Dropping off while someone else takes the place means waiting like anyone else.
  others.ws.close()
  await until(() => !others.ws, 'the line to go')
  const other = await player()
  await is('full')
  await leave(other)
  later()
  await is('room')
  game.queue.notice()[1].onclick()
  await until(() => others.ws?.readyState === 1 && !game.queue.state, 'the way back in')

  await leave(b)
  await game.lobby.start()
  await until(() => !game.lobby.open, 'a private lobby, now that there is room')

  // A server that stops answering is not full.
  await app.stop()
  await until(() => others.lost, 'reconnecting')
  assert.equal(game.queue.state, '')
})
