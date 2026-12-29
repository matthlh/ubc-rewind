import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as path } from 'node:path'
import WebSocket from 'ws'
import { createMeet } from '../meet/node.mjs'
import { allowed, netOf } from '../meet/room.mjs'
import { codeOf, homeOf, isCode, newKey, passOf } from '../public/walk/online/codes.js'
import { fair, servers } from '../public/walk/online/fair.js'
import { ITEMS } from '../public/walk/play/items-logic.js'
import { COURT, pack as packVolley } from '../public/walk/play/volley-logic.js'
import { keepLobby, SEATS } from '../public/walk/online/keeper.js'
import { host, join } from '../public/walk/online/direct.js'
import { address, build } from '../scripts/build-site.mjs'
import { until, wait } from './helpers/server.mjs'

const KEY = 'k'.repeat(32),
  CODE = await codeOf(KEY)

test('a code follows from the key, and says nothing about it', async () => {
  assert.ok(isCode(CODE))
  assert.equal(await codeOf(KEY), CODE)
  assert.notEqual(await codeOf(newKey()), CODE)
  assert.ok(!CODE.includes(KEY.slice(0, 6)))
  for (const bad of ['', 'b-short', `h-${CODE.slice(2)}`, `${CODE}x`, 5, null]) assert.ok(!isCode(bad))
  // The same browser is someone else in every lobby, so no host can pretend to be them in another.
  const [a, b] = await Promise.all([passOf('me', CODE), passOf('me', await codeOf(newKey()))])
  assert.notEqual(a, b)
  assert.equal(homeOf('::ffff:1.2.3.4'), '1.2.3.4')
  assert.equal(homeOf('2001:db8:0:1::5'), homeOf('2001:db8:0:1:9:9:9:9'))
  assert.notEqual(await netOf(CODE, '1.2.3.4'), await netOf(await codeOf(newKey()), '1.2.3.4'))
})

