import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  asksNot,
  cameFrom,
  CAPTURE,
  errorOf,
  eventOf,
  framesOf,
  HOST,
  idAt,
  keyOf,
  Once,
  playOf,
  saidBy,
} from '../public/walk/engine/usage-logic.js'
import { countsKey, page } from '../scripts/build-site.mjs'

const KEY = 'phc_abcdefghijklmnopqrstuvwxyz0123456789'

test('only a real project key counts as one', () => {
  assert.equal(keyOf(KEY), KEY)
  for (const no of ['', undefined, 'phx_personal_key_that_must_stay_secret_123', 'phc_short', `${KEY}"><script>`])
    assert.equal(keyOf(no), '', String(no))
  assert.equal(countsKey(''), '')
  assert.equal(countsKey(KEY), KEY)
  assert.throws(() => countsKey('my key'), /phc_/)
})

test('a browser that asks not to be followed sends nothing', () => {
  assert.ok(asksNot({ doNotTrack: '1' }))
  assert.ok(asksNot({ globalPrivacyControl: true }))
  assert.ok(!asksNot({ doNotTrack: null }))
  assert.ok(!asksNot({}))
})

test('the kind of play comes from the lobby', () => {
  assert.equal(playOf(undefined, true), 'alone')
  assert.equal(playOf({ id: 3, open: true }, true), 'public')
  assert.equal(playOf({ id: 3, open: false }, true), 'private')
  assert.equal(playOf({ id: 0, open: true }, true), 'alone', 'not let in yet')
  assert.equal(playOf({ id: 3, open: true }, false), 'alone', 'the line dropped')
})

test('where someone came from is only the name of the site, and never our own', () => {
  assert.equal(cameFrom('https://www.reddit.com/r/UBC/comments/abc/a_post/', 'ubc-rewind.vercel.app'), 'www.reddit.com')
  assert.equal(cameFrom('https://ubc-rewind.vercel.app/', 'ubc-rewind.vercel.app'), '')
  assert.equal(cameFrom('', 'ubc-rewind.vercel.app'), '')
})

test('an id for a visit is a version 7 UUID that starts with the time', () => {
  const id = idAt(0x0123456789ab, new Uint8Array(16).fill(255))
  assert.equal(id, '01234567-89ab-7fff-bfff-ffffffffffff')
  assert.ok(idAt(1000, new Uint8Array(16)) < idAt(2000, new Uint8Array(16)), 'later ones sort later')
})

test('an event carries what was counted and nothing about the lobby or the person', () => {
  const e = eventOf({
    key: KEY,
    who: 'someone',
    visit: 'this-visit',
    name: 'walk started',
    props: { seconds: 12.5 },
    about: { phone: false, play: () => 'private' },
    page: { origin: 'https://ubc-rewind.vercel.app', host: 'ubc-rewind.vercel.app', pathname: '/' },
    at: Date.UTC(2026, 11, 29),
  })
  assert.equal(e.api_key, KEY)
  assert.equal(e.event, 'walk started')
  assert.equal(e.distinct_id, 'someone')
  assert.equal(e.timestamp, '2026-12-29T00:00:00.000Z')
  assert.deepEqual(e.properties, {
    phone: false,
    play: 'private',
    seconds: 12.5,
    $session_id: 'this-visit',
    $current_url: 'https://ubc-rewind.vercel.app/',
    $host: 'ubc-rewind.vercel.app',
    $pathname: '/',
    $lib: 'ubc-rewind',
    $process_person_profile: false,
    $geoip_disable: true,
  })
})

test('a stack is read the way Chrome, Firefox and Safari write it', () => {
  const chrome = framesOf(
    'TypeError: x is not a function\n    at draw (https://ubc-rewind.vercel.app/walk/main.js?v=2:10:5)\n    at https://ubc-rewind.vercel.app/vendor/three/build/three.module.js:200:9',
  )
  assert.deepEqual(chrome[0], {
    platform: 'custom',
    lang: 'javascript',
    function: 'draw',
    filename: 'https://ubc-rewind.vercel.app/walk/main.js',
    lineno: 10,
    colno: 5,
    in_app: true,
  })
  assert.deepEqual([chrome[1].function, chrome[1].in_app, chrome[1].lineno], ['?', false, 200])
  const firefox = framesOf(
    'draw@https://ubc-rewind.vercel.app/walk/main.js:10:5\n@https://ubc-rewind.vercel.app/walk/x.js:1:2',
  )
  assert.deepEqual([firefox[0].function, firefox[0].colno, firefox[1].function], ['draw', 5, '?'])
  assert.deepEqual(framesOf('no stack here'), [])
})

test('an error is sent in the shape PostHog reads, whatever was thrown', () => {
  const e = errorOf(new RangeError('too far'))
  assert.equal(e.$exception_list[0].type, 'RangeError')
  assert.equal(e.$exception_list[0].value, 'too far')
  assert.deepEqual(e.$exception_list[0].mechanism, { handled: false, synthetic: false })
  assert.equal(e.$exception_list[0].stacktrace.type, 'raw')
  assert.ok(e.$exception_list[0].stacktrace.frames.length > 0)
  const said = errorOf('Script error.', { at: { file: 'https://x.example/a.js?b#c', line: 3, column: 4 } })
  assert.deepEqual(
    [
      said.$exception_list[0].type,
      said.$exception_list[0].value,
      said.$exception_list[0].stacktrace.frames[0].filename,
    ],
    ['Error', 'Script error.', 'https://x.example/a.js'],
  )
  assert.equal(errorOf(undefined).$exception_list[0].value, '')
  assert.equal(errorOf(new Error('a'.repeat(999))).$exception_list[0].value.length, 300)
})

test('what an error quotes is left out, and so is a lobby in an address', () => {
  assert.equal(
    saidBy(new SyntaxError(`Unexpected token 'h', "hello my name is Bob" is not valid JSON`)),
    'Unexpected token …, … is not valid JSON',
  )
  assert.equal(
    saidBy('Failed to fetch https://ubc-rewind.vercel.app/walk/main.js?v=2#ubcv/~b-secret now'),
    'Failed to fetch https://ubc-rewind.vercel.app/walk/main.js now',
  )
  assert.equal(errorOf(new Error('x'), { handled: true }).$exception_list[0].mechanism.handled, true)
})

test('the same error is sent once, and ten different ones at most', () => {
  const once = new Once()
  assert.ok(once.ok('a'))
  assert.ok(!once.ok('a'))
  for (let i = 0; i < 9; i++) assert.ok(once.ok(`b${i}`))
  assert.ok(!once.ok('one too many'))
})

test('the built page may talk to PostHog only when it was given a key', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8')
  const plain = page(html, '/')
  assert.ok(!plain.includes('rewind-counts'))
  assert.ok(!plain.includes(HOST))
  const counted = page(html, '/', { counts: KEY })
  assert.match(counted, new RegExp(`<meta name="rewind-counts" content="${KEY}">`))
  assert.match(counted, new RegExp(`connect-src [^;"]*${HOST.replaceAll('.', '\\.')}[ ;"]`))
  assert.ok(!/script-src[^;]*posthog/.test(counted), 'none of their code is loaded')
  assert.ok(CAPTURE.startsWith(`${HOST}/`))
})

test('nothing is sent without a key', async t => {
  const sent = t.mock.method(globalThis, 'fetch', async () => {})
  const { track } = await import('../public/walk/engine/usage.js')
  track('walk started')
  assert.equal(sent.mock.callCount(), 0)
})
