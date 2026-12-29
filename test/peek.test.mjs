// ?dev&hour=&weather=&hard=&season= in the address, for looking at any hour and any weather.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { peek } from '../public/walk/ground/peek-logic.js'
import { describe, KINDS, read, CLEAR } from '../public/walk/ground/weather-logic.js'
import { atHour } from '../public/walk/ground/daylight-logic.js'
import { localTime } from '../public/walk/crowd/crowd-plan.js'
import daylight from '../public/walk/ground/daylight.js'

const NOTHING = { hour: null, weather: null, season: null }

test('without ?dev the address changes nothing', () => {
  for (const search of ['', '?hour=22', '?weather=rain&hard=1&season=fall&hour=3', undefined])
    assert.deepEqual(peek(search), NOTHING)
  assert.deepEqual(peek('?dev'), NOTHING)
})

test('with ?dev it picks the hour, the weather and the season', () => {
  const got = peek('?dev&hour=22.5&weather=rain&hard=0.4&season=fall')
  assert.equal(got.hour, 22.5)
  assert.equal(got.weather.kind, 'rain')
  assert.equal(got.weather.rain, 0.4)
  assert.equal(got.season, 'fall')
  assert.equal(peek('?dev&hour=0').hour, 0)
  assert.equal(peek('?dev&weather=snow&hard=0').weather.snow, 0)
  assert.deepEqual(peek('?dev&hour=&weather=&season='), NOTHING)
  assert.deepEqual(peek('?dev&hour=late&weather=frogs&season=monsoon'), NOTHING)
  assert.deepEqual(peek('?dev&hour=25'), NOTHING)
  assert.equal(peek('?dev&weather=rain&hard=9').weather.rain, peek('?dev&weather=rain').weather.rain)
})

test('pretended weather has the same shape as the real thing', () => {
  const shape = Object.keys(read({ current: { weather_code: 0 } }))
  for (const kind of KINDS) {
    const { weather } = peek(`?dev&weather=${kind}`)
    assert.deepEqual(Object.keys(weather), shape)
    assert.equal(weather.kind, kind)
    assert.ok(describe(weather))
    for (const part of ['cloud', 'rain', 'snow', 'fog']) assert.ok(weather[part] >= 0 && weather[part] <= 1)
  }
  assert.deepEqual(peek('?dev&weather=clear').weather, CLEAR)
})

test('?dev&hour holds the light at that time today, whatever the clock says', t => {
  const at = localTime(2027, 1, 6, 13)
  assert.equal(atHour(at, 22.5), localTime(2027, 1, 6, 22) + 30)
  t.mock.method(Date, 'now', () => Date.UTC(2027, 0, 6, 21))
  const before = globalThis.location
  globalThis.location = { search: '?dev&hour=23' }
  t.after(() => (globalThis.location = before))
  const scene = new THREE.Scene()
  scene.add(new THREE.DirectionalLight(), new THREE.HemisphereLight())
  const game = {
    ...{ THREE, scene, settings: [], me: { pos: new THREE.Vector3() } },
    store: { get: () => false, set() {} },
    uniforms: { uSun: { value: new THREE.Vector3(0, 1, 0) } },
    clock: { t: at, ahead: 0 },
  }
  daylight(game).update(0.1)
  assert.equal(game.daylight.phase, 'night')
  assert.equal(game.settings[0].on(), true, 'even if Real daylight was switched off before')
})
