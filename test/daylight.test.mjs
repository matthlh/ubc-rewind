// Day, sunset and night: where the sun is over campus, when it rises and sets, and what part of the day that makes it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  darkOf,
  daylightAt,
  glowOf,
  HIGH,
  HORIZON,
  lightOf,
  mixLight,
  momentOf,
  NORTH,
  phaseOf,
  sunAt,
  sunTimes,
  TWILIGHT,
} from '../public/walk/ground/daylight-logic.js'
import { darkness } from '../public/walk/travel/cars-logic.js'
import { localTime, vancouver } from '../public/walk/crowd/crowd-plan.js'
import daylight from '../public/walk/ground/daylight.js'
import { isNight } from '../public/walk/play/night-animals-logic.js'
import { clouds, leafGlow, skyLook } from '../public/walk/ground/light.js'
import { lampGlass } from '../public/walk/ground/street.js'
import * as THREE from 'three'

const DEG = Math.PI / 180,
  MIN = 6e4,
  HOUR = 36e5
// Around the middle of a day in Vancouver, whichever of its two offsets the clock is on.
const midday = (y, m, d) => Date.UTC(y, m - 1, d, 20)
const year = Array.from({ length: 365 }, (_, i) => midday(2027, 1, 1 + i))
// The launch week, the equinoxes and the solstices.
const DATES = [
  [2027, 1, 6],
  [2027, 3, 20],
  [2027, 6, 21],
  [2027, 9, 23],
  [2027, 12, 21],
]
const month = ms => new Date(ms).getUTCMonth() + 1
// The tilt the sums use for the earth: the sun gets this far north and south of the equator.
const TILT = Math.asin(0.3978) / DEG

test('at midday the sun is due south, and as high as the time of year lets it be', () => {
  const noons = year.map(ms => sunAt(sunTimes(ms).noon))
  for (const s of noons) {
    assert.ok(Math.abs(s.azimuth - Math.PI) < 1e-3, `${s.azimuth}`)
    assert.ok(Math.abs(s.hour) < 1e-6)
  }
  const high = noons.map(s => s.elevation / DEG),
    most = Math.max(...high),
    least = Math.min(...high)
  // Straight from the latitude: 90 degrees less how far north campus is, more or less the tilt.
  assert.ok(Math.abs(most - (90 - NORTH + TILT)) < 0.02, `${most}`)
  assert.ok(Math.abs(least - (90 - NORTH - TILT)) < 0.02, `${least}`)
  assert.equal(month(year[high.indexOf(most)]), 6)
  assert.equal(month(year[high.indexOf(least)]), 12)
})

test('the sun comes up in the east and goes down in the west, every day of the year', () => {
  const lengths = year.map(ms => {
    const { noon, rise, set } = sunTimes(ms)
    assert.ok(rise < noon && noon < set)
    assert.ok(Math.abs(noon - ms) < 3 * HOUR)
    const up = sunAt(rise),
      down = sunAt(set)
    for (const s of [up, down]) assert.ok(Math.abs(s.elevation - HORIZON) < 1e-6)
    assert.ok(up.rising && up.azimuth > 0 && up.azimuth < Math.PI, `${up.azimuth}`)
    assert.ok(!down.rising && down.azimuth > Math.PI && down.azimuth < 2 * Math.PI, `${down.azimuth}`)
    return set - rise
  })
  const longest = lengths.indexOf(Math.max(...lengths)),
    shortest = lengths.indexOf(Math.min(...lengths))
  assert.equal(month(year[longest]), 6)
  assert.equal(month(year[shortest]), 12)
  // Days get longer from the shortest to the longest and shorter after it, with no jumps.
  for (let i = 1; i < 365; i++) {
    const growing = i <= longest || i > shortest
    assert.equal(lengths[i] > lengths[i - 1], growing, `day ${i}`)
    assert.ok(Math.abs(lengths[i] - lengths[i - 1]) < 4 * MIN)
  }
})

