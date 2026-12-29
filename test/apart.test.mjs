// The game's pages on one site and its server on another.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import WebSocket from 'ws'
import { pick } from '../public/api.js'
import { voiceSettings } from '../server/relay.mjs'
import { page, versionOf } from '../scripts/build-site.mjs'
import { serve } from './helpers/server.mjs'

const SITE = 'https://game.example',
  SERVER = 'wss://play.example',
  MEET = 'wss://meet.example'

test('the page may talk to the server and the introduction service, and nowhere else', () => {
  const html = page('<head><meta charset="utf-8" /></head>', '/', { meet: MEET, server: SERVER })
  assert.match(
    html,
    /connect-src 'self' blob: data: wss:\/\/meet\.example wss:\/\/play\.example https:\/\/play\.example https:\/\/api\.open-meteo\.com;/,
  )
  assert.match(html, /name="rewind-server" content="wss:\/\/play\.example"/)
  assert.doesNotMatch(page('<meta charset="utf-8" />', '/'), /rewind-(server|meet)/)
})

test('players use the server when it answers, and host for each other when it does not', async () => {
  const asked = [],
    up = async url => (asked.push(url), { ok: true }),
    down = async () => Promise.reject(new Error('no answer')),
    both = { server: SERVER, meet: MEET }
  assert.equal(await pick({ ...both, ask: up }), SERVER)
  assert.deepEqual(asked, ['https://play.example/api/health'])
  assert.equal(await pick({ ...both, ask: down }), '')
  assert.equal(await pick({ ...both, ask: async () => ({ ok: false }) }), '')
  assert.equal(await pick({ server: SERVER, meet: '', ask: down }), SERVER, 'nothing else to use, so keep trying')
  assert.equal(await pick({ server: '', meet: MEET, ask: up }), '')
  assert.equal(await pick({ ...both, hash: '#ubcv/~b-abc', ask: up }), '', 'a friend hosts this one')
  assert.equal(await pick({ ...both, hash: '#ubcv/~h-abc', ask: up }), SERVER)
})

test('only the sites on the list can connect from elsewhere', async t => {
  const { port, base } = await serve(t, { players: { sites: `${SITE}, https://other.example` } }),
    from = async origin =>
      (await fetch(`${base}/api/health`, { headers: { origin } })).headers.get('access-control-allow-origin'),
    line = origin => once(new WebSocket(`ws://127.0.0.1:${port}/live`, { origin }), 'open')
  assert.equal(await from(SITE), SITE)
  assert.equal(await from('https://nasty.example'), null)
  const [ws] = [new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: SITE })]
  await once(ws, 'open')
  ws.close()
  await assert.rejects(line('https://nasty.example'))
  await assert.rejects(line('https://game.example.nasty.example'))
  // What people leave is not for other sites to read, even the ones on the list.
  const posts = await fetch(`${base}/api/memories?campus=ubcv`, { headers: { origin: SITE } })
  assert.equal(posts.headers.get('access-control-allow-origin'), null)
})

test('voice for friends only: strangers in a public lobby never learn each other’s address', async t => {
  const { player } = await serve(t, { voice: voiceSettings({ VOICE: 'friends', STUN_URLS: 'stun:a' }) }),
    stranger = await player(),
    friend = await player({ make: true })
  assert.ok(!(await stranger.heard('room')).voice)
  assert.equal((await friend.heard('room')).voice, 'direct')
  for (const p of [stranger, friend]) p.send({ t: 'voice', on: true })
  assert.deepEqual((await friend.heard('ice')).servers, [{ urls: ['stun:a'] }])
  assert.equal(stranger.got.filter(m => m.t === 'ice').length, 0)
})

test('Settings can say which version this is, without anyone keeping count', () => {
  // In summer, when every list of time zones agrees on the time at UBC.
  const at = new Date('2026-07-16T04:05:00Z')
  const said = versionOf('5c084f0aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', at)
  assert.match(said, /Jul.* 15, 2026.*9:05/, 'the time at UBC')
  assert.match(said, /\(5c084f0\)$/)
  assert.doesNotMatch(versionOf('"><script>', at), /script/)
  assert.match(page('<meta charset="utf-8" />', '/', { version: said }), /<meta name="rewind-version" content="Jul/)
  assert.doesNotMatch(page('<meta charset="utf-8" />', '/'), /rewind-version/)
})

test('the live site has the same guards as the server: no other site can put the game inside its own page', async t => {
  const { base } = await serve(t),
    server = (await fetch(base)).headers,
    { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')),
    [all] = headers,
    site = Object.fromEntries(all.headers.map(h => [h.key.toLowerCase(), h.value]))
  assert.equal(all.source, '/(.*)')
  for (const name of ['x-content-type-options', 'referrer-policy']) assert.equal(site[name], server.get(name), name)
  // The page has the rest of the rules in a tag, where browsers ignore this one.
  assert.equal(site['content-security-policy'], "frame-ancestors 'self'")
  assert.ok(server.get('content-security-policy').endsWith(site['content-security-policy']))
})
