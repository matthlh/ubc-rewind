// Live weather: reading the service's answer, asking politely, falling back to a clear day, and how much is drawn.
// No test here uses the network. fetch is replaced before anything can ask.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { rules } from '../server/site.mjs'
import { page as builtPage } from '../scripts/build-site.mjs'
import { clouds, wetGround } from '../public/walk/ground/light.js'
import {
  CALM,
  CLEAR,
  CREDIT,
  describe,
  EVERY,
  fall,
  FIELDS,
  flecks,
  KEEP,
  levelFrom,
  lookOf,
  MOST,
  most,
  PLACE,
  read,
  urlFor,
  Watch,
  wrap,
} from '../public/walk/ground/weather-logic.js'

// A real answer from the service to urlFor(), fetched on 2026-12-28 in the afternoon, Vancouver time. The other tests change
// the numbers under `current` and keep the shape.
const REAL = JSON.parse(
  '{"latitude":49.246418,"longitude":-123.23324,"generationtime_ms":0.29659271240234375,"utc_offset_seconds":0,"timezone":"GMT","timezone_abbreviation":"GMT","elevation":98.0,"current_units":{"time":"iso8601","interval":"seconds","temperature_2m":"°C","weather_code":"wmo code","cloud_cover":"%","wind_speed_10m":"km/h"},"current":{"time":"2026-12-29T01:30","interval":900,"temperature_2m":6.9,"weather_code":3,"cloud_cover":100,"wind_speed_10m":8.7}}',
)
const answer = current => ({
  latitude: 49.26,
  longitude: -123.25,
  generationtime_ms: 0.05,
  utc_offset_seconds: 0,
  timezone: 'GMT',
  timezone_abbreviation: 'GMT',
  elevation: 90,
  current_units: {
    ...{ time: 'iso8601', interval: 'seconds', temperature_2m: '°C', weather_code: 'wmo code' },
    ...{ cloud_cover: '%', wind_speed_10m: 'km/h' },
  },
  current: { time: '2026-12-28T20:30', interval: 900, ...current },
})
const RAINY = answer({ temperature_2m: 6.4, weather_code: 61, cloud_cover: 100, wind_speed_10m: 14.2 })
const KINDS = ['clear', 'cloud', 'fog', 'rain', 'snow']
// What game.weather promises other features, before at and live are added.
const FIELDS_OUT = ['kind', 'cloud', 'rain', 'snow', 'fog', 'windKmh', 'tempC']

