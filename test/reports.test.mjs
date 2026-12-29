import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { voiceSettings } from '../server/relay.mjs'
import { read } from '../server/switches.mjs'
import { needed, Safety, separate } from '../server/reports.mjs'
import { clean, isClean, line } from '../public/walk/online/words.js'
import { serve, until, wait } from './helpers/server.mjs'

const MIN = 60e3
function office() {
  const clock = { at: 1e12 },
    safety = new Safety(new DatabaseSync(':memory:'), { now: () => clock.at })
  let n = 0
  const someone = (net = `net${++n}`) => ({ uid: `u${++n}`, net, name: `Person ${n}`, issued: 0 })
  const report = (by, about, more = {}) =>
    safety.report({ by, about, why: 'harassment', lobby: 'public', size: 30, counts: true, ...more })
  return { clock, safety, someone, report }
}

test('it takes several different people to send someone out for a while', () => {
  const { clock, safety, someone, report } = office(),
    bad = someone(),
    crowd = Array.from({ length: 4 }, () => someone())
  for (const p of crowd.slice(0, 3)) assert.deepEqual(report(p, bad), { ok: true })
  assert.equal(report(crowd[0], bad).no, 'again', 'once each')
  assert.equal(safety.out(bad), 0)
  assert.equal(report(crowd[3], bad).until, clock.at + 15 * MIN)
  assert.ok(safety.out(bad))
  // A clean browser on the same connection has to wait too. Someone who was already there does not.
  assert.ok(safety.out({ uid: 'new', net: bad.net, issued: clock.at + 1 }))
  assert.equal(safety.out({ uid: 'old', net: bad.net, issued: clock.at - 1 }), 0)
  clock.at += 16 * MIN
  assert.equal(safety.out(bad), 0)
  // A second time in a week is longer.
  for (const p of Array.from({ length: 4 }, () => someone())) report(p, bad)
  assert.equal(safety.out(bad), clock.at + 60 * MIN)
  assert.equal(safety.list().length, 8, 'and every report is kept to read')
})

test('a small group cannot use reports to send people out', () => {
  const { clock, safety, someone, report } = office()
  const tries = {
    'one home': Array.from({ length: 8 }, () => someone('home')),
    'one browser': [1, 2, 3, 4, 5].map(i => ({ uid: 'same', net: `n${i}`, name: '' })),
    'one invite': Array.from({ length: 8 }, () => someone()),
    'just arrived': Array.from({ length: 8 }, () => someone()),
    'three people': Array.from({ length: 3 }, () => someone()),
  }
  for (const [how, people] of Object.entries(tries)) {
    const target = someone()
    for (const p of people)
      report(p, target, { group: how === 'one invite' ? 'g' : '', counts: how !== 'just arrived' })
    assert.equal(safety.out(target), 0, how)
  }
  // Reports from an hour ago do not add up with new ones.
  const slow = someone()
  for (let i = 0; i < 8; i++) {
    report(someone(), slow)
    clock.at += 20 * MIN
  }
  assert.equal(safety.out(slow), 0)
  // Four people who did it once cannot go on to the next person.
  const gang = Array.from({ length: 4 }, () => someone()),
    [first, second] = [someone(), someone()]
  for (const p of gang) report(p, first)
  assert.ok(safety.out(first))
  for (const p of gang) report(p, second)
  for (const p of gang) report({ ...someone(), net: p.net }, second)
  assert.equal(safety.out(second), 0)
  // In a full lobby it takes more.
  assert.deepEqual([1, 60, 75, 100].map(needed), [4, 4, 5, 6])
  assert.equal(
    separate([
      { uid: 1, net: 1 },
      { uid: 2, net: 2 },
      { uid: 1, net: 2 },
    ]),
    1,
  )
})

test('nobody can send in reports without end', () => {
  const { clock, someone, report } = office(),
    busy = someone(),
    got = Array.from({ length: 7 }, () => report(busy, someone()).no)
  assert.deepEqual(got.slice(4), [undefined, 'slow', 'slow'])
  assert.equal(report(busy, busy).no, 'self')
  clock.at += 61 * MIN
  assert.ok(report(busy, someone()).ok)
})

