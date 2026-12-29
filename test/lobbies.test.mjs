import test from 'node:test'
import assert from 'node:assert/strict'
import { Lobbies, SAME_LINE } from '../server/lobbies.mjs'
import { FIRST_YEAR, thisYear } from '../public/walk/online/rewind-logic.js'
import { serve, until, wait } from './helpers/server.mjs'

let made = 0
const person = (more = {}) => ({ id: ++made, uid: `u${made}`, net: `n${made}`, issued: 0, ...more })
function rooms(options) {
  const clock = { at: 1e6 },
    lobbies = new Lobbies({ key: 'k', now: () => clock.at, ...options })
  const go = (want, who = person()) => {
    const got = lobbies.find('ubcv', want, who)
    if (got.lobby) lobbies.enter(got.lobby, who)
    return { ...got, who }
  }
  return { lobbies, clock, go }
}

test('public lobbies fill up one at a time, the busiest first', () => {
  const { lobbies, go } = rooms({ seats: 100 })
  const here = Array.from({ length: 200 }, () => go())
  assert.deepEqual(
    lobbies.list('ubcv').map(l => l.people),
    [90, 90, 20],
  )
  // Someone leaves the first. The next person takes that seat, not one in the quiet lobby.
  lobbies.leave(here[0].lobby, here[0].who)
  assert.equal(go().lobby, here[0].lobby)
  // The last ten seats are for people who were invited, and then it is full.
  const { code } = here[0].lobby
  for (let i = 0; i < 10; i++) assert.equal(go({ room: code }).lobby, here[0].lobby)
  assert.equal(here[0].lobby.size, 100)
  const extra = go({ room: code })
  assert.ok(extra.moved && extra.lobby !== here[0].lobby)
  assert.ok(lobbies.list('ubcv').every(l => l.people <= 100))
  assert.equal(lobbies.list('ubco').length, 0)
  // An empty public lobby is gone.
  for (const { lobby, who } of here) lobbies.leave(lobby, who)
  assert.ok(lobbies.list('ubcv').length < 3)
})