/* ---------- The lobby in the host's browser ---------- */
function lobby() {
  const rooms = keepLobby({ campus: 'ubcv', code: CODE })
  const enter = (letter, net = letter, more) => {
    const got = [],
      ws = { readyState: 1, bufferedAmount: 0, send: t => got.push(JSON.parse(t)) }
    ws.close = ws.terminate = () => (ws.readyState = 3)
    const line = rooms.connect(ws, net),
      say = m => line.hear(JSON.stringify(m)),
      find = t => got.filter(m => m.t === t)
    say({ t: 'hi', campus: 'ubcv', name: letter, look: 1, pass: letter.repeat(24), ...more })
    return { got, ws, say, find, line, id: find('room')[0]?.id }
  }
  return { rooms, enter }
}
test('a lobby in a browser: only someone at the court can set the volleyball score or the teams', async t => {
  const { enter } = lobby(),
    [a, b] = ['a', 'b'].map(l => enter(l)),
    state = seq =>
      packVolley({
        ball: { u: 0, y: 1, w: 0, vu: 0, vy: 0, vw: 0, spin: 0 },
        phase: 'dead',
        kind: 'spike',
        who: 0,
        by: b.id,
        side: 0,
        touches: 1,
        first: 0,
        counts: true,
        why: 1,
        score: [14, 0],
        seq,
      }),
    heard = k => a.find('do').filter(m => m.k === k && m.id === b.id).length
  t.after(() => [a, b].forEach(p => p.line.gone()))
  a.say({ t: 'at', x: COURT.x, y: 0, z: COURT.z, r: 0, a: '' })
  for (const [x, z, seq] of [
    [-2000, -2000, 100],
    [COURT.x + 2, COURT.z, 101],
  ]) {
    b.say({ t: 'at', x, y: 0, z, r: 0, a: '' })
    b.say({ t: 'do', k: 'volley', n: state(seq) })
    await wait(110)
    b.say({ t: 'do', k: 'teams', n: [1, 2, 2, seq] })
    await wait(110)
    b.say({ t: 'do', k: 'turns', n: [-1, 3] })
    await wait(110)
  }
  assert.equal(heard('volley'), 1)
  assert.equal(heard('teams'), 1)
  assert.equal(heard('turns'), 1)
  // What did get through is the one sent from the court, and a friend's browser takes it.
  assert.deepEqual(a.find('do').find(m => m.k === 'teams').n, [1, 2, 2, 101])
  for (const k of ['volley', 'turns']) assert.ok(fair()(JSON.stringify(a.find('do').find(m => m.k === k))), k)
})
test('a lobby in a browser: a throw is caught by one person, and the thrower hears who', async t => {
  const { enter } = lobby(),
    [a, b, c] = ['a', 'b', 'c'].map(l => enter(l)),
    [, x, z] = ITEMS[0],
    act = async (p, k, ...n) => {
      p.say({ t: 'do', k, n })
      await wait(110)
    },
    last = p => p.find('do').at(-1)
  t.after(() => [a, b, c].forEach(p => p.line.gone()))
  for (const [p, far] of [
    [a, 0],
    [b, 5],
    [c, 6],
  ])
    p.say({ t: 'at', x: x + far, y: 0, z, r: 0, a: '' })
  await act(a, 'grab', 0)
  await act(a, 'throw', x, 95, z, 12, 3, 0)
  await wait(250)
  await act(b, 'catch', 0, x + 5, 95, z, x, z)
  await act(c, 'catch', 0, x + 5, 95, z, x, z)
  assert.deepEqual([last(a).k, last(a).id], ['catch', b.id])
  assert.equal(last(c).k, 'lost')
  assert.ok(!b.find('do').some(m => m.k === 'lost'))
})
test('a lobby in a browser: the first in is the host, and stays it', t => {
  const { enter } = lobby(),
    a = enter('a'),
    b = enter('b')
  t.after(() => [a, b].forEach(p => p.line.gone()))
  assert.equal(a.find('room')[0].room, CODE)
  assert.equal(a.find('room')[0].open, false)
  assert.equal(b.find('who')[0].name, 'a')
  assert.equal(b.find('rules').at(-1).host, a.id)
  a.say({ t: 'host', to: b.id })
  b.say({ t: 'kick', to: a.id })
  b.say({ t: 'lock', on: true })
  assert.equal(b.find('rules').at(-1).host, a.id, 'nobody else can run what is in your browser')
  assert.equal(b.find('rules').at(-1).locked, false)
  assert.equal(a.ws.readyState, 1)
  b.say({ t: 'say', text: 'hello' })
  assert.equal(a.find('say')[0].text, 'hello')
  a.say({ t: 'report', to: b.id, why: 'spam' })
  assert.equal(a.find('told')[0].no, 'nobody')
})
test('a lobby in a browser: the host’s year reaches friends, and nobody else can set one', t => {
  const { enter } = lobby(),
    a = enter('a'),
    b = enter('b'),
    hear = fair(),
    heard = m => hear(JSON.stringify(m)).year
  a.say({ t: 'year', year: 1950 })
  b.say({ t: 'year', year: 1930 })
  assert.equal(heard(b.find('rules').at(-1)), 1950)
  const c = enter('c')
  t.after(() => [a, b, c].forEach(p => p.line.gone()))
  assert.equal(heard(c.find('room')[0]), 1950, 'also for someone who comes later')
  for (const year of [1950.5, 1800, 9999, '1950', null, undefined])
    assert.equal(heard({ t: 'rules', host: 1, year }), 0, `${year} is no year, so today's`)
})
test('a friend cannot start other lobbies in it, and only so many fit', t => {
  const { rooms, enter } = lobby(),
    all = 'abcdefghij'.split('').map(l => enter(l))
  t.after(() => all.forEach(p => p.line.gone()))
  assert.equal(all.length, SEATS)
  assert.equal(rooms.size, SEATS)
  assert.equal(enter('k').find('no')[0].why, 'full')
  all[9].line.gone()
  const k = enter('k', 'k', { make: true, room: 'h-somewhereelse1' })
  t.after(() => k.line.gone())
  assert.equal(k.find('room')[0].room, CODE)
  assert.equal(k.find('who').length, 9)
})
test('someone removed stays out, also with a cleared browser on the same connection', async t => {
  const { enter } = lobby(),
    a = enter('a'),
    b = enter('b', 'home')
  t.after(() => a.line.gone())
  a.say({ t: 'kick', to: b.id })
  assert.equal(b.find('no')[0].why, 'kicked')
  assert.equal(b.ws.readyState, 3)
  await wait(5) // nobody comes back within the same millisecond
  assert.equal(enter('b', 'elsewhere').find('no')[0].why, 'kicked')
  assert.equal(enter('c', 'home').find('no')[0]?.why ?? 'let in', 'kicked')
  const d = enter('d', 'other')
  t.after(() => d.line.gone())
  assert.ok(d.id)
})
test('blocks and mutes work without a server', t => {
  const { enter } = lobby(),
    a = enter('a'),
    b = enter('b')
  t.after(() => [a, b].forEach(p => p.line.gone()))
  b.say({ t: 'block', to: a.id })
  assert.equal(a.find('bye')[0].id, b.id)
  const [{ ref, name }] = b.find('shut').at(-1).blocks
  assert.equal(name, 'a')
  b.say({ t: 'unblock', ref })
  assert.equal(a.find('who').at(-1).id, b.id)
})