test('sunrise and sunset agree with the sunrise equation', () => {
  // A second way to the same answer: the angle the sky turns through between sunrise and midday,
  // from the latitude and how far north the sun is that day.
  const north = NORTH * DEG
  for (const [y, m, d] of DATES) {
    const { noon, rise, set } = sunTimes(midday(y, m, d)),
      sunNorth = sunAt(noon).elevation - (Math.PI / 2 - north),
      turn = Math.acos(
        (Math.sin(HORIZON) - Math.sin(north) * Math.sin(sunNorth)) / (Math.cos(north) * Math.cos(sunNorth)),
      ),
      // The sky turns once in a day, near enough.
      half = (turn / (2 * Math.PI)) * 24 * HOUR
    // The sun moves north or south a little during the day, most at the equinoxes, so allow two minutes.
    assert.ok(Math.abs(noon - rise - half) < 2 * MIN, `${y}-${m}-${d} rise ${(noon - rise - half) / MIN}`)
    assert.ok(Math.abs(set - noon - half) < 2 * MIN, `${y}-${m}-${d} set ${(set - noon - half) / MIN}`)
  }
  // On the equinoxes the sun is over the equator, so it rises due east and sets due west, within a degree or two.
  for (const [y, m, d] of [DATES[1], DATES[3]]) {
    const { rise, set } = sunTimes(midday(y, m, d))
    assert.ok(Math.abs(sunAt(rise).azimuth / DEG - 90) < 2)
    assert.ok(Math.abs(sunAt(set).azimuth / DEG - 270) < 2)
  }
})

test('twilight starts before sunrise and ends after sunset', () => {
  for (const [y, m, d] of DATES) {
    const sun = sunTimes(midday(y, m, d)),
      twilight = sunTimes(midday(y, m, d), TWILIGHT)
    assert.equal(sun.noon, twilight.noon)
    for (const gap of [sun.rise - twilight.rise, twilight.set - sun.set])
      assert.ok(gap > 25 * MIN && gap < 50 * MIN, `${y}-${m}-${d} ${gap / MIN}`)
  }
})

test('a day goes night, dawn, day, sunset, dusk and night again', () => {
  for (const [y, m, d] of DATES) {
    const { noon, rise, set } = sunTimes(midday(y, m, d)),
      dusk = sunTimes(midday(y, m, d), TWILIGHT),
      seen = [],
      began = {}
    let before = null
    for (let ms = noon - 12 * HOUR; ms <= noon + 12 * HOUR; ms += MIN) {
      const now = daylightAt(ms)
      if (now.phase !== seen.at(-1)) {
        seen.push(now.phase)
        began[`${now.phase}${seen.length}`] = ms
      }
      assert.equal(now.night, now.phase === 'night')
      assert.ok(now.light >= 0 && now.light <= 1 && now.glow >= 0 && now.glow <= 1)
      if (now.night) assert.equal(now.light, 0)
      // Lighter all morning and darker all afternoon.
      if (before !== null) assert.ok(ms < noon ? now.light >= before : now.light <= before)
      before = now.light
    }
    assert.deepEqual(seen, ['night', 'dawn', 'day', 'sunset', 'dusk', 'night'], `${y}-${m}-${d}`)
    // Each part starts when it should, to the minute this looks at.
    assert.ok(Math.abs(began.dawn2 - dusk.rise) <= MIN)
    assert.ok(Math.abs(began.dusk5 - set) <= MIN)
    assert.ok(Math.abs(began.night6 - dusk.set) <= MIN)
    assert.ok(began.day3 > rise && began.sunset4 < set)
    assert.equal(daylightAt(noon).light, 1)
    assert.equal(daylightAt(noon).phase, 'day')
  }
})

test('the parts of the day, from how high the sun is', () => {
  assert.equal(phaseOf(-20 * DEG, true), 'night')
  assert.equal(phaseOf(-20 * DEG, false), 'night')
  assert.equal(phaseOf(-3 * DEG, true), 'dawn')
  assert.equal(phaseOf(3 * DEG, true), 'dawn')
  assert.equal(phaseOf(HIGH, true), 'day')
  assert.equal(phaseOf(40 * DEG, false), 'day')
  assert.equal(phaseOf(3 * DEG, false), 'sunset')
  assert.equal(phaseOf(-3 * DEG, false), 'dusk')
  assert.equal(lightOf(TWILIGHT), 0)
  assert.equal(lightOf(10 * DEG), 1)
  assert.ok(lightOf(HORIZON) > 0.1 && lightOf(HORIZON) < 0.5)
  // Reddest as the sun sets, and not at all by day or at night.
  assert.ok(glowOf(HORIZON) > 0.9)
  assert.equal(glowOf(20 * DEG), 0)
  assert.equal(glowOf(-20 * DEG), 0)
})

