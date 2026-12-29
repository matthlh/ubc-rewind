// Rewinding from a public lobby: holding R, or pressing twice on the Friends page, starts a private lobby first.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FIRST_YEAR, HOLD } from '../public/walk/online/rewind-logic.js'

// Just enough of a page for rewind.js.
const el = (tag, props = {}, ...kids) => ({
  dataset: {},
  style: {},
  isConnected: true,
  focus() {},
  after() {},
  ...props,
  tag,
  kids: kids.filter(Boolean),
})
globalThis.document = { createElement: tag => el(tag) }
const { default: make } = await import('../public/walk/online/rewind.js')
const all = node => [node, ...(node.kids ?? []).flatMap(all)]

const PUBLIC = { id: 5, room: 'pub', open: true, hosting: false },
  MINE = { id: 6, room: 'h-mine', open: false, hosting: true },
  FRIENDS = { id: 7, room: 'h-theirs', open: false, hosting: false }

function start(where, room = true) {
  const said = [],
    state = { year: 2026, latest: 2026 },
    made = [],
    closed = [],
    lobby = {
      ...where,
      changed: new Set(),
      async start() {
        made.push(true)
        return room
      },
    },
    game = {
      $: () => el('div'),
      el,
      state,
      lobby,
      keys: new Set(),
      calm: false,
      busy: () => false,
      others: { ws: { readyState: 1 }, send() {} },
      toast: text => text && said.push(text),
      keyName: code => code.slice(-1),
      setYear: year => (state.year = year),
      closeMenu: () => closed.push('menu'),
      closePhone: () => closed.push('phone'),
    },
    mod = make(game)
  let clock = performance.now()
  return {
    ...{ said, state, made, closed, game },
    press() {
      game.keys.add('KeyR')
      return mod.key('KeyR')
    },
    wait(seconds) {
      for (let t = 0; t < seconds; t += 0.05) mod.update(0.05, (clock += 50))
    },
    async go(to) {
      await null // lobby.start() has answered by the time the server does
      Object.assign(lobby, to)
      mod.fresh()
      for (const f of lobby.changed) f()
    },
    page() {
      const node = game.rewind.control(),
        find = text => all(node).find(n => n.tag === 'button' && n.textContent === text && !n.hidden)
      return { find, press: text => find(text).onclick(), has: text => Boolean(find(text)) }
    },
  }
}

test('holding R in a public lobby starts a private one, and then the years go back', async () => {
  const g = start(PUBLIC)
  assert.ok(g.press())
  g.wait(HOLD - 0.2)
  assert.equal(g.made.length, 0, 'not before the bar is full')
  g.wait(0.4)
  assert.equal(g.made.length, 1)
  g.wait(HOLD * 2)
  assert.equal(g.made.length, 1, 'once, however long you hold')
  assert.equal(g.state.year, 2026, 'not while still in the public lobby')
  await g.go(MINE)
  g.wait(1)
  assert.ok(g.state.year < 2020)
})
test('letting go early keeps you in the lobby and says how it works', () => {
  const g = start(PUBLIC)
  g.press()
  g.wait(0.5)
  g.game.keys.clear()
  g.wait(HOLD * 2)
  assert.equal(g.made.length, 0)
  assert.equal(g.said.length, 1)
  assert.match(g.said[0], /private server.*Hold R/)
})
test('a guest in a private lobby hears that only the host can', () => {
  const g = start(FRIENDS)
  assert.ok(g.press())
  g.wait(HOLD * 2)
  assert.deepEqual([g.said, g.made, g.state.year], [['Only the host can rewind.'], [], 2026])
})
test('a host still only taps R', () => {
  const g = start(MINE)
  g.press()
  g.wait(1)
  assert.ok(g.state.year < 2020)
  assert.deepEqual([g.said, g.made], [[], []])
})
test('with the server gone you walk by yourself, so R works at once', () => {
  for (const lobby of [PUBLIC, FRIENDS]) {
    const g = start(lobby)
    g.game.others.ws = { readyState: 0 } // trying to get it back
    g.press()
    g.wait(1)
    assert.ok(g.state.year < 2020)
    assert.deepEqual([g.said, g.made], [[], []])
  }
})
test('holding R again before your lobby opens does not start a second one', () => {
  const g = start(PUBLIC)
  for (const _ of [1, 2]) {
    g.press()
    g.wait(HOLD + 0.2)
    g.game.keys.clear()
  }
  assert.equal(g.made.length, 1)
})
test('going to a friend’s lobby instead forgets about rewinding, also if you become the host there', async () => {
  const g = start(PUBLIC)
  g.press()
  g.wait(HOLD + 0.2)
  await g.go(FRIENDS)
  g.game.lobby.hosting = true
  for (const f of g.game.lobby.changed) f()
  g.wait(1)
  assert.equal(g.state.year, 2026)
})
test('with no room for a lobby, a private one started later does not rewind by itself', async () => {
  const g = start(PUBLIC, false)
  g.press()
  g.wait(HOLD + 0.2)
  await g.go(MINE)
  g.wait(1)
  assert.equal(g.state.year, 2026)
})
test('ending up in another public lobby forgets about rewinding', async () => {
  const g = start(PUBLIC)
  g.press()
  g.wait(HOLD + 0.2)
  await g.go({ ...PUBLIC, id: 8 })
  await g.go(MINE)
  g.wait(1)
  assert.equal(g.state.year, 2026)
})
test('the Friends page asks before it leaves a public lobby', async t => {
  let now = 1e6
  t.mock.method(performance, 'now', () => now)
  const g = start(PUBLIC),
    page = g.page()
  page.press('Rewind campus')
  assert.equal(g.made.length, 0)
  page.press('Stay here')
  assert.ok(page.has('Rewind campus') && !page.has('Stay here'))
  page.press('Rewind campus')
  page.press('Leave and rewind')
  assert.equal(g.made.length, 0, 'a double click is not a yes')
  now += 1000
  page.press('Leave and rewind')
  assert.equal(g.made.length, 1)
  assert.deepEqual(g.closed.sort(), ['menu', 'phone'], 'so you see the years go back')
  await g.go(MINE)
  g.wait(1)
  assert.ok(g.state.year < 2020)
})
test('holding Enter on the Friends page is one press, and one press still counts', () => {
  const stopped = repeat => {
    let no = false
    const answer = start(PUBLIC)
      .page()
      .find('Rewind campus')
      .onkeydown({ repeat, preventDefault: () => (no = true) })
    return no || answer === false // a browser takes false for a no as well
  }
  assert.ok(stopped(true))
  assert.ok(!stopped(false))
})
test('the start screen names the first year there is', () => {
  for (const file of ['index.html', 'walk/start.js']) {
    const text = readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8')
    for (const [, year] of text.matchAll(/rewind campus to (\d+)/g)) assert.equal(Number(year), FIRST_YEAR)
    assert.match(text, /rewind campus to \d+/)
  }
})