/* ---------- Not trusting whoever hosts ---------- */
test('only sensible messages get through from a host', () => {
  const hear = fair(3),
    ask = m => hear(JSON.stringify(m))
  for (const bad of [
    'nonsense',
    'null',
    '[]',
    '{"t":"constructor"}',
    '{"t":"memory","memory":{"src":"x"}}',
    '{"t":"who","id":"1"}',
    '{"t":"do","id":1,"k":"push","n":["a"]}',
    '{"t":"do","id":1,"k":"push","n":[1e999]}',
    '{"t":"do","id":1,"k":"__proto__","n":[]}',
  ])
    assert.equal(hear(bad), null, bad)
  assert.deepEqual(
    ask({ t: 'all', people: [[1, 0, 0, 0, 0], [2, null, 0, 0, 0], [3, 0, 0], 'x', [4, 1, 2, 3, 4, 'sit']] }),
    {
      t: 'all',
      people: [
        [1, 0, 0, 0, 0],
        [4, 1, 2, 3, 4, 'sit'],
      ],
    },
  )
  const who = ask({ t: 'who', id: 1, name: 'x'.repeat(99), look: -4, wear: 'nothing we have', extra: 1 })
  assert.deepEqual(who, { t: 'who', id: 1, name: 'x'.repeat(24), look: 0, wear: '', voice: false })
  assert.deepEqual(ask({ t: 'look', id: 1, look: 100007, extra: 1 }), { t: 'look', id: 1, look: 7 })
  for (const look of [-1, 1.5, '5', null]) assert.equal(ask({ t: 'look', id: 1, look }), null)
  ask({ t: 'who', id: 2 })
  ask({ t: 'who', id: 3 })
  assert.equal(ask({ t: 'who', id: 4 }), null, 'no crowds out of nowhere')
  ask({ t: 'bye', id: 3 })
  assert.ok(ask({ t: 'who', id: 4 }))
  assert.equal(ask({ t: 'no', why: 'removed', until: 5 }).why, 'ended', 'a host cannot speak for the server')
  assert.equal(ask({ t: 'say', id: 1, text: 'a\u202eb\n' }).text.includes('\n'), false)
  assert.deepEqual(
    servers([{ urls: ['stun:a.example:3478', 'https://b.example', 5] }, { urls: 'javascript:1' }, null]),
    [{ urls: ['stun:a.example:3478'] }],
  )
})
test('everything a real lobby says gets through unchanged', t => {
  const { rooms, enter } = lobby(),
    a = enter('a'),
    b = enter('b'),
    hear = fair()
  t.after(() => [a, b].forEach(p => p.line.gone()))
  a.say({ t: 'at', x: 1, y: 0, z: 2, r: 0.5, a: 'wave' })
  b.say({ t: 'at', x: 3, y: 0, z: 2, r: 0.5 })
  a.say({ t: 'do', k: 'push', n: [1, 2, 3], to: b.id })
  a.say({ t: 'say', text: 'hi' })
  a.say({ t: 'hush', to: b.id, on: true })
  b.say({ t: 'say', text: 'hi' })
  b.say({ t: 'mute', to: a.id })
  rooms.round()
  const kinds = new Set()
  for (const m of b.got) {
    const { name: _, pass: __, ...rest } = m,
      good = hear(JSON.stringify(m))
    assert.ok(good, m.t)
    for (const [k, v] of Object.entries(rest)) assert.deepEqual(good[k], v ?? false, `${m.t}.${k}`)
    kinds.add(m.t)
  }
  for (const k of ['room', 'who', 'rules', 'all', 'do', 'say', 'unsaid', 'shut']) assert.ok(kinds.has(k), k)
})

