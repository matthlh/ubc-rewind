// Holding Tab, and the ping it shows. The keys themselves need a browser.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avatar, drawAvatar } from '../public/walk/people/avatar.js'
import { COSTUMES, HATS, wearOf } from '../public/walk/people/costumes.js'
import { fair } from '../public/walk/online/fair.js'
import { invited } from '../public/walk/online/invites.js'
import { EVERY, MOST, Ping } from '../public/walk/online/ping.js'
import { fit, inOrder, lobbyLine, titleOf } from '../public/walk/online/tab-list.js'
import { serve, until, wait } from './helpers/server.mjs'

test('a ping is the middle of the last few answers, and only answers we asked for count', () => {
  const p = new Ping()
  let now = 0
  const trip = ms => {
    const n = p.ask((now += EVERY))
    assert.ok(n > 0)
    p.back(n, (now += ms))
  }
  p.back(0, 5)
  p.back(7, 5)
  assert.equal(p.ms, null)
  trip(40.4)
  assert.equal(p.ms, 40)
  assert.equal(p.ask(now + 1), 0, 'not again at once')
  for (const ms of [50, 900, 45]) trip(ms)
  assert.ok(p.ms <= 50, 'one hiccup changes nothing')
  // An answer to something else, or a second one.
  const n = p.ask((now += EVERY))
  p.back(n + 1, now + 1)
  p.back('x', now + 1)
  p.back(n, now + 48)
  p.back(n, now + 1)
  assert.ok(p.ms >= 45 && p.ms <= 50)
})
test('a line that stops answering looks slow, and one that never did stays unknown', () => {
  const p = new Ping(),
    old = new Ping()
  p.back(p.ask(0), 30)
  let now = 0
  for (let i = 0; i < 400; i++) {
    now += 100
    p.ask(now)
    old.ask(now)
  }
  assert.ok(p.ms >= EVERY && p.ms <= MOST)
  assert.equal(old.ms, null)
})

test('everyone hears real pings from the server, but only when they ask, and not too often', async t => {
  const { player } = await serve(t),
    a = await player({ name: 'Ada' }),
    b = await player({ name: 'Bo' }),
    { id: me } = await a.heard('room'),
    { id: bo } = await a.heard('who')
  await wait(300)
  assert.ok(!a.got.some(m => ['ping', 'pings'].includes(m.t)), 'nothing unasked')
  // Neither of these says anything about them.
  b.send({ t: 'pong', n: 5 })
  b.send({ t: 'pong', n: { toString: 1 } })
  for (let i = 0; i < 5; i++) a.send({ t: 'pings' })
  const { of } = await a.heard('pings')
  assert.deepEqual(of.map(p => p[0]).sort(), [me, bo].sort())
  for (const [, ms] of of) assert.ok(Number.isInteger(ms) && ms >= 1 && ms < 1000)
  await wait(200)
  assert.equal(a.got.filter(m => m.t === 'pings').length, 1)
  assert.ok(!b.got.some(m => m.t === 'pings'))
  // People who blocked each other are not in it.
  a.send({ t: 'block', to: bo })
  await a.heard('bye')
  await wait(800)
  a.send({ t: 'pings' })
  const next = await until(() => a.got.filter(m => m.t === 'pings')[1], 'the next pings')
  assert.deepEqual(next.of.map(p => p[0]), [me]) // prettier-ignore
})
test('pings from someone else’s browser are checked', () => {
  const hear = fair()
  assert.deepEqual(hear('{"t":"pings","of":[[1,20],[2,-4],[3,1e9],["4",5],[5],[6,1.5],null,[7,9999]]}'), {
    t: 'pings',
    of: [[1, 20], [7, 9999]], // prettier-ignore
  })
  assert.deepEqual(hear('{"t":"pings","of":{"length":9}}').of, [])
  assert.deepEqual(hear('{"t":"ping","n":12,"x":1}'), { t: 'ping', n: 12 })
  assert.equal(hear('{"t":"ping","n":"12"}'), null)
})

test('the list fits the screen for any number of people', () => {
  assert.deepEqual(fit(1, 1280, 800), { columns: 1, rows: 1, shown: 1 })
  assert.deepEqual(fit(5, 1280, 800), { columns: 1, rows: 5, shown: 5 })
  assert.deepEqual(fit(20, 1280, 800), { columns: 2, rows: 10, shown: 20 })
  for (const [w, h] of [
    [1280, 800],
    [1600, 1000],
    [900, 600],
    [400, 500],
  ])
    // prettier-ignore
    for (let n = 1; n <= 100; n++) {
      const { columns, rows, shown } = fit(n, w, h)
      assert.ok(shown <= columns * rows && shown > 0 && shown <= n)
      assert.ok(rows * 30 + 84 + 130 < h + 100, `${n} at ${w} by ${h}`)
    }
  const { shown } = fit(100, 1280, 800)
  assert.ok(shown > 30 && shown < 100)
})
test('you come first, then the host, then whoever is nearest', () => {
  const all = [{ id: 0, d: Infinity }, { id: 4, d: 9 }, { id: 2, d: 90 }, { id: 3, d: 5 }, { id: 5, d: Infinity }] // prettier-ignore
  assert.deepEqual(inOrder(all, 0, 2), [0, 2, 3, 4, 5])
})
test('a lobby is called by what it is', () => {
  const mine = { id: 1, host: 1, open: false }
  assert.equal(titleOf(undefined, false, 1), 'Just you')
  assert.equal(titleOf(mine, true, 1), 'Just you')
  assert.equal(titleOf(mine, true, 2), 'Your server')
  assert.equal(titleOf({ ...mine, host: 2 }, true, 2, 'Bo'), 'Bo’s server')
  assert.equal(titleOf({ ...mine, host: 2 }, true, 2, ''), 'Private server')
  assert.equal(titleOf({ id: 1, host: 0, open: true }, true, 9), 'Public server')
})

test('everyone gets a picture, in anything they can wear, and the same look gets the same one', () => {
  const wears = ['', ...COSTUMES.map(c => (HATS.includes(c) ? wearOf(c) : wearOf(null, c)))]
  for (let look = 0; look < 300; look++)
    for (const wear of look % 40 ? [''] : wears) {
      const svg = drawAvatar(look, wear)
      assert.match(svg, /^<svg .*<\/svg>$/)
      assert.doesNotMatch(svg, /undefined|NaN|false|null/, `${look} ${wear}`)
    }
  assert.equal(avatar(5), avatar(5, ''))
  assert.notEqual(avatar(5), avatar(6))
  assert.notEqual(avatar(5), avatar(5, 'toque+'))
  // Whatever an odd browser sends as a look.
  for (const odd of [undefined, -4, 1e12]) assert.match(drawAvatar(odd, 'nothing we have'), /^<svg/)
})

test('the start screen says what an invite means only when there is one', () => {
  assert.equal(invited(''), '')
  assert.equal(invited('p-abc'), '')
  assert.match(invited('h-abc'), /private server/)
  assert.match(invited('b-abc'), /network address/)
})

test('the top left says which kind of lobby you are in, and how many people that is with you', () => {
  assert.equal(lobbyLine({ id: 1, open: true }, 1), 'Public server, just you')
  assert.equal(lobbyLine({ id: 1, open: true }, 12), 'Public server, 12 people')
  assert.equal(lobbyLine({ id: 1, open: false }, 2), 'Private server, 2 people')
  assert.equal(lobbyLine({ id: 0, open: true }, 1), '', 'walking by yourself')
  assert.equal(lobbyLine(undefined, 1), '', 'a version with no lobbies')
})