test('whoever runs the site can overrule a removal, and stop trusting who asked for it', () => {
  const { safety, someone, report } = office(),
    [fine, next] = [someone(), someone()],
    gang = Array.from({ length: 4 }, () => someone())
  for (const p of gang) report(p, fine)
  const [{ id, until }] = safety.list()
  assert.ok(until)
  assert.deepEqual(safety.judge(id, 'unfair'), {})
  assert.equal(safety.out(fine), 0)
  safety.spent.clear()
  for (const p of gang) report(p, next)
  assert.equal(safety.out(next), 0)
  const sent = safety.judge(safety.list()[0].id, 'remove', 48)
  assert.equal(sent.uid, next.uid)
  assert.equal(safety.out(next), sent.until)
  assert.equal(safety.judge(999, 'done'), null)
})

test('a pass brings back the same person, and cannot be made up', () => {
  const { safety } = office(),
    a = safety.meet(undefined, '1.2.3.4'),
    [uid, since, sign] = a.pass.split('.')
  assert.equal(safety.meet(a.pass, '9.9.9.9').uid, a.uid)
  for (const pass of ['', 'x', {}, `${uid}.1.${sign}`, `someone.${since}.${sign}`, `${uid}.${since}`, a.pass + 'x'])
    assert.notEqual(safety.meet(pass, '1.2.3.4').uid, a.uid)
  const net = v => safety.net(v)
  assert.equal(net('::ffff:1.2.3.4'), net('1.2.3.4'))
  assert.notEqual(net('1.2.3.5'), net('1.2.3.4'))
  assert.equal(net('2001:db8:1:2:aaaa::1'), net('2001:0db8:0001:0002::7'))
  assert.notEqual(net('2001:db8:1:3::1'), net('2001:db8:1:2::1'))
  assert.doesNotMatch(net('1.2.3.4'), /1\.2/)
})

test('the word filter catches slurs however they are typed, and leaves other words alone', () => {
  const r13 = s => s.replace(/[a-z]/g, c => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97))
  for (const w of ['avttre', 'a.v.t.t.r.e', 'avttttref', 'snttbg', 'xlf', 'xvyy lbhefrys', 'ergneq'].map(r13)) {
    assert.equal(isClean(w), false)
    assert.doesNotMatch(clean(`you ${w}!`), /[a-z]{4}/)
  }
  for (const w of ['uvgyre', 'ryyvbg ebqtre', 'znep yrcvar', 'nyrx zvanffvna'].map(r13)) assert.equal(isClean(w), false)
  assert.equal(isClean(r13('avttre').replace('i', '1').replace('e', '3')), false)
  for (const s of [
    'Niger',
    'Nigeria',
    'fire retardant',
    'raccoon',
    'Elliot',
    'Marc',
    'Adam L',
    'snigger',
    'Dyke Road',
    'Pakistan',
    'Shit, I’m late',
  ])
    assert.equal(clean(s), s)
  assert.equal(line('  a\nb\u202ec\u0000 👩‍🎓 ', 20), 'a b c 👩‍🎓')
  assert.equal(line({ toString: () => 'x' }, 5), '')
})

/* ---------- The same through the server ---------- */
const SECRET = 'a-long-enough-secret'
const open = (t, more) =>
  serve(t, { secret: SECRET, players: { header: 'x-forwarded-for' }, safety: { rules: { stay: 0 } }, ...more })