test('it asks about campus, with no key and nothing about the player', () => {
  const url = new URL(urlFor())
  assert.equal(url.protocol, 'https:')
  assert.equal(url.host, 'api.open-meteo.com')
  assert.deepEqual(
    [...url.searchParams.keys()].sort(),
    ['current', 'latitude', 'longitude'],
    'nothing else goes with it',
  )
  assert.equal(Number(url.searchParams.get('latitude')), PLACE.lat)
  assert.equal(Number(url.searchParams.get('longitude')), PLACE.lng)
  assert.deepEqual(url.searchParams.get('current').split(','), FIELDS)
  // Campus, to within a couple of kilometres: the same spot the cars' sun uses.
  assert.ok(Math.abs(PLACE.lat - 49.2655) < 0.02 && Math.abs(PLACE.lng + 123.2525) < 0.02)
  assert.match(CREDIT.text, /Open-Meteo/)
  assert.match(CREDIT.url, /^https:\/\/open-meteo\.com\//)
})

test('a real answer from the service is read whole', () => {
  assert.deepEqual(read(REAL), { kind: 'cloud', cloud: 1, rain: 0, snow: 0, fog: 0, windKmh: 8.7, tempC: 6.9 })
  for (const f of FIELDS) assert.ok(f in REAL.current, f)
  assert.equal(REAL.current_units.wind_speed_10m, 'km/h')
  assert.equal(REAL.current_units.temperature_2m, '°C')
})

test('the security rules let the page ask for the weather, on the server and in the built site', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'),
    host = new URL(urlFor()).origin,
    allowed = policy => /connect-src ([^;]*)/.exec(policy)[1].split(' ')
  assert.ok(allowed(rules(html)).includes(host), 'npm start')
  assert.ok(allowed(rules(html, ['wss://play.example'])).includes(host))
  const built = builtPage(html, '/')
  assert.ok(allowed(/Content-Security-Policy" content="([^"]*)"/.exec(built)[1]).includes(host), 'the built site')
})

test('a rainy answer becomes rain', () => {
  assert.deepEqual(read(RAINY), { kind: 'rain', cloud: 1, rain: 0.35, snow: 0, fog: 0, windKmh: 14.2, tempC: 6.4 })
})

test('each kind of weather code becomes the right kind of weather', () => {
  const kind = (code, more) => read(answer({ weather_code: code, ...more }))?.kind
  for (const [code, want] of [
    ...[[0, 'clear'], [1, 'clear'], [2, 'cloud'], [3, 'cloud'], [45, 'fog'], [48, 'fog']], // prettier-ignore
    ...[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].map(c => [c, 'rain']),
    ...[71, 73, 75, 77, 85, 86].map(c => [c, 'snow']),
  ])
    assert.equal(kind(code), want, `code ${code}`)
  // With no rain, snow or fog, how much cloud there is decides, whatever the code says.
  assert.equal(kind(1, { cloud_cover: 90 }), 'cloud')
  assert.equal(kind(3, { cloud_cover: 10 }), 'clear')
  // Heavier codes rain and snow harder.
  const hard = code => read(answer({ weather_code: code }))
  assert.ok(hard(51).rain < hard(61).rain + 0.3 && hard(61).rain < hard(63).rain && hard(63).rain < hard(65).rain)
  assert.ok(hard(71).snow < hard(73).snow && hard(73).snow < hard(75).snow)
  assert.equal(hard(45).fog, 1)
  assert.ok(hard(65).cloud >= 0.85 && hard(75).cloud >= 0.85 && hard(45).cloud >= 0.85, 'a grey sky comes with them')
})

test('every code from 0 to 99 gives weather that can be drawn', () => {
  for (let code = 0; code <= 99; code++)
    for (const cloud_cover of [undefined, 0, 37, 100]) {
      const w = read(answer({ weather_code: code, cloud_cover }))
      assert.deepEqual(Object.keys(w), FIELDS_OUT)
      assert.ok(KINDS.includes(w.kind), `code ${code}`)
      for (const part of ['cloud', 'rain', 'snow', 'fog']) assert.ok(w[part] >= 0 && w[part] <= 1, `${part} of ${code}`)
      assert.ok(!(w.rain && w.snow), 'never both at once')
      assert.equal(w.kind === 'rain', w.rain > 0)
      assert.equal(w.kind === 'snow', w.snow > 0)
    }
})

test('a bad or missing answer is no weather at all', () => {
  for (const bad of [
    ...[undefined, null, '', 'rain', 7, [], {}, { current: null }, { current: 'rain' }, { current: {} }],
    { error: true, reason: 'Too many requests' },
    ...['61', 61.5, -1, 100, NaN, null, true].map(weather_code => ({ current: { weather_code } })),
  ])
    assert.equal(read(bad), null, JSON.stringify(bad))
})

test('one odd number in a good answer is left out, not believed', () => {
  const w = read(answer({ weather_code: 3, temperature_2m: 999, wind_speed_10m: -4, cloud_cover: 250 }))
  assert.deepEqual(w, { kind: 'cloud', cloud: 1, rain: 0, snow: 0, fog: 0, windKmh: 0, tempC: null })
  assert.equal(read(answer({ weather_code: 0, temperature_2m: '6' })).tempC, null)
  assert.equal(read(answer({ weather_code: 0, temperature_2m: -3.5 })).tempC, -3.5)
})

test('the clear day it falls back to has everything game.weather promises', () => {
  assert.deepEqual(Object.keys(CLEAR), FIELDS_OUT)
  assert.deepEqual(CLEAR, { kind: 'clear', cloud: 0, rain: 0, snow: 0, fog: 0, windKmh: 0, tempC: null })
  assert.deepEqual(CALM, { haze: 1, lid: 0, veil: 0, sun: 1, sky: 1, wet: 0 })
  assert.equal(flecks(CLEAR.rain, 'high', false), 0)
})

const T0 = 1_800_000_000_000
// What store.js does to anything it keeps.
const kept = v => JSON.parse(JSON.stringify(v))

test('a browser that has never asked asks at once, and shows a clear day until the answer comes', () => {
  const watch = new Watch(null, T0)
  assert.ok(watch.due(T0))
  assert.deepEqual(watch.now(T0), { ...CLEAR, at: 0, live: false })
  watch.ask(T0)
  assert.ok(!watch.due(T0 + 1), 'not while the answer is on its way')
  assert.ok(!watch.due(T0 + EVERY * 3), 'however long it takes')
  watch.got(RAINY, T0 + 400)
  assert.deepEqual(watch.now(T0 + 500), { ...read(RAINY), at: T0 + 400, live: true })
})

test('it asks at most once every 15 minutes', () => {
  assert.equal(EVERY, 15 * 60 * 1000)
  const watch = new Watch(null, T0)
  let asks = 0
  // A whole day of play, looking every 5 seconds as weather.js does.
  for (let now = T0; now < T0 + 24 * 60 * 60 * 1000; now += 5000) {
    if (!watch.due(now)) continue
    asks++
    watch.ask(now)
    watch.got(RAINY, now + 300)
  }
  assert.equal(asks, 96)
})

test('a try that fails counts too, and the game stays clear and quiet', () => {
  const watch = new Watch(null, T0)
  watch.ask(T0)
  watch.failed()
  assert.deepEqual(watch.now(T0 + 1), { ...CLEAR, at: 0, live: false })
  assert.ok(!watch.due(T0 + EVERY - 1))
  assert.ok(watch.due(T0 + EVERY))
  // A bad answer is the same.
  watch.ask(T0 + EVERY)
  watch.got({ error: true, reason: 'no' }, T0 + EVERY + 100)
  assert.equal(watch.now(T0 + EVERY + 200).live, false)
  assert.ok(!watch.due(T0 + EVERY * 2 - 1))
})

test('opening the game again does not ask again, and uses the answer it kept', () => {
  const first = new Watch(null, T0)
  first.ask(T0)
  const saved = kept(first.got(RAINY, T0 + 400))
  assert.deepEqual(Object.keys(saved.current), FIELDS, 'only what was asked for is kept')
  const again = new Watch(saved, T0 + 5 * 60 * 1000)
  assert.ok(!again.due(T0 + 5 * 60 * 1000))
  assert.deepEqual(again.now(T0 + 5 * 60 * 1000), { ...read(RAINY), at: T0 + 400, live: true })
  assert.ok(again.due(T0 + EVERY))
  // Closed while the answer was on its way: the try was written down before asking.
  const cut = new Watch(kept(new Watch(null, T0).ask(T0)), T0 + 1000)
  assert.ok(!cut.due(T0 + 1000) && cut.due(T0 + EVERY))
})

test('an old answer is not the weather now', () => {
  const watch = new Watch(null, T0)
  watch.ask(T0)
  const saved = kept(watch.got(RAINY, T0))
  assert.equal(watch.now(T0 + KEEP - 1).live, true)
  assert.deepEqual(watch.now(T0 + KEEP), { ...CLEAR, at: 0, live: false })
  const nextDay = new Watch(saved, T0 + 24 * 60 * 60 * 1000)
  assert.equal(nextDay.now(T0 + 24 * 60 * 60 * 1000).live, false)
  assert.ok(nextDay.due(T0 + 24 * 60 * 60 * 1000))
  // A bad answer later does not wipe a good one that is still fresh.
  watch.ask(T0 + EVERY)
  watch.got(null, T0 + EVERY + 50)
  assert.equal(watch.now(T0 + EVERY + 60).kind, 'rain')
})

test('whatever is in the store, it starts', () => {
  for (const junk of [undefined, null, 'x', 5, [], {}, { asked: 'soon', at: {}, current: 'rain' }, { current: {} }]) {
    const watch = new Watch(junk, T0)
    assert.ok(watch.due(T0), JSON.stringify(junk))
    assert.equal(watch.now(T0).live, false)
    assert.deepEqual(watch.save(), { asked: 0, at: 0, current: null })
  }
  // A clock that was set back: times from the future count as now, so it waits one turn and no longer.
  const future = new Watch({ asked: T0 + 1e9, at: T0 + 1e9, current: RAINY.current }, T0)
  assert.ok(!future.due(T0 + EVERY - 1) && future.due(T0 + EVERY))
  assert.equal(future.now(T0 + KEEP).live, false)
})

test('more rain means more drops, and a slower computer draws fewer', () => {
  for (const level of ['low', 'medium', 'high'])
    for (const phone of [false, true]) {
      assert.equal(flecks(0, level, phone), 0)
      assert.ok(flecks(0.15, level, phone) > 0)
      assert.ok(flecks(0.35, level, phone) < flecks(1, level, phone))
      assert.equal(flecks(1, level, phone), most(level, phone))
      assert.equal(flecks(7, level, phone), most(level, phone), 'never more than the most')
      assert.ok(Number.isInteger(flecks(0.5, level, phone)))
    }
  assert.ok(most('low', false) < most('medium', false) && most('medium', false) < most('high', false))
  assert.equal(most('high', true) * 2, most('high', false))
  assert.equal(most('ultra', false), MOST.low, 'a level it has not heard of gets the fewest')
  assert.equal(flecks(NaN, 'high', false), 0)
  assert.ok(most('high', false) <= 2000, 'cheap to draw')
})

test('the level comes from what the player chose, or what Auto found', () => {
  assert.equal(levelFrom('high', 'low'), 'high')
  assert.equal(levelFrom('auto', 'medium'), 'medium')
  assert.equal(levelFrom('auto', null), 'low')
  assert.equal(levelFrom(undefined, 'nonsense'), 'low')
})

test('fog hides more than snow, snow more than rain, and cloud least', () => {
  const look = more => lookOf({ ...CLEAR, ...more })
  assert.ok(look({ fog: 1 }).haze > look({ snow: 1 }).haze)
  assert.ok(look({ snow: 1 }).haze > look({ rain: 1 }).haze)
  assert.ok(look({ rain: 1 }).haze > look({ cloud: 1 }).haze)
  assert.ok(look({ cloud: 1 }).haze > 1)
  assert.equal(look({ fog: 1 }).lid, 1)
  for (let code = 0; code <= 99; code++) {
    const l = lookOf(read(answer({ weather_code: code })))
    assert.ok(l.haze >= 1 && l.haze <= 61 && l.lid >= 0 && l.lid <= 1 && l.veil >= 0 && l.veil <= 0.3, `code ${code}`)
  }
})

test('cloud, rain, snow and fog all dim the sun, and only rain wets the ground', () => {
  const look = more => lookOf({ ...CLEAR, ...more })
  for (const code of [3, 45, 51, 65, 71, 75]) {
    const l = lookOf(read(answer({ weather_code: code })))
    assert.ok(l.sun > 0 && l.sun <= 0.35, `code ${code}: ${l.sun}`)
    assert.ok(l.sky >= 0.6 && l.sky < 1, `code ${code}: ${l.sky}`)
    assert.equal(l.wet > 0, code === 51 || code === 65, `code ${code}`)
  }
  assert.ok(look({ cloud: 0.3 }).sun > look({ cloud: 0.9 }).sun)
  assert.ok(look({ cloud: 1, rain: 1 }).sun < look({ cloud: 1 }).sun)
  assert.ok(look({ rain: 0.15 }).wet < look({ rain: 1 }).wet)
})

test('snow thins out as snow, and only then does rain start', () => {
  const falling = { kind: 'rain', hard: 0 },
    step = (weather, n, dry) => {
      const seen = new Set()
      for (let i = 0; i < n; i++) {
        fall(falling, { ...CLEAR, ...weather }, 0.03, dry)
        if (flecks(falling.hard, 'high', false)) seen.add(falling.kind)
      }
      return [...seen]
    }
  assert.deepEqual(step({ snow: 1 }, 500), ['snow'])
  assert.equal(falling.hard, 1, 'it gets there, and does not creep closer for ever')
  assert.deepEqual(step({}, 500), ['snow'], 'the snow ends, or Live weather is switched off')
  assert.equal(falling.hard, 0)
  step({ snow: 1 }, 500)
  assert.deepEqual(step({ rain: 1 }, 500), ['snow', 'rain'])
  assert.deepEqual(step({ rain: 1 }, 1, true), [], 'none falls through a roof, even for a moment')
})

test('a drop that leaves the block of air comes back in on the other side', () => {
  for (const v of [-1000.5, -18, -17.9, 0, 3, 17.9, 18, 54.25, 1e6]) {
    const w = wrap(v, 36)
    assert.ok(w >= -18 && w < 18, `${v} gives ${w}`)
    assert.ok(Math.abs((((v - w) / 36) % 1) + 0) < 1e-6 || Math.abs(Math.abs(((v - w) / 36) % 1) - 1) < 1e-6)
  }
  assert.equal(wrap(3, 36), 3)
  assert.equal(wrap(19, 36), -17)
})

test('the Weather app has plain words for each kind', () => {
  const words = code => describe(read(answer({ weather_code: code })))
  assert.deepEqual(
    [0, 1, 2, 3, 45, 51, 63, 65, 71, 73, 75].map(words),
    ...[['Clear', 'Mostly clear', 'Cloudy', 'Overcast', 'Fog', 'Light rain', 'Rain', 'Heavy rain', 'Light snow', 'Snow', 'Heavy snow']], // prettier-ignore
  )
})

/* ---------- The drawing, without a page ---------- */
// Nothing here can draw, so this only shows that weather.js runs: it makes its shapes, asks once, moves the rain every frame
// and never throws. What it looks like has not been seen.
const fakePage = t => {
  const before = { document: globalThis.document, fetch: globalThis.fetch }
  const asked = []
  const paint = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }
  globalThis.document = { visibilityState: 'visible', createElement: () => ({ getContext: () => paint }) }
  const page = { asked, reply: async () => ({ ok: true, json: async () => RAINY }) }
  globalThis.fetch = async (url, how) => {
    asked.push({ url, how })
    return page.reply()
  }
  t.after(() => {
    Object.assign(globalThis, before)
    Object.assign(clouds, { sun: 1, sky: 1 })
    wetGround.value = 0
  })
  return page
}
function fakeGame(saved = new Map()) {
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0xb4c5d3, 0.00017)
  const camera = new THREE.PerspectiveCamera(68, 1.6, 0.2, 12000)
  camera.position.set(10, 80, -20)
  return {
    ...{ THREE, scene, camera, phone: false, settings: [], saved },
    store: {
      get: (k, d) => (saved.has(k) ? JSON.parse(saved.get(k)) : d),
      set: (k, v) => saved.set(k, JSON.stringify(v)),
    },
    el: (tag, props, ...kids) => ({ tag, ...props, kids }),
  }
}
const settle = () => new Promise(r => setTimeout(r, 20))
const frames = (mod, game, n) => {
  for (let i = 0; i < n; i++) {
    game.camera.position.x += 0.2
    mod.update(1 / 30)
  }
}

