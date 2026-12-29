// Where the sun is over campus, when it rises and sets, and how light it is. No drawing here, so it can be tested without a browser.
// daylight.js draws with it, and the cars use the same sums for their lights.
import { clamp, lerp, smooth, TAU } from '../engine/maths.js'
import { vancouver } from '../crowd/crowd-plan.js'

const RAD = Math.PI / 180
// The middle of campus, in degrees: north, and east (so west is negative).
export const NORTH = 49.2655,
  EAST = -123.2525
// A sunrise or sunset is counted from when the top edge of the sun meets the horizon. Seen through the air, that is when its
// middle is 0.833 degrees below it.
export const HORIZON = -0.833 * RAD
// Civil twilight: with the sun less than 6 degrees down there is still light to see by.
export const TWILIGHT = -6 * RAD
// From here up the sun is high enough to call it day.
export const HIGH = 6 * RAD

// The sun at a moment. ms is a normal timestamp. Fills in and returns `out`: elevation is radians above the horizon, azimuth
// radians clockwise from north (east is a quarter turn), and rising is true from the middle of the night to midday.
// Good to about a hundredth of a degree for the years around now.
export function sunAt(ms, out = {}) {
  const days = ms / 864e5 - 10957.5,
    g = (357.53 + 0.9856 * days) * RAD,
    q = 280.46 + 0.98565 * days,
    l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD,
    tilt = Math.asin(0.3978 * Math.sin(l)),
    right = Math.atan2(0.9175 * Math.sin(l), Math.cos(l)),
    hour = (280.46 + 360.98565 * days + EAST) * RAD - right,
    north = NORTH * RAD,
    up = Math.sin(north) * Math.sin(tilt) + Math.cos(north) * Math.cos(tilt) * Math.cos(hour)
  out.elevation = Math.asin(up)
  const round = Math.atan2(
    -Math.cos(tilt) * Math.sin(hour),
    Math.sin(tilt) * Math.cos(north) - Math.cos(tilt) * Math.sin(north) * Math.cos(hour),
  )
  out.azimuth = (round + TAU) % TAU
  // The hour angle: 0 when the sun is due south, a turn a day. Negative in the morning.
  out.hour = hour - Math.round(hour / TAU) * TAU
  out.rising = out.hour < 0
  return out
}

const spare = {}
const heightAt = ms => sunAt(ms, spare).elevation
// The moment between two others when the sun crosses a height.
function crossing(from, to, height) {
  const up = heightAt(to) > heightAt(from)
  for (let i = 0; i < 40; i++) {
    const mid = (from + to) / 2
    if (heightAt(mid) > height === up) to = mid
    else from = mid
  }
  return (from + to) / 2
}
// Midday, sunrise and sunset for the day around a moment, as timestamps. noon is when the sun is due south, the nearest such
// time to ms, so pass a time in the middle of the day you mean. rise and set are null if the sun does not cross the horizon
// that day, which never happens this far south. `height` is the height that counts, for twilight instead.
export function sunTimes(ms, height = HORIZON) {
  let noon = ms
  for (let i = 0; i < 3; i++) noon -= (sunAt(noon, spare).hour / TAU) * 864e5
  const half = 432e5,
    up = heightAt(noon) > height
  return {
    noon,
    rise: up && heightAt(noon - half) < height ? crossing(noon - half, noon, height) : null,
    set: up && heightAt(noon + half) < height ? crossing(noon, noon + half, height) : null,
  }
}

// What part of the day it is, from how high the sun is and whether it is on its way up.
//   night   the sun is more than 6 degrees down
//   dawn    morning, from first light until the sun is 6 degrees up
//   day
//   sunset  evening, from 6 degrees up until the top of the sun has gone
//   dusk    from then until it is 6 degrees down
export function phaseOf(elevation, rising) {
  if (elevation < TWILIGHT) return 'night'
  if (elevation >= HIGH) return 'day'
  if (rising) return 'dawn'
  return elevation > HORIZON ? 'sunset' : 'dusk'
}
// How light it is: 0 once twilight is over, 1 with the sun 10 degrees up, and an easy curve between.
export const lightOf = elevation => smooth(TWILIGHT, 10 * RAD, elevation)
// How red the low sun makes things, 0 to 1. Most just as it sets, and none from 8 degrees up or 10 down.
export const glowOf = elevation => clamp(1 - Math.abs(elevation + RAD) / (9 * RAD))
// What the cars go by: 0 by day and 1 at night.
export const darkOf = elevation => clamp(0.5 - elevation / 0.12)

// Each is a share of the day's, guessed and set by looking at it. The light off the ground is brighter than by day: with the
// sun gone it is what keeps a path and its buildings in sight away from the lamps.
const NIGHT = { sun: 0.095, bounce: 1.8, around: 0.19 }
// The one place where the time of day, the weather and being indoors meet. clouds is what the weather lets through, from
// light.js, and inside goes from 0 to 1. Fills in and returns `out`, each a share of what it is on a clear afternoon:
//   day     how light it is, with the weather left out     glow    how red the low sun makes things. None through thick cloud
//   sun     the sun itself                                 leaf    the sun shining through leaves, which is none at night
//   sky     the sky photo, the haze and the mountains      bounce, around   the light from the ground and from the sky
export function mixLight(elevation, clouds, inside = 0, out = {}) {
  const l = Math.sqrt(lightOf(elevation)),
    direct = smooth(HORIZON, 0.175, elevation),
    // Indoors the lights are on, whatever the hour and the weather.
    lit = Math.max(l, inside * 0.8),
    through = lerp(clouds.sky, 1, inside)
  out.day = l
  out.glow = glowOf(elevation) * clouds.sun
  out.sun = lerp(NIGHT.sun, 1, direct) * clouds.sun
  out.leaf = direct * clouds.sun
  out.sky = clouds.sky
  out.lit = lit
  out.bounce = lerp(NIGHT.bounce, 1, lit) * through
  out.around = lerp(NIGHT.around, 1, lit) * through
  return out
}

// The same day, at another hour of it. t is minutes on the Vancouver clock.
export const atHour = (t, hour) => Math.floor(t / 1440) * 1440 + hour * 60

// Everything about the light at a moment. Fills in and returns `out`, which is what game.daylight is.
export function daylightAt(ms, out = {}) {
  sunAt(ms, out)
  out.phase = phaseOf(out.elevation, out.rising)
  out.night = out.phase === 'night'
  out.light = lightOf(out.elevation)
  out.glow = glowOf(out.elevation)
  return out
}

// The moment a time on the Vancouver clock stands for. t is minutes on that clock, as game.clock.t is, and near any moment
// within a few months of it. Going through the clock both ways keeps this right across a change to or from summer time.
export function momentOf(t, near) {
  let ms = near + (t - vancouver(near)) * 6e4
  ms += (t - vancouver(ms)) * 6e4
  return ms
}