/* ---------- The introductions ---------- */
async function meeting(t, options) {
  const app = createMeet(options)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.stop())
  const url = `ws://127.0.0.1:${app.address().port}`
  async function caller(code = CODE, from) {
    const ws = new WebSocket(`${url}/${code}`, { origin: 'https://game.example', headers: from && { 'x-from': from } }),
      got = []
    ws.on('message', m => got.push(String(m) === 'pong' ? { t: 'pong' } : JSON.parse(m)))
    ws.on('error', () => {})
    const over = new Promise(done => ws.on('close', () => done((ws.over = true))))
    await Promise.race([new Promise(done => ws.on('open', done)), over])
    const heard = k => until(() => got.find(m => m.t === k), k)
    return { ws, got, heard, over, say: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)) }
  }
  return { url, caller }
}
test('introductions reach the host and come back, and then the service lets go', async t => {
  const { caller } = await meeting(t, { header: 'x-from' }),
    boss = await caller()
  await boss.heard('ice')
  boss.say({ t: 'host', key: KEY })
  await boss.heard('ok')
  const friend = await caller(CODE, '9.9.9.9')
  friend.say({ t: 'join', s: 'my offer' })
  const m = await boss.heard('join')
  assert.equal(m.s, 'my offer')
  assert.equal(m.net, await netOf(CODE, '9.9.9.9'))
  assert.ok(!JSON.stringify(m).includes('9.9.9.9'))
  boss.say({ t: 'answer', to: m.from, s: 'my answer' })
  assert.equal((await friend.heard('answer')).s, 'my answer')
  await friend.over
  boss.say('ping')
  await boss.heard('pong')
  assert.equal(boss.ws.readyState, 1)
})
test('nobody without the key can take a lobby, and the newest window with it wins', async t => {
  const { caller } = await meeting(t),
    [early, thief, boss] = await Promise.all([caller(), caller(), caller()])
  early.say({ t: 'join', s: 'x' })
  assert.equal((await early.heard('no')).why, 'away')
  thief.say({ t: 'host', key: newKey() })
  assert.equal((await thief.heard('no')).why, 'gone')
  boss.say({ t: 'host', key: KEY })
  await boss.heard('ok')
  // A friend cannot answer for the host, or speak twice.
  const friend = await caller()
  friend.say({ t: 'join', s: 'x' })
  await boss.heard('join')
  friend.say({ t: 'answer', to: 'x', s: 'y' })
  await friend.over
  const again = await caller()
  again.say({ t: 'host', key: KEY })
  await again.heard('ok')
  assert.equal((await boss.heard('no')).why, 'taken')
})
test('the service turns away other sites, odd addresses and huge messages', async t => {
  const { caller } = await meeting(t, { sites: 'https://game.example' }),
    strict = await meeting(t, { sites: 'https://other.example' })
  assert.ok((await strict.caller()).ws.over)
  assert.ok((await caller('anything')).ws.over)
  const big = await caller()
  big.say({ t: 'join', s: 'x'.repeat(13000) })
  await big.over
  assert.ok(allowed('https://a.example', 'https://b.example, https://a.example'))
  assert.ok(!allowed('https://a.example', ''))
  assert.ok(!allowed(undefined, 'https://a.example'))
})

