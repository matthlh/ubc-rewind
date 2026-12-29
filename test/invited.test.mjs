// Opening an invite when the friend who sent it is not there: to a private lobby on the server.
import test from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { serve, until, wait } from './helpers/server.mjs'

const node = (tag, props = {}, ...kids) => ({ tag, kids, after() {}, ...props })

// The real lobby.js against a real server, as someone who opened this link.
async function open(t, { base, port }, hash) {
  Object.assign(globalThis, {
    location: { protocol: 'http:', host: `127.0.0.1:${port}`, hash },
    history: { replaceState() {} },
    addEventListener() {},
  })
  const { Others } = await import('../public/walk/people/people.js'),
    { default: makeLobby } = await import('../public/walk/online/lobby.js')
  const others = new Others({ add() {} }, { land: { at: () => 0 }, onCount() {}, onMemory() {} }),
    nodes = {},
    said = []
  // Bodies need a page to draw on. Only who is here matters.
  others.hear = function (message) {
    if (message.t === 'who') this.people.set(message.id, { name: message.name })
    if (message.t === 'bye') this.people.delete(message.id)
    for (const ear of this.ears) ear(message)
  }
  others.leave = id => others.people.delete(id)
  others.line = () => new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: base })
  const game = {
    ...{ others, id: 'ubcv', phone: false, el: node, mods: [], state: { started: true } },
    ...{ toast: text => said.push(text), keyName: () => 'Esc', card() {} },
    store: { get: (k, or) => or, set() {} },
    $: id => (nodes[id] ??= node('div')),
  }
  await makeLobby(game)
  t.after(() => others.quit())
  others.join('ubcv', 'Bo', 1)
  await until(() => game.lobby.id, 'a lobby')
  await wait(100)
  return { others, game, said }
}

test('an invite to a private lobby with nobody in it says so once, and how to meet people', async t => {
  const at = await serve(t),
    host = await at.player({ make: true }),
    { room } = await host.heard('room'),
    link = `#ubcv/~${room}`

  const friend = await open(t, at, link)
  assert.equal(friend.game.lobby.room, room)
  assert.deepEqual(friend.said, [], 'the friend is there, so nothing is said')
  friend.others.quit()
  host.ws.close()
  await until(() => host.ws.readyState === 3)
  await wait(100)

  const { game, others, said } = await open(t, at, link)
  assert.equal(game.lobby.room, room)
  assert.deepEqual(said.splice(0), [
    'Nobody else is here right now. To join a public server, press Esc, then Private server.',
  ])
  // Coming back after the line dropped is not opening an invite.
  others.again()
  await until(() => others.ws?.readyState === 1)
  await wait(100)
  assert.equal(game.lobby.room, room)
  assert.deepEqual(said, [])

  // Nor is a lobby you start yourself, or a public one.
  await game.lobby.start()
  await until(() => game.lobby.room !== room)
  assert.equal(said.splice(0).length, 1, 'only that it is your private lobby')
  game.lobby.go()
  await until(() => game.lobby.open)
  await wait(100)
  assert.deepEqual(said, [])
})