test('reports are saved with what was said, for whoever has the secret', async t => {
  const { base, player } = await open(t),
    people = []
  for (let i = 0; i < 6; i++) people.push(await player({ name: `P${i}`, from: `spoofed, 10.0.0.${i}` }))
  const [bad, ...rest] = people,
    { id, pass } = await bad.heard('room')
  for (const [i, p] of people.entries()) p.send({ t: 'at', x: i, y: 0, z: 0, r: 0 })
  bad.send({ t: 'say', text: 'something awful' })
  await rest[4].heard('say')
  await wait(150)
  for (const p of rest.slice(0, 3)) p.send({ t: 'report', to: id, why: 'harassment', words: 'Followed me around' })
  await rest[2].heard('told')
  rest[0].send({ t: 'report', to: id, why: 'spam' })
  await until(() => rest[0].got.some(m => m.t === 'told' && m.no === 'again'), 'the second try')
  assert.equal(bad.got.filter(m => m.t === 'no').length, 0)
  rest[3].send({ t: 'report', to: id, why: 'hate' })
  const no = await bad.heard('no')
  assert.equal(no.why, 'removed')
  assert.ok(no.until > Date.now() + 14 * MIN)
  await until(() => bad.ws.readyState === 3, 'the line to close')
  const again = await player({ pass, from: '10.9.9.9' })
  assert.equal((await again.heard('no')).why, 'removed')
  assert.equal((await (await player({ from: '10.0.0.0' })).heard('no')).why, 'removed', 'a clean browser')
  assert.ok(await (await player({ pass, make: true })).heard('room'), 'a private lobby is still fine')

  const ask = (secret, path = '', options = {}) =>
    fetch(`${base}/api/reports${path}`, { headers: { authorization: `Bearer ${secret}` }, ...options })
  assert.equal((await fetch(`${base}/api/reports`)).status, 401)
  assert.equal((await ask('wrong')).status, 401)
  const list = await (await ask(SECRET)).json()
  assert.equal(list.length, 4)
  assert.deepEqual([list[0].about.name, list[0].why, list[3].words], ['P0', 'hate', 'Followed me around'])
  assert.deepEqual(
    list[0].lines.map(l => [l.text, l.them]),
    [['something awful', true]],
  )
  assert.doesNotMatch(JSON.stringify(list), /10\.0\.0/, 'no addresses')
  const act = { method: 'POST', headers: { authorization: `Bearer ${SECRET}` } }
  assert.equal((await ask('', `/${list[0].id}`, { ...act, body: '{}' })).status, 400)
  assert.equal((await ask('', `/${list[0].id}`, { ...act, body: '{"act":"unfair"}' })).status, 200)
  assert.ok(await (await player({ pass })).heard('room'), 'let back in')
})

test('without a long secret there are no reports to read', async t => {
  const { base } = await serve(t, { secret: 'short' })
  assert.equal((await fetch(`${base}/api/reports`, { headers: { authorization: 'Bearer short' } })).status, 404)
})

test('muting stops someone’s chat for you alone, and blocking makes you both disappear', async t => {
  const { player } = await open(t),
    [a, b, c] = [await player({ name: 'Ada' }), await player({ name: 'Bo' }), await player({ name: 'Cy' })],
    { id: aId, pass } = await a.heard('room'),
    { id: bId } = await b.heard('room'),
    of = (p, t) => p.got.filter(m => m.t === t),
    move = (p, x) => p.send({ t: 'at', x, y: 0, z: 0, r: 0 })
  a.send({ t: 'mute', to: bId, on: true })
  await a.heard('shut')
  b.send({ t: 'say', text: 'one' })
  await c.heard('say')
  assert.equal(of(a, 'say').length, 0)

  a.send({ t: 'block', to: bId })
  await until(() => of(a, 'bye').some(m => m.id === bId), 'Bo to vanish')
  await until(() => of(b, 'bye').some(m => m.id === aId), 'Ada to vanish')
  move(a, 1)
  move(b, 2)
  move(c, 3)
  b.send({ t: 'do', k: 'push', n: [1, 0, 1], to: aId })
  await c.heard('do')
  await until(() => of(c, 'all').flatMap(m => m.people).length >= 2, 'Cy to see both')
  for (const [p, other] of [
    [a, bId],
    [b, aId],
  ]) {
    assert.ok(!of(p, 'all').some(m => m.people.some(row => row[0] === other)))
    assert.ok(!of(p, 'do').some(m => m.id === other))
  }

  // It lasts until the next visit, and can be undone from the list.
  a.ws.close()
  await c.heard('bye')
  const back = await player({ pass }),
    { blocks } = await back.heard('shut')
  assert.equal(blocks[0].name, 'Bo')
  assert.deepEqual(
    of(back, 'who').map(m => m.name),
    ['Cy'],
  )
  back.send({ t: 'unblock', ref: blocks[0].ref })
  await until(() => of(back, 'who').some(m => m.id === bId), 'Bo to come back')
})