test('the cars turn their lights on by the same sun', () => {
  for (const [y, m, d] of DATES) {
    const { noon } = sunTimes(midday(y, m, d))
    for (let ms = noon - 12 * HOUR; ms <= noon + 12 * HOUR; ms += 7 * MIN) {
      const now = daylightAt(ms)
      assert.equal(darkness(ms), darkOf(now.elevation))
      if (now.night) assert.equal(darkness(ms), 1)
      if (now.phase === 'day') assert.equal(darkness(ms), 0)
    }
  }
})

test('the sun follows the clock on the time bar', () => {
  // The clock is minutes on a Vancouver wall clock, and momentOf turns it back into a moment.
  const now = midday(2027, 1, 6),
    t = vancouver(now)
  assert.equal(momentOf(t, now), now)
  assert.equal(daylightAt(momentOf(t, now)).phase, 'day')
  // Skip ahead twelve hours, and it is the middle of the night.
  const later = daylightAt(momentOf(t + 720, now))
  assert.equal(later.phase, 'night')
  assert.equal(later.night, true)
  assert.equal(later.light, 0)
  // One in the morning on the clock is night in every month, and one in the afternoon is day.
  for (let m = 1; m <= 12; m++) {
    const near = midday(2027, m, 15)
    assert.equal(daylightAt(momentOf(localTime(2027, m, 15, 1), near)).phase, 'night', `month ${m}`)
    assert.equal(daylightAt(momentOf(localTime(2027, m, 15, 13), near)).phase, 'day', `month ${m}`)
  }
})

test('skipping across a change to or from summer time lands on the right moment', () => {
  // The clocks went forward in Vancouver on 14 March 2021 and back on 7 November 2021.
  for (const [from, to] of [
    [Date.UTC(2021, 2, 13, 20), localTime(2021, 3, 14, 12)],
    [Date.UTC(2021, 10, 6, 19), localTime(2021, 11, 7, 12)],
  ]) {
    const ms = momentOf(to, from)
    assert.equal(vancouver(ms), to)
    // Only counting minutes on the clock would be an hour out.
    assert.equal(Math.abs(ms - (from + (to - vancouver(from)) * MIN)), HOUR)
  }
})

/* ---------- What is drawn ---------- */
// Nothing here can draw, so this only reads the numbers daylight.js hands to the lights, the haze, the sky and the lamps.
// The world of someone who has turned Real daylight on in Settings, unless `kept` says what their browser remembers.
function world(t, now, kept = { 'rewind-daylight': true }) {
  const scene = new THREE.Scene(),
    sun = new THREE.DirectionalLight(0xffedd2, 4.1),
    bounce = new THREE.HemisphereLight(0xe6ecf2, 0x9a8c74, 0.8)
  scene.fog = new THREE.FogExp2(0xb4c5d3, 0.00017)
  scene.environmentIntensity = 1.25
  scene.add(sun, sun.target, bounce)
  t.mock.method(Date, 'now', () => now)
  const game = {
    ...{ THREE, scene, settings: [], me: { pos: new THREE.Vector3() } },
    store: { get: (k, d) => kept[k] ?? d, set: (k, v) => (kept[k] = v) },
    uniforms: { uSun: { value: new THREE.Vector3(-0.6, 0.6, 0.5).normalize() } },
    clock: { t: vancouver(now), ahead: 0 },
  }
  const mod = daylight(game)
  return {
    ...{ game, scene, sun, bounce, kept, mod },
    // Skip ahead on the time bar, then let the light settle.
    skip(minutes) {
      game.clock.t += minutes
      game.clock.ahead += minutes
      for (let i = 0; i < 900; i++) mod.update(1 / 60)
    },
    numbers: () => [
      sun.intensity,
      sun.color.getHex(),
      ...[bounce.intensity, bounce.color.getHex(), bounce.groundColor.getHex()],
      ...[scene.environmentIntensity, scene.fog.color.getHex(), lampGlass.emissiveIntensity],
      ...skyLook.tint.value.toArray(),
      ...skyLook.low.value.toArray(),
    ],
  }
}
const BY_DAY = [4.1, 0xffedd2, 0.8, 0xe6ecf2, 0x9a8c74, 1.25, 0xb4c5d3, 0.12, 1, 1, 1, 0, 0, 0]

