// Suggestions: what counts as one, sending it to the game server, and who can read them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Safety } from '../server/reports.mjs'
import { MOST, readSuggestion } from '../public/walk/screen/suggest-logic.js'
import { serve } from './helpers/server.mjs'

const good = { text: 'More benches', place: 'Allard Hall', x: 12.4, z: -80.6 }

test('a suggestion needs some words, and not too many', () => {
  assert.deepEqual(readSuggestion({ ...good, text: '  More benches \n' }).ok, {
    text: 'More benches',
    place: 'Allard Hall',
    x: 12,
    z: -81,
  })
  for (const text of ['', ' \n ', undefined, 7, null, {}]) assert.ok(readSuggestion({ ...good, text }).no, String(text))
  assert.ok(readSuggestion({ ...good, text: 'a'.repeat(MOST) }).ok)
  assert.ok(readSuggestion({ ...good, text: 'a'.repeat(MOST + 1) }).no)
  for (const nothing of [null, undefined, 'text', []]) assert.ok(readSuggestion(nothing).no)
})

test('a suggestion still counts when it does not say where it was sent from', () => {
  assert.deepEqual(readSuggestion({ text: 'Hi', place: 5, x: 'NaN', z: null }).ok, {
    text: 'Hi',
    place: '',
    x: null,
    z: null,
  })
  assert.equal(readSuggestion({ ...good, place: 'a'.repeat(500) }).ok.place.length, 120)
  assert.equal(readSuggestion({ ...good, x: Infinity }).ok.x, null)
})

test('one person or one connection can only send so many an hour, and old ones go after a year', () => {
  const clock = { at: 1e12 },
    safety = new Safety(new DatabaseSync(':memory:'), { now: () => clock.at }),
    from = (uid, net) => safety.suggest({ uid, net }, readSuggestion(good).ok)
  for (let i = 0; i < 5; i++) assert.equal(from('a', 'home'), true)
  assert.equal(from('a', 'home'), false, 'a sixth in the hour')
  for (let i = 0; i < 15; i++) assert.equal(from(`new${i}`, 'home'), true)
  assert.equal(from('someone', 'home'), false, 'a new browser each time does not help')
  assert.equal(from('someone else', 'away'), true)
  clock.at += 61 * 60e3
  assert.equal(from('a', 'home'), true)
  assert.equal(safety.suggestions().length, 22)
  assert.ok(safety.suggestions()[0].at > safety.suggestions()[1].at, 'newest first')
  clock.at += 366 * 24 * 3600e3
  safety.tidy()
  assert.equal(safety.suggestions().length, 0)
})

const secret = 'a long enough secret'
async function open(t) {
  const site = 'https://site.example',
    { base, player } = await serve(t, { secret, players: { sites: site, header: 'x-forwarded-for' } })
  const send = (body, { origin = base, from = '10.0.0.1' } = {}) =>
    fetch(`${base}/api/suggestions`, {
      method: 'POST',
      headers: { ...(origin && { origin }), 'x-forwarded-for': from },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  const read = (key = secret) => fetch(`${base}/api/suggestions`, { headers: { authorization: `Bearer ${key}` } })
  return { base, site, player, send, read }
}

test('what a player sends is kept for whoever has the admin secret, and nobody else', async t => {
  const { base, site, send, read } = await open(t)
  assert.equal((await (await fetch(`${base}/api/health`)).json()).suggestions, true, 'the game asks this first')
  assert.equal((await send(good)).status, 201)
  // The site is on another address than the server.
  const far = await send({ ...good, text: 'From the site' }, { origin: site })
  assert.equal(far.status, 201)
  assert.equal(far.headers.get('access-control-allow-origin'), site)
  assert.equal((await read('wrong')).status, 401)
  assert.equal((await fetch(`${base}/api/suggestions`)).status, 401)
  const list = await (await read()).json()
  assert.deepEqual(
    list.map(({ text, place, x, z }) => [text, place, x, z]),
    [
      ['From the site', 'Allard Hall', 12, -81],
      ['More benches', 'Allard Hall', 12, -81],
    ],
  )
  // Nothing in it says who sent it.
  assert.deepEqual(Object.keys(list[0]).sort(), ['at', 'id', 'place', 'text', 'x', 'z'])
})

test('empty, too long, broken, and from another site are all refused, and none of them use up a turn', async t => {
  const { send, read } = await open(t)
  for (const [body, status] of [
    [{ ...good, text: '  ' }, 400],
    [{ ...good, text: 'a'.repeat(MOST + 1) }, 400],
    [{ ...good, text: 'a'.repeat(50_000) }, 413],
    ['not json', 400],
  ]) {
    const res = await send(body)
    assert.equal(res.status, status)
    assert.doesNotMatch((await res.json()).error, /file|clip/)
  }
  assert.equal((await send(good, { origin: 'https://elsewhere.example' })).status, 403)
  assert.equal((await send(good, { origin: '' })).status, 403)
  // The longest one that is allowed, in letters that take the most room.
  assert.equal((await send({ ...good, text: '語'.repeat(MOST) })).status, 201)
  assert.equal((await (await read()).json()).length, 1)
})

test('too many at once from one connection are refused', async t => {
  const { send, read } = await open(t),
    all = await Promise.all(Array.from({ length: 25 }, () => send(good)))
  assert.equal(all.filter(r => r.status === 201).length, 20)
  const no = all.find(r => r.status !== 201)
  assert.equal(no.status, 429)
  assert.match((await no.json()).error, /an hour/)
  assert.equal((await send(good, { from: '10.0.0.2' })).status, 201)
  assert.equal((await (await read()).json()).length, 21)
})

test('a browser that shows its pass is one person, wherever it sends from', async t => {
  const { send, player } = await open(t),
    { pass } = await (await player()).heard('room'),
    got = []
  for (let i = 0; i < 6; i++) got.push((await send({ ...good, pass }, { from: `10.0.0.${i}` })).status)
  assert.deepEqual(got, [201, 201, 201, 201, 201, 429])
})