test('private lobbies open only with their link, which works again after a restart', () => {
  const { lobbies, clock, go } = rooms({ seats: 3 })
  const a = go({ make: true }),
    { code } = a.lobby
  assert.equal(a.lobby.host, a.who.id)
  assert.notEqual(go().lobby, a.lobby, 'nobody lands in it by chance')
  assert.equal(go({ room: code }).lobby, a.lobby)
  assert.equal(go({ room: code }).lobby, a.lobby)
  assert.equal(go({ room: code }).no, 'full')
  for (const room of [code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A'), 'h-', 'h-aaaaaaaaaaaaaa', 'x', '../..'])
    assert.equal(go({ room }).no, 'gone', room)
  assert.equal(lobbies.find('ubco', { room: code }, person()).no, 'gone', 'a link is for one campus')
  // A new server with the same key.
  const later = rooms()
  const first = later.go({ room: code })
  assert.equal(first.lobby.code, code)
  assert.equal(first.lobby.host, first.who.id)
  // Everyone leaves. For a while the lobby remembers how it was.
  lobbies.lock(a.lobby, a.who, true)
  for (const p of [...a.lobby.people.values()]) lobbies.leave(a.lobby, p)
  assert.equal(go({ room: code }).no, 'locked')
  clock.at += 11 * 60e3
  assert.ok(go({ room: code }).lobby)
})

test('only the host can kick, mute, lock and hand over', () => {
  const { lobbies, clock, go } = rooms()
  const a = go({ make: true }),
    { lobby } = a,
    b = go({ room: lobby.code }),
    c = go({ room: lobby.code }, person({ net: 'home' }))
  assert.equal(lobbies.lock(lobby, b.who, true), false)
  assert.equal(lobbies.hush(lobby, b.who, c.who.id, true), false)
  assert.equal(lobbies.handOver(lobby, b.who, b.who.id), false)
  assert.equal(lobbies.kick(lobby, b.who, a.who.id), null)
  assert.equal(lobbies.kick(lobby, a.who, a.who.id), null, 'not yourself')

  assert.ok(lobbies.hush(lobby, a.who, b.who.id, true))
  assert.deepEqual(lobby.rules().hushed, [b.who.id])

  assert.equal(lobbies.kick(lobby, a.who, c.who.id), c.who)
  lobbies.leave(lobby, c.who)
  assert.equal(go({ room: lobby.code }, c.who).no, 'kicked')
  // Starting over in a clean browser does not help for a while. Someone who was here before it is not affected.
  const fresh = () => person({ net: 'home', issued: clock.at + 1 })
  assert.equal(go({ room: lobby.code }, fresh()).no, 'kicked')
  assert.ok(go({ room: lobby.code }, person({ net: 'home', issued: 5 })).lobby)
  clock.at += SAME_LINE + 1
  assert.ok(go({ room: lobby.code }, person({ net: 'home', issued: clock.at })).lobby)
  assert.equal(go({ room: lobby.code }, c.who).no, 'kicked')

  // A lock keeps new people out, but not someone who only reloaded.
  assert.ok(lobbies.lock(lobby, a.who, true))
  assert.equal(go({ room: lobby.code }).no, 'locked')
  lobbies.leave(lobby, b.who)
  assert.ok(go({ room: lobby.code }, b.who).lobby)

  assert.ok(lobbies.handOver(lobby, a.who, b.who.id))
  assert.equal(lobby.host, b.who.id)
  assert.equal(lobbies.lock(lobby, a.who, false), false, 'not any more')
  const open = go()
  assert.equal(lobbies.lock(open.lobby, open.who, true), false, 'nobody runs a public lobby')
})

test('when the host leaves, whoever has been there longest takes over, until the host comes back', () => {
  const { lobbies, clock, go } = rooms()
  const a = go({ make: true }),
    { lobby } = a,
    [b, c] = [go({ room: lobby.code }), go({ room: lobby.code })]
  assert.equal(lobbies.leave(lobby, c.who), false)
  assert.equal(lobbies.leave(lobby, a.who), true)
  assert.equal(lobby.host, b.who.id)
  const back = go({ room: lobby.code }, person({ uid: a.who.uid }))
  assert.equal(lobby.host, back.who.id)
  lobbies.leave(lobby, back.who)
  clock.at += 6 * 60e3
  go({ room: lobby.code }, person({ uid: a.who.uid }))
  assert.equal(lobby.host, b.who.id, 'too late')
})

test('a host whose line came back before the old one was dropped keeps the lobby', () => {
  const { lobbies, go } = rooms()
  const a = go({ make: true }),
    { lobby } = a,
    b = go({ room: lobby.code }),
    // The host's browser reconnects, or opens a second window, with the same pass. The old line is still here.
    again = go({ room: lobby.code }, person({ uid: a.who.uid }))
  assert.equal(lobby.host, a.who.id)
  assert.equal(lobbies.leave(lobby, a.who), true)
  assert.equal(lobby.host, again.who.id, 'not the friend who has been here longer')
  assert.ok(lobbies.lock(lobby, again.who, true))
  assert.equal(lobbies.kick(lobby, b.who, again.who.id), null, 'the friend cannot remove the host')
  assert.equal(lobbies.lock(lobby, b.who, false), false)
  // When that line goes too, the friend takes over, and the host gets it back on return.
  assert.equal(lobbies.leave(lobby, again.who), true)
  assert.equal(lobby.host, b.who.id)
  const back = go({ room: lobby.code }, person({ uid: a.who.uid }))
  assert.equal(lobby.host, back.who.id)
})

test('whoever becomes host is not muted any more, since nobody can unmute themselves', () => {
  const { lobbies, go } = rooms()
  const a = go({ make: true }),
    { lobby } = a,
    b = go({ room: lobby.code }),
    again = go({ room: lobby.code }, person({ uid: a.who.uid }))
  // The host mutes their own second window, then closes the first.
  assert.ok(lobbies.hush(lobby, a.who, again.who.id, true))
  lobbies.leave(lobby, a.who)
  assert.equal(lobby.host, again.who.id)
  assert.deepEqual(lobby.rules().hushed, [])
  // The same for a muted friend who takes over.
  assert.ok(lobbies.hush(lobby, again.who, b.who.id, true))
  assert.deepEqual(lobby.rules().hushed, [b.who.id])
  lobbies.leave(lobby, again.who)
  assert.equal(lobby.host, b.who.id)
  assert.deepEqual(lobby.rules().hushed, [])
})
test('a muted person who comes back to an empty lobby and becomes its host is not muted', () => {
  const { lobbies, go } = rooms()
  const a = go({ make: true }),
    { lobby } = a,
    b = go({ room: lobby.code })
  lobbies.hush(lobby, a.who, b.who.id, true)
  lobbies.leave(lobby, b.who)
  lobbies.leave(lobby, a.who)
  const back = go({ room: lobby.code }, person({ uid: b.who.uid }))
  assert.equal(lobby.host, back.who.id)
  assert.deepEqual(lobby.rules().hushed, [])
})

test('only the host sets the year, it stays whole and in range, and a public lobby has none', () => {
  const { lobbies, clock, go } = rooms()
  clock.at = Date.now()
  const a = go({ make: true }),
    { lobby } = a,
    b = go({ room: lobby.code }),
    now = thisYear(),
    set = (who, year) => [lobbies.rewind(lobby, who, year), lobby.rules().year]
  assert.equal(lobby.rules().year, now, 'it starts today')
  assert.deepEqual(set(b.who, 1950), [false, now])
  assert.deepEqual(set(a.who, 1950.4), [true, 1950])
  assert.deepEqual(set(a.who, 3), [true, FIRST_YEAR])
  assert.deepEqual(set(a.who, 9999), [true, now])
  for (const bad of ['1950', null, undefined, NaN, Infinity, [1950]])
    assert.deepEqual(set(a.who, bad), [false, now], String(bad))

  set(a.who, 1960)
  assert.ok(lobbies.handOver(lobby, a.who, b.who.id))
  assert.deepEqual(set(a.who, 1970), [false, 1960], 'not the host any more')
  assert.deepEqual(set(b.who, 1970), [true, 1970])

  const open = go()
  assert.equal(lobbies.rewind(open.lobby, open.who, 1950), false)
  assert.ok(!('year' in open.lobby.rules()))
})

/* ---------- The same through the server ---------- */
const types = (p, ...t) => p.got.filter(m => t.includes(m.t))
const room = async p => p.heard('room')

test('nothing gets from one lobby into another', async t => {
  const { player } = await serve(t),
    a = await player({ name: 'Ada', make: true }),
    { room: code, id } = await room(a),
    b = await player({ name: 'Bo', room: code }),
    out = await player({ name: 'Cy' }),
    other = await player({ name: 'Di', make: true })
  assert.equal((await room(b)).room, code)
  assert.equal((await b.heard('who')).id, id)
  await room(out)
  const { id: outId } = await room(other)
  for (const [i, p] of [a, b, out, other].entries()) p.send({ t: 'at', x: i, y: 0, z: 0, r: 0 })
  a.send({ t: 'say', text: 'only for us' })
  a.send({ t: 'do', k: 'push', n: [1, 0, 1], to: outId })
  assert.equal((await b.heard('say')).text, 'only for us')
  await b.heard('do')
  await b.heard('all')
  a.ws.close()
  await b.heard('bye')
  for (const p of [out, other]) assert.equal(types(p, 'who', 'say', 'do', 'all', 'bye').length, 0)
})

test('an invite brings a friend into the same public lobby', async t => {
  const { player, base } = await serve(t, { players: { seats: 3, fill: 2 } })
  const [a, , c] = [await player(), await player(), await player()]
  const { room: one } = await room(a)
  assert.notEqual((await room(c)).room, one, 'the first lobby has had its fill')
  const friend = await player({ room: one })
  assert.equal((await room(friend)).room, one)
  const late = await player({ room: one }),
    got = await room(late)
  assert.ok(got.moved && got.room !== one, 'full, so another one')
  const list = await (await fetch(`${base}/api/lobbies?campus=ubcv`)).json()
  assert.deepEqual(
    list.map(l => l.people),
    [3, 2],
  )
})

test('a host can kick, mute, lock and hand over, and nobody else can', async t => {
  const { player } = await serve(t),
    a = await player({ name: 'Ada', make: true }),
    { room: code, id: aId } = await room(a),
    b = await player({ name: 'Bo', room: code }),
    c = await player({ name: 'Cy', room: code }),
    { id: bId, host } = await room(b),
    { id: cId, pass } = await room(c)
  assert.equal(host, aId)
  const rules = p => types(p, 'rules').at(-1)

  for (const m of [
    { t: 'kick', to: aId },
    { t: 'lock', on: true },
    { t: 'hush', to: aId, on: true },
    { t: 'host', to: bId },
  ])
    b.send(m)
  a.send({ t: 'hush', to: bId, on: true })
  await until(() => rules(c)?.hushed.includes(bId), 'the mute')
  assert.deepEqual([rules(c).host, rules(c).locked], [aId, false])
  b.send({ t: 'say', text: 'can you hear me' })
  assert.equal((await b.heard('unsaid')).why, 'hushed')

  a.send({ t: 'lock', on: true })
  await until(() => rules(c).locked, 'the lock')
  assert.equal((await (await player({ room: code })).heard('no')).why, 'locked')

  a.send({ t: 'kick', to: cId })
  assert.equal((await c.heard('no')).why, 'kicked')
  await until(() => c.ws.readyState === 3, 'the line to close')
  a.send({ t: 'lock', on: false })
  assert.equal((await (await player({ room: code, pass })).heard('no')).why, 'kicked')

  a.send({ t: 'host', to: bId })
  await until(() => rules(b).host === bId, 'the new host')
  assert.deepEqual(rules(b).hushed, [])
  b.ws.close()
  await until(() => rules(a).host === aId, 'hosting to come back')
  assert.equal(types(a, 'say').length, 0)
})

test('a host who closes one of two windows stays host in the other', async t => {
  const { player } = await serve(t),
    a = await player({ name: 'Ada', make: true }),
    { room: code, pass } = await room(a),
    b = await player({ name: 'Bo', room: code }),
    { id: bId } = await room(b),
    again = await player({ name: 'Ada', room: code, pass }),
    { id: againId } = await room(again)
  const rules = p => types(p, 'rules').at(-1)
  a.ws.close()
  await b.heard('bye')
  await until(() => rules(b)?.host === againId, 'the host to stay')
  again.send({ t: 'lock', on: true })
  await until(() => rules(b).locked, 'the lock')
  b.send({ t: 'kick', to: againId })
  b.send({ t: 'say', text: 'still here' })
  await again.heard('say')
  assert.equal(types(again, 'no').length, 0, 'not kicked')
  assert.notEqual(rules(b).host, bId)
})

test('voice is only set up between two people who are close, both want it, and have not muted each other', async t => {
  const { player } = await serve(t),
    [a, b, far, quiet] = [await player(), await player(), await player(), await player()],
    ids = []
  for (const p of [a, b, far, quiet]) ids.push((await room(p)).id)
  const [aId, bId, farId, quietId] = ids
  for (const [p, x] of [
    [a, 0],
    [b, 20],
    [far, 400],
    [quiet, 5],
  ])
    p.send({ t: 'at', x, y: 0, z: 0, r: 0 })
  const offer = to => a.send({ t: 'rtc', to, k: 'offer', s: 'v=0'.padEnd(4000, 'x') })
  offer(bId)
  await wait(150)
  assert.equal(types(b, 'rtc').length, 0, 'nobody has turned it on')

  for (const p of [a, b, far]) p.send({ t: 'voice', on: true })
  assert.deepEqual(await a.heard('ice'), { t: 'ice', servers: [], hidden: false })
  await until(() => types(b, 'voice').length === 2, 'both others to turn it on')
  assert.ok((await player()).heard('who'))
  offer(bId)
  offer(farId)
  offer(quietId)
  offer(aId)
  a.send({ t: 'rtc', to: bId, k: 'nonsense', s: '' })
  const got = await b.heard('rtc')
  assert.deepEqual([got.from, got.k, got.s.length], [aId, 'offer', 4000])
  a.send({ t: 'talk', on: true })
  assert.deepEqual(await b.heard('talk'), { t: 'talk', id: aId, on: true })
  await wait(150)
  for (const p of [far, quiet]) assert.equal(types(p, 'rtc').length, 0)
  assert.equal(types(far, 'talk').length, 0, 'too far to hear')
  assert.equal(types(b, 'rtc').length, 1)

  // Someone who walks up while a is talking finds out too, since a says it again.
  far.send({ t: 'at', x: 30, y: 0, z: 0, r: 0 })
  a.send({ t: 'talk', on: true })
  await wait(1050)
  assert.equal(types(far, 'talk').length, 0, 'not more than once a second')
  a.send({ t: 'talk', on: true })
  await far.heard('talk')

  b.send({ t: 'mute', to: aId, on: true })
  assert.deepEqual((await b.heard('shut')).mutes, [aId])
  offer(bId)
  await wait(150)
  assert.equal(types(b, 'rtc').length, 1, 'muted')
  // Other messages stay small.
  a.send({ t: 'say', text: 'x'.repeat(3000) })
  await wait(100)
  assert.equal(types(far, 'say').length, 0)
})

test('someone the host muted cannot say they are talking', async t => {
  const { player } = await serve(t),
    a = await player({ make: true }),
    { room: code } = await room(a),
    b = await player({ room: code }),
    { id } = await room(b)
  for (const p of [a, b]) {
    p.send({ t: 'at', x: 1, y: 0, z: 0, r: 0 })
    p.send({ t: 'voice', on: true })
  }
  b.send({ t: 'talk', on: true })
  await a.heard('talk')
  a.send({ t: 'hush', to: id, on: true })
  await until(() => types(a, 'talk').at(-1).on === false, 'them to stop')
  await wait(120)
  b.send({ t: 'talk', on: true })
  assert.equal((await b.heard('unsaid')).why, 'hushed')
})

test('everyone in a private lobby hears the year, also whoever comes later, and only its host sets it', async t => {
  const { player } = await serve(t),
    a = await player({ make: true }),
    { room: code, year } = await room(a),
    b = await player({ room: code }),
    out = await player()
  assert.equal(year, thisYear())
  await room(b)
  assert.ok(!('year' in (await room(out))), 'a public lobby has no year')
  out.send({ t: 'year', year: 1930 })
  b.send({ t: 'year', year: 1930 })
  a.send({ t: 'year', year: 1950 })
  await until(() => types(b, 'rules').at(-1)?.year === 1950, 'the year')
  const late = await player({ room: code })
  assert.equal((await room(late)).year, 1950)
  assert.ok(![a, b, out].some(p => types(p, 'rules').some(m => m.year === 1930)))
})