/* ---------- All of it together, with a stand-in for the browser's own connection ---------- */
function browser(t, { broken = false } = {}) {
  const waiting = new Map(),
    seen = { answered: false }
  let n = 0
  class Channel {
    readyState = 'connecting'
    bufferedAmount = 0
    pair(other) {
      this.other = other
      this.readyState = 'open'
      queueMicrotask(() => this.onopen?.())
    }
    send(data) {
      if (this.readyState !== 'open') throw new Error('not open')
      setTimeout(() => this.other.onmessage?.({ data }))
    }
    close() {
      if (this.readyState === 'closed') return
      this.readyState = 'closed'
      setTimeout(() => this.other?.close())
      setTimeout(() => this.onclose?.())
    }
  }
  class RTCPeerConnection extends EventTarget {
    iceGatheringState = 'complete'
    connectionState = 'new'
    name = `sdp ${++n}`
    createDataChannel() {
      return (this.channel = new Channel())
    }
    async setLocalDescription() {
      this.localDescription = { sdp: this.name }
      waiting.set(this.name, this)
    }
    async setRemoteDescription({ type, sdp }) {
      this.remoteDescription = { sdp }
      if (type === 'answer') seen.answered = true
      if (type !== 'answer' || broken) return
      const theirs = waiting.get(sdp),
        channel = new Channel()
      theirs.channel = channel
      theirs.ondatachannel({ channel })
      channel.pair(this.channel)
      this.channel.pair(channel)
    }
    close() {
      this.channel?.close()
    }
  }
  const old = {}
  const set = {
    RTCPeerConnection,
    Worker: class {
      constructor() {
        this.timer = setInterval(() => this.onmessage?.({}), 20)
      }
      terminate() {
        clearInterval(this.timer)
      }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  for (const [k, v] of Object.entries(set)) {
    old[k] = globalThis[k]
    globalThis[k] = v
  }
  t.after(() => Object.assign(globalThis, old))
  return seen
}
function play(line, name) {
  const p = { line, got: [], why: '', over: false }
  line.onopen = () => line.send(JSON.stringify({ t: 'hi', campus: 'ubcv', name, look: 1, pass: line.pass }))
  line.onmessage = e => p.got.push(JSON.parse(e.data))
  line.onfail = why => (p.why = why)
  line.onclose = () => (p.over = true)
  p.say = m => line.send(JSON.stringify(m))
  p.heard = (k, f = () => true) => until(() => p.got.find(m => m.t === k && f(m)), `${name} to hear ${k}`)
  t0.push(line)
  return p
}
const t0 = []

test('a friend joins a lobby in someone’s browser, walks, talks, and finds it again after a reload', async t => {
  browser(t)
  t.after(() => t0.splice(0).forEach(l => l.close()))
  const { url } = await meeting(t),
    open = () => play(host({ url, campus: 'ubcv', key: KEY, secret: 'boss' }), 'Boss'),
    visit = who => play(join({ url, code: CODE, secret: who }), who)
  const boss = open()
  assert.equal((await boss.heard('room')).room, CODE)
  const ana = visit('Ana')
  await ana.heard('who', m => m.name === 'Boss')
  const { id } = await boss.heard('who', m => m.name === 'Ana')
  ana.say({ t: 'at', x: 5, y: 0, z: 6, r: 1 })
  boss.say({ t: 'at', x: 4, y: 0, z: 6, r: 1 })
  await boss.heard('all', m => m.people.some(p => p[0] === id && p[1] === 5))
  await ana.heard('all')
  // The host times each line. Their own has no length, and the questions never reach the game.
  await until(() => (ana.say({ t: 'pings' }), ana.got.find(m => m.t === 'pings' && m.of.length)), 'pings', 600)
  const [[whose, ms], ...others] = ana.got.findLast(m => m.t === 'pings').of
  assert.ok(whose === id && ms >= 1 && ms < 1000 && !others.length)
  assert.ok(!ana.got.some(m => m.t === 'ping'))
  ana.say({ t: 'say', text: 'over here' })
  assert.equal((await boss.heard('say')).text, 'over here')
  // The host opens it again, as a reload does. The old window hears why, and the friend can come straight back.
  const next = open()
  await next.heard('room')
  await until(() => boss.why === 'taken', 'the old window to close')
  await until(() => ana.why === 'lost' && ana.over, 'the friend to notice')
  const back = visit('Ana')
  await back.heard('who', m => m.name === 'Boss')
  const there = await next.heard('who', m => m.name === 'Ana')
  // Removed, and it stays that way.
  next.say({ t: 'kick', to: there.id })
  assert.equal((await back.heard('no')).why, 'kicked')
  const third = visit('Ana')
  assert.equal((await third.heard('no')).why, 'kicked')
  // Closing it says so to everyone.
  const bo = visit('Bo')
  await until(() => bo.why || bo.got.length, 'Bo to hear something')
  next.line.close()
  const late = visit('Cy')
  await until(() => late.why === 'away', 'nobody to be home')
})
test('when no way through is found, the friend hears so', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const seen = browser(t, { broken: true })
  t.after(() => t0.splice(0).forEach(l => l.close()))
  const { url } = await meeting(t),
    boss = play(host({ url, campus: 'ubcv', key: KEY, secret: 'boss' }), 'Boss')
  // By the real clock, since the other one is held still. Counting turns is over before a quick computer's network answers.
  const soon = async f => {
    for (const end = performance.now() + 5000; performance.now() < end && !f();) await new Promise(setImmediate)
    assert.ok(f())
  }
  await soon(() => boss.got.length)
  const ana = play(join({ url, code: CODE, secret: 'ana' }), 'Ana')
  await soon(() => seen.answered)
  t.mock.timers.tick(21000)
  await soon(() => ana.why === 'blocked')
  boss.line.close()
  t.mock.timers.tick(5000)
})

test('the plain files only learn about hosting when told where the service is', async () => {
  const out = await mkdtemp(path(tmpdir(), 'rewind-meet-'))
  try {
    await build(out, '/', { meet: 'wss://meet.example' })
    const html = await readFile(path(out, 'index.html'), 'utf8')
    assert.match(html, /<meta name="rewind-meet" content="wss:\/\/meet\.example">/)
    assert.match(html, /connect-src 'self' blob: data: wss:\/\/meet\.example https:\/\/api\.open-meteo\.com;/)
    for (const f of ['direct', 'tick', 'keeper', 'rooms']) assert.ok(existsSync(path(out, 'walk/online', `${f}.js`)))
    assert.doesNotMatch(html, /modulepreload" href="\/walk\/online\/direct\.js"/, 'fetched only when it is needed')
  } finally {
    await rm(out, { recursive: true })
  }
  assert.equal(address('MEET_URL', ''), '')
  for (const bad of ['https://a.example', 'wss://a.example/x', "wss://a'; script-src *"])
    assert.throws(() => address('MEET_URL', bad))
})
