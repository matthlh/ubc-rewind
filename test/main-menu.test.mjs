// Main menu: a host closes their private server for everyone in it, and coming back from the start screen is like arriving.
import test from 'node:test'
import assert from 'node:assert/strict'
import makeMainMenu from '../public/walk/screen/main-menu.js'
import { serve, until, wait } from './helpers/server.mjs'

test('only the host can close a server, everyone in it is told, and its link is good for a new one', async t => {
  const { player } = await serve(t),
    host = await player({ make: true }),
    { room, id } = await host.heard('room'),
    friend = await player({ room }),
    other = await player()
  await friend.heard('room')
  await other.heard('room')
  friend.send({ t: 'close' })
  other.send({ t: 'close' })
  await wait(150)
  for (const p of [host, friend, other]) assert.ok(!p.got.some(m => m.t === 'no'))
  host.send({ t: 'close' })
  assert.equal((await friend.heard('no')).why, 'ended')
  await until(() => friend.ws.readyState === 3, 'their line to close')
  assert.ok(!friend.got.some(m => m.t === 'rules' && m.host !== id), 'nobody was made host on the way out')
  assert.equal(other.ws.readyState, 1)
  // Nobody was removed, so the same people may use the link again.
  const again = await player({ room })
  assert.equal((await again.heard('room')).room, room)
})

function pretend({ open = true, room = 'p-1', hosting = false, people = 0, now = 1 } = {}) {
  const did = [],
    node = (tag, props = {}, ...kids) => ({ tag, kids, ...props }),
    card = { closed: 0, close: () => card.closed++ }
  const game = {
    id: 'ubcv',
    ...{ did, el: node, $: () => card, state: { started: true }, body: { userData: {} }, cheat: {} },
    mods: [{ fresh: () => did.push('fresh') }],
    others: {
      people: new Map(Array.from({ length: people }, (_, i) => [i, {}])),
      send: m => did.push(m.t),
      quit: () => did.push('quit'),
    },
    lobby: { open, room, hosting, now, leave: quiet => did.push(`leave ${quiet}`) },
    card: (title, ...rest) => (game.asked = [title, ...rest]),
    toStart: () => {
      did.push('start screen')
      game.state.started = false
    },
  }
  globalThis.location = { hash: '' }
  makeMainMenu(game)
  return game
}

test('in a public server it goes at once, and Start finds you a public one', () => {
  const game = pretend()
  game.mainMenu()
  assert.deepEqual(game.did, ['leave true', 'start screen'])
  assert.equal(location.hash, '')
})
test('a guest goes at once too, and Start goes back to the same private server', () => {
  const game = pretend({ open: false, room: 'h-abc' })
  game.mainMenu()
  assert.deepEqual(game.did, ['leave true', 'start screen'])
  assert.equal(location.hash, '#ubcv/~h-abc')
})
test('a host is asked first, and only then does it close', () => {
  const game = pretend({ open: false, room: 'h-abc', hosting: true, people: 2 })
  game.mainMenu()
  assert.deepEqual(game.did, [])
  assert.match(game.asked[1].textContent, /everyone in it/)
  const [yes, no] = game.asked[2].kids
  no.onclick()
  assert.deepEqual(game.did, [])
  assert.equal(game.asked[0].corner, false, 'no Close that means keep it open')
  assert.ok(no.autofocus && !yes.autofocus, 'Enter keeps the server')
  yes.onclick()
  assert.deepEqual(game.did, ['close', 'leave true', 'start screen'])
  assert.equal(location.hash, '', 'not back into the one that closed')
})
// The site goes live before the game server does, and an older server passes the lobby on instead of closing it.
test('a host on a game server too old to close is not told that it closes', () => {
  const game = pretend({ open: false, room: 'h-abc', hosting: true, people: 2, now: 0 })
  game.mainMenu()
  assert.equal(game.asked, undefined)
  assert.deepEqual(game.did, ['close', 'leave true', 'start screen'])
})
test('walking alone, with no server at all', () => {
  const game = pretend()
  game.lobby = undefined
  game.mainMenu()
  assert.deepEqual(game.did, ['quit', 'fresh', 'start screen'])
  game.mainMenu()
  assert.equal(game.did.length, 3, 'already there')
})