test('by day everything is lit as it always was, and at night it is dark with the lamps on', t => {
  const w = world(t, midday(2027, 1, 6))
  w.skip(0)
  const shared = w.game.daylight
  assert.equal(shared.phase, 'day')
  assert.deepEqual(w.numbers(), BY_DAY)

  // Twelve hours on.
  w.skip(720)
  assert.equal(w.game.daylight, shared)
  assert.equal(shared.phase, 'night')
  assert.equal(shared.night, true)
  const [sun, , bounce, , , around, , lamp, ...sky] = w.numbers()
  assert.ok(sun < 0.1 * 4.1 && around < 0.2 * 1.25 && lamp > 1)
  for (const v of sky.slice(0, 3)) assert.ok(v > 0 && v < 0.2)
  // Dark, but never black: there is still light to walk by.
  assert.ok(sun > 0 && bounce > 0.2 * 0.8 && around > 0)
  assert.ok(w.scene.fog.color.getHex() !== 0)

  // Indoors the lights are on.
  w.game.indoors = () => ({})
  w.skip(0)
  assert.ok(w.bounce.intensity > 0.6 * 0.8 && w.scene.environmentIntensity > 0.6 * 1.25)
  w.game.indoors = () => null

  // And back round to the same daylight.
  w.skip(720)
  assert.equal(shared.phase, 'day')
  w.numbers().forEach((v, i) => assert.ok(Math.abs(v - BY_DAY[i]) < (BY_DAY[i] > 255 ? 1 : 1e-3), `${i}: ${v}`))
})

test('sunset is red, and Real daylight can be turned off', t => {
  const now = midday(2027, 6, 21),
    w = world(t, now)
  w.skip((sunTimes(now).set - now) / MIN - 10)
  assert.equal(w.game.daylight.phase, 'sunset')
  const [r, g, b] = skyLook.tint.value.toArray()
  assert.ok(r > g && g > b)
  assert.ok(skyLook.low.value.r > skyLook.low.value.b)
  assert.ok(w.sun.color.r > w.sun.color.b)

  const [setting] = w.game.settings
  assert.equal(setting.name, 'Real daylight')
  assert.equal(setting.on(), true)
  w.skip(300)
  assert.equal(w.game.daylight.night, true)
  setting.set(false)
  w.skip(0)
  assert.equal(setting.on(), false)
  assert.equal(w.kept['rewind-daylight'], false)
  assert.deepEqual(
    [w.game.daylight.phase, w.game.daylight.night, w.game.daylight.light, w.game.daylight.real],
    ['day', false, 1, false],
  )
  w.numbers().forEach((v, i) => assert.ok(Math.abs(v - BY_DAY[i]) < (BY_DAY[i] > 255 ? 1 : 1e-3), `${i}: ${v}`))
  // It stays off the next time the game is opened.
  const again = world(t, now, { 'rewind-daylight': false })
  assert.equal(again.game.daylight.real, false)
})

test('Real daylight starts off: a first visit at night is lit like the afternoon, until you turn it on', t => {
  const night = midday(2027, 1, 6) + 11 * 60 * MIN,
    w = world(t, night, {})
  w.skip(0)
  const [setting] = w.game.settings
  assert.equal(setting.on(), false)
  assert.deepEqual(
    [w.game.daylight.phase, w.game.daylight.night, w.game.daylight.light, w.game.daylight.real],
    ['day', false, 1, false],
  )
  w.numbers().forEach((v, i) => assert.ok(Math.abs(v - BY_DAY[i]) < (BY_DAY[i] > 255 ? 1 : 1e-3), `${i}: ${v}`))
  assert.deepEqual(w.kept, {}, 'nothing is saved until they choose')
  // Raccoons and coyotes keep to the real night all the same, as the car lights do.
  assert.equal(isNight(w.game), true)
  assert.equal(isNight(world(t, midday(2027, 1, 6), {}).game), false)

  setting.set(true)
  w.skip(0)
  assert.equal(w.kept['rewind-daylight'], true)
  assert.deepEqual([w.game.daylight.night, w.game.daylight.real], [true, true])
  // It stays on the next time the game is opened.
  const again = world(t, night, { 'rewind-daylight': true })
  again.skip(0)
  assert.equal(again.game.daylight.night, true)
})