test('weather.js asks once, then rains round the camera, and stops indoors and when switched off', async t => {
  const page = fakePage(t)
  const { default: make } = await import('../public/walk/ground/weather.js')
  const game = fakeGame(),
    mod = make(game)
  assert.deepEqual({ ...game.weather }, { ...CLEAR, at: 0, live: false }, 'clear until it knows')
  const [rain, snow] = [game.scene.children.find(c => c.isLineSegments), game.scene.children.find(c => c.isPoints)]
  frames(mod, game, 3)
  await settle()
  assert.equal(page.asked.length, 1)
  assert.equal(page.asked[0].url, urlFor())
  assert.equal(page.asked[0].how.credentials, 'omit')
  assert.ok(page.asked[0].how.signal instanceof AbortSignal, 'it can give up waiting')
  const held = game.weather
  assert.equal(held.kind, 'rain')
  assert.equal(held.live, true)

  frames(mod, game, 300)
  assert.equal(page.asked.length, 1, 'ten seconds later it has not asked again')
  assert.ok(rain.visible && !snow.visible)
  const drawn = rain.geometry.drawRange.count / 2
  assert.ok(drawn > 0 && drawn <= most('low', false), `${drawn} drops at the level a new browser gets`)
  const ends = rain.geometry.attributes.position.array
  for (let i = 0; i < drawn * 6; i++)
    assert.ok(Number.isFinite(ends[i]) && Math.abs(ends[i]) <= 19, `end ${i}: ${ends[i]}`)
  assert.deepEqual(rain.position.toArray(), game.camera.position.toArray(), 'it follows the camera')
  assert.ok(game.scene.fog.density > 0.00017 && game.scene.fog.density < 0.00017 * 10, 'rain thickens the fog a little')
  assert.ok(clouds.sun < 0.3 && clouds.sky < 1 && wetGround.value > 0.3, 'less sun, and wet ground')

  // Indoors: no rain, and the fog thins again.
  game.indoors = () => ({ id: 'somewhere' })
  frames(mod, game, 400)
  assert.ok(!rain.visible && !snow.visible)
  assert.ok(Math.abs(game.scene.fog.density / 0.00017 - 1) < 0.01)
  assert.ok(clouds.sun < 0.3, 'it is still grey outside the window')
  game.indoors = () => null
  frames(mod, game, 60)
  assert.ok(rain.visible)

  // Switched off: a clear day, the same object, and it is remembered.
  const [setting] = game.settings
  assert.equal(setting.name, 'Live weather')
  assert.equal(setting.on(), true)
  setting.set(false)
  assert.equal(game.weather, held, 'features that kept hold of game.weather still have the right one')
  assert.deepEqual({ ...held }, { ...CLEAR, at: 0, live: false })
  frames(mod, game, 400)
  assert.ok(!rain.visible && Math.abs(game.scene.fog.density / 0.00017 - 1) < 0.01)
  frames(mod, game, 3000)
  assert.deepEqual([clouds.sun, clouds.sky, wetGround.value], [1, 1, 0], 'exactly a clear day, so it costs nothing')
  assert.equal(page.asked.length, 1)

  // The game opened again in the same browser: still off, and nothing is asked.
  const off = fakeGame(game.saved),
    offMod = make(off)
  frames(offMod, off, 200)
  await settle()
  assert.equal(off.settings[0].on(), false)
  assert.equal(page.asked.length, 1)
  // Switched back on within 15 minutes: it uses what it kept, and still does not ask.
  off.settings[0].set(true)
  await settle()
  assert.equal(off.weather.kind, 'rain')
  assert.equal(page.asked.length, 1)

  // The phone app carries the reading and the credit.
  const app = game.apps.find(a => a.id === 'weather'),
    shown = []
  app.open({ append: (...nodes) => shown.push(...nodes) })
  assert.match(JSON.stringify(shown), /Open-Meteo/)
  assert.match(JSON.stringify(shown), /CC BY 4\.0/)
})

