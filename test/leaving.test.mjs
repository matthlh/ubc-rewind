// Leaving a private server you host, from the Private server page. Main menu asks the same question: see main-menu.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { goPublic, offers } from '../public/walk/online/leaving.js'

const lobby = more => ({ room: 'h-abc', open: false, hosting: false, now: 1, ...more })

test('a host is not offered another private server, and everyone else still is', () => {
  assert.deepEqual(offers(lobby({ hosting: true }), 0), { join: true, start: false })
  assert.deepEqual(offers(lobby(), 0), { join: true, start: true })
  assert.deepEqual(offers(lobby({ room: '', open: true }), 0), { join: true, start: true }, 'walking alone')
  assert.deepEqual(offers(lobby({ room: 'p-1', open: true }), 0), { join: false, start: false }, 'it is at the top')
  assert.equal(offers(lobby(), 2).join, false, 'the list has them')
})

function pretend(more) {
  const did = [],
    game = {
      el: (tag, props = {}, ...kids) => ({ tag, kids, ...props }),
      $: () => ({ close() {} }),
      card: (...asked) => (game.asked = asked),
      others: { send: m => did.push(m.t) },
      lobby: lobby({ go: room => did.push(`go ${room}`), ...more }),
      did,
    }
  globalThis.document = { querySelectorAll: () => [] }
  return game
}

test('a host is asked before a public server, and only then does theirs close', () => {
  const game = pretend({ hosting: true })
  goPublic(game, 'p-2')
  assert.deepEqual(game.did, [])
  const [yes, no] = game.asked[2].kids
  no.onclick()
  assert.deepEqual(game.did, [])
  yes.onclick()
  assert.deepEqual(game.did, ['close', 'go p-2'])
})
test('a guest goes at once', () => {
  const game = pretend()
  goPublic(game, 'p-2')
  assert.deepEqual(game.did, ['go p-2'])
  assert.equal(game.asked, undefined)
})