test('sunrise, sunset and twilight match the times the US Naval Observatory publishes', () => {
  // Read on 2026-12-28 from https://aa.usno.navy.mil/api/rstt/oneday for 49.2655, -123.2525, in Pacific Standard Time all
  // year (tz=-8), to the minute: first light, sunrise, midday, sunset, last light.
  for (const [y, m, d, ...times] of [
    [2027, 1, 5, '07:31', '08:08', '12:18', '16:30', '17:07'],
    [2027, 3, 20, '05:44', '06:16', '12:20', '18:26', '18:58'],
    [2027, 6, 21, '03:24', '04:07', '12:15', '20:22', '21:06'],
    [2027, 9, 23, '05:29', '06:01', '12:05', '18:09', '18:41'],
    [2027, 12, 21, '07:28', '08:05', '12:11', '16:17', '16:54'],
  ]) {
    const sun = sunTimes(midday(y, m, d)),
      twilight = sunTimes(midday(y, m, d), TWILIGHT)
    ;[twilight.rise, sun.rise, sun.noon, sun.set, twilight.set].forEach((ms, i) => {
      const [h, min] = times[i].split(':').map(Number),
        off = (ms - Date.UTC(y, m - 1, d, h + 8, min)) / MIN
      assert.ok(Math.abs(off) <= 1, `${y}-${m}-${d} ${times[i]}: ${off} minutes out`)
    })
  }
})

test('the time of day and the weather multiply, and neither undoes the other', () => {
  const clear = { sun: 1, sky: 1 },
    grey = { sun: 0.2, sky: 0.8 },
    NOON = 40 * DEG
  assert.deepEqual(mixLight(NOON, clear), { day: 1, glow: 0, sun: 1, leaf: 1, sky: 1, lit: 1, bounce: 1, around: 1 })
  for (const at of [NOON, 2 * DEG, -3 * DEG, -20 * DEG]) {
    const [a, b] = [mixLight(at, clear), mixLight(at, grey)]
    for (const k of ['sun', 'leaf', 'glow']) assert.ok(Math.abs(b[k] - a[k] * 0.2) < 1e-12, k)
    for (const k of ['sky', 'bounce', 'around']) assert.ok(Math.abs(b[k] - a[k] * 0.8) < 1e-12, k)
    assert.equal(a.day, b.day, 'the lamps go by the hour')
  }
  assert.equal(mixLight(-20 * DEG, clear).leaf, 0, 'no sun shines through the leaves at night')
  assert.equal(mixLight(NOON, grey, 1).around, 1, 'the weather stays out of buildings')
})

test('daylight.js draws what the weather lets through, on top of the hour', t => {
  t.after(() => Object.assign(clouds, { sun: 1, sky: 1 }))
  const w = world(t, midday(2027, 1, 6))
  w.skip(0)
  assert.equal(w.sun.intensity, 4.1)
  assert.equal(leafGlow.value, 1)
  Object.assign(clouds, { sun: 0.25, sky: 0.9 })
  w.skip(0)
  assert.ok(Math.abs(w.sun.intensity - 4.1 * 0.25) < 1e-9)
  assert.ok(Math.abs(skyLook.tint.value.r - 0.9) < 1e-9 && Math.abs(leafGlow.value - 0.25) < 1e-9)
  w.skip(720)
  assert.ok(w.sun.intensity < 4.1 * 0.25 * 0.1 && leafGlow.value === 0)
  // The weather still counts with Real daylight off.
  w.game.settings[0].set(false)
  w.skip(0)
  assert.ok(Math.abs(w.sun.intensity - 4.1 * 0.25) < 0.01)
  Object.assign(clouds, { sun: 1, sky: 1 })
  w.skip(0)
  assert.ok(Math.abs(w.sun.intensity - 4.1) < 0.01)
})