test('when the service cannot be reached, the game carries on with a clear day and says nothing', async t => {
  const page = fakePage(t)
  const { default: make } = await import('../public/walk/ground/weather.js')
  for (const reply of [
    async () => {
      throw new TypeError('Failed to fetch')
    },
    async () => ({ ok: false, status: 429, json: async () => ({ error: true }) }),
    async () => ({ ok: true, json: async () => ({ current: { weather_code: 'wet' } }) }),
    async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError('not JSON')
      },
    }),
  ]) {
    page.reply = reply
    page.asked.length = 0
    const game = fakeGame(),
      mod = make(game)
    frames(mod, game, 3)
    await settle()
    frames(mod, game, 400)
    await settle()
    assert.equal(page.asked.length, 1, 'one try, and no second one straight after')
    assert.deepEqual({ ...game.weather }, { ...CLEAR, at: 0, live: false })
    assert.ok(
      game.scene.children.every(c => !c.visible),
      'nothing of the weather is drawn',
    )
    assert.equal(game.scene.fog.density, 0.00017)
  }
})

test('snow falls as flakes, and the sky lid has a place to hook in', async t => {
  const page = fakePage(t)
  page.reply = async () => ({
    ok: true,
    json: async () => answer({ weather_code: 75, temperature_2m: -2, wind_speed_10m: 20 }),
  })
  const { default: make } = await import('../public/walk/ground/weather.js')
  const game = fakeGame(),
    mod = make(game)
  frames(mod, game, 3)
  await settle()
  frames(mod, game, 300)
  const [rain, snow] = [game.scene.children.find(c => c.isLineSegments), game.scene.children.find(c => c.isPoints)]
  assert.equal(game.weather.kind, 'snow')
  assert.ok(snow.visible && !rain.visible)
  const n = snow.geometry.drawRange.count,
    at = snow.geometry.attributes.position.array
  assert.ok(n > 0 && n <= most('low', false))
  for (let i = 0; i < n * 3; i++) assert.ok(Number.isFinite(at[i]) && Math.abs(at[i]) <= 18.001)
  // Switched off: the snow thins out as snow, and never turns to rain.
  game.settings[0].set(false)
  for (let i = 0; i < 400; i++) {
    frames(mod, game, 1)
    assert.ok(!rain.visible, `frame ${i}`)
  }
  assert.ok(!snow.visible)
  game.settings[0].set(true)
  frames(mod, game, 300)
  const lid = game.scene.children.find(c => c.isMesh && c.geometry.type === 'SphereGeometry')
  assert.ok(lid.visible && lid.material.opacity > 0.5, 'a grey sky')
  // weather.js adds a line to three's own shader after this one. If three renames it, the lid would sit in front of far things.
  assert.ok(THREE.ShaderChunk.meshbasic_vert.includes('#include <project_vertex>'))
  const shader = { vertexShader: THREE.ShaderChunk.meshbasic_vert }
  lid.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader, /gl_Position\.z = gl_Position\.w;/)
})