test('chat has a speed limit, and names are filtered', async t => {
  const { player } = await open(t, {
      players: { chat: { gap: 0, most: 5, within: 5000, same: 2 } },
    }),
    rude = String.fromCharCode(...[...'avttre'].map(c => ((c.charCodeAt(0) - 84) % 26) + 97)),
    a = await player({ name: rude }),
    b = await player({ name: 'Bo' })
  assert.equal((await a.heard('room')).name, '')
  const said = () => b.got.filter(m => m.t === 'say').map(m => m.text)
  await b.heard('who')
  for (const text of ['hi', 'hi', 'hi', `you ${rude}`]) {
    a.send({ t: 'say', text })
    await wait(5)
  }
  await until(() => said().length === 3, 'three lines')
  assert.deepEqual(said(), ['hi', 'hi', 'you ******'])
  for (let i = 0; i < 8; i++) {
    a.send({ t: 'say', text: `line ${i}` })
    await wait(5)
  }
  await wait(100)
  assert.equal(said().length, 5)
  assert.ok(a.got.filter(m => m.t === 'unsaid').length >= 6)
})

test('only so many connections from one network address', async t => {
  const { player } = await serve(t, { players: { header: 'x-forwarded-for', perLine: 2 } })
  const first = await player({ from: '10.0.0.1' })
  await player({ from: '10.0.0.1' })
  await assert.rejects(player({ from: '10.0.0.1' }), /socket hang up|closed/i)
  await player({ from: '10.0.0.2' })
  first.ws.close()
  await once(first.ws, 'close')
  await player({ from: '10.0.0.1' })
})

test('a misspelled setting never opens voice to strangers, or posts', () => {
  const said = [],
    warn = line => said.push(line),
    voice = VOICE => voiceSettings({ VOICE }, { warn }),
    posts = POSTS => read({ POSTS }, 'POSTS', [], warn)
  for (const v of ['friends', 'Friends', ' FRIENDS ']) assert.equal(voice(v).friends, true, v)
  for (const v of ['off', 'Off', 'OFF ']) {
    assert.equal(voice(v), null, v)
    assert.equal(posts(v), 'off', v)
  }
  // Left out means on, as docs/HOSTING.md says.
  for (const v of [undefined, '', 'on']) {
    assert.equal(voice(v).friends, false, v)
    assert.equal(posts(v), 'on', v)
  }
  assert.deepEqual(said, [])
  for (const v of ['private', 'freinds', 'false']) assert.equal(voice(v), null, v)
  for (const v of ['false', 'no', '0', 'friends']) assert.equal(posts(v), 'off', v)
  assert.equal(said.length, 7, 'and whoever runs the server is told')
  assert.match(said[0], /VOICE=private.*on or off or friends/)
})

test('voice goes through a relay when there is one', async () => {
  assert.equal(voiceSettings({ VOICE: 'off' }), null)
  assert.deepEqual(await voiceSettings({ STUN_URLS: 'stun:a, stun:b' })(), {
    servers: [{ urls: ['stun:a', 'stun:b'] }],
    hidden: false,
  })
  const own = await voiceSettings({ TURN_URLS: 'turn:x', TURN_SECRET: 's' }, { now: () => 0 })()
  assert.equal(own.hidden, true)
  assert.equal(own.servers[0].username, '43200')
  assert.equal(own.servers[0].credential.length, 28)
  let asked = 0
  const ask = async () => (asked++, new Response(JSON.stringify({ iceServers: [{ urls: ['turn:y'] }] }))),
    cloud = voiceSettings({ CLOUDFLARE_TURN_KEY: 'k', CLOUDFLARE_TURN_TOKEN: 't' }, { ask })
  await Promise.all([cloud(), cloud()])
  assert.deepEqual(await cloud(), { servers: [{ urls: ['turn:y'] }], hidden: true })
  assert.equal(asked, 1)
})
