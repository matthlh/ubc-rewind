// The sky and the light follow the real sun over campus: daylight by day, red as it sets, dark at night with the lamps lit.
// The sums are in daylight-logic.js. The time is game.clock's, so skipping ahead on the time bar moves the sun too.
//
// The sky is a photo of an afternoon, and the far shadows are a picture taken once from where the sun is in it. So the sun
// stays where the photo has it, and only how bright and what colour everything is follows the real one: the sky photo is
// tinted, the sun, the light from the sky and the haze are dimmed and coloured, and the lamps and windows light up. That costs
// a few numbers a frame. What the lamps light is worked out in lamps.js. Nothing is made while you play.
import { lerp, smooth } from '../engine/maths.js'
import { vancouver } from '../crowd/crowd-plan.js'
import { atHour, daylightAt, HORIZON, mixLight, momentOf, TWILIGHT } from './daylight-logic.js'
import { setLamps } from './lamps.js'
import { clouds, lampsOn, leafGlow, skyLook } from './light.js'
import { peek } from './peek-logic.js'
import { lampGlass } from './street.js'

const SAVED = 'rewind-bright'
// The sun is worked out twice a second. It moves a degree in four minutes.
const EVERY = 0.5
// With Always bright on it is always this afternoon: the sun well up, in radians.
const AFTERNOON = 0.7
// How much of the sky photo's red, green and blue is left at night. A guess: see docs/BUILDING.md.
const NIGHT_SKY = [0.035, 0.05, 0.1],
  LAMP = 1.05

export default function make(game) {
  const { THREE, scene, store, me, uniforms } = game
  const sun = scene.children.find(o => o.isDirectionalLight),
    bounce = scene.children.find(o => o.isHemisphereLight)
  // What each was by day, to go back to.
  const day = {
    sun: sun?.intensity ?? 0,
    sunColour: sun?.color.clone(),
    bounce: bounce?.intensity ?? 0,
    above: bounce?.color.clone(),
    below: bounce?.groundColor.clone(),
    around: scene.environmentIntensity,
    haze: scene.fog?.color.clone(),
    lamp: lampGlass.emissiveIntensity,
    glass: lampGlass.emissive.clone(),
  }
  const moon = new THREE.Color(0.55, 0.66, 1),
    red = new THREE.Color(1, 0.5, 0.26),
    blue = new THREE.Color(0.42, 0.52, 0.78),
    dark = new THREE.Color(0.2, 0.22, 0.27),
    warm = new THREE.Color(1, 0.52, 0.18)
  const tint = skyLook.tint.value,
    low = skyLook.low.value

  // ?dev&hour=22.5 holds the light at that time of day. See peek-logic.js
  const { hour } = peek()
  let real = hour !== null || store.get(SAVED, false) !== true,
    wait = 0,
    ahead = 0,
    // What is drawn: how high the sun counts as being, and how far indoors you are. Both glide, so nothing jumps.
    shown = NaN,
    inside = 0,
    under = 0,
    drawnSun = NaN,
    drawnInside = NaN,
    drawnClouds = NaN
  // What every other feature reads. The same object all along, filled in again as the sun moves.
  const light = (game.daylight = {
    elevation: 0,
    azimuth: 0,
    phase: 'day',
    night: false,
    light: 1,
    glow: 0,
    real,
    bright: !real,
  })

  function look() {
    const now = Date.now(),
      clock = game.clock?.t,
      t = hour === null ? clock : atHour(clock ?? vancouver(now), hour)
    light.real = real
    light.bright = !real
    if (real) return daylightAt(t === undefined ? now : momentOf(t, now), light)
    // Always the afternoon in the photo.
    const s = uniforms.uSun.value
    light.elevation = Math.asin(Math.max(-1, Math.min(1, s.y)))
    light.azimuth = (Math.atan2(s.x, -s.z) + Math.PI * 2) % (Math.PI * 2)
    light.rising = false
    light.phase = 'day'
    light.night = false
    light.light = 1
    light.glow = 0
    return light
  }

  const mixed = {}
  function draw() {
    const { day: l, glow: g, sun: direct, leaf, sky, lit, bounce: up, around } = mixLight(shown, clouds, inside, mixed)
    tint.setRGB(
      lerp(NIGHT_SKY[0], 1, l) * lerp(1, 1.06, g) * sky,
      lerp(NIGHT_SKY[1], 1, l) * lerp(1, 0.8, g) * sky,
      lerp(NIGHT_SKY[2], 1, l) * lerp(1, 0.64, g) * sky,
    )
    low.setRGB(0.5 * g * l, 0.2 * g * l, 0.07 * g * l)
    leafGlow.value = leaf
    if (day.haze) scene.fog.color.copy(day.haze).multiply(tint)
    if (sun) {
      sun.intensity = day.sun * direct
      // Red as it sets, then the cold little light of a night sky.
      sun.color
        .copy(day.sunColour)
        .lerp(red, g * 0.8)
        .lerp(moon, 1 - smooth(TWILIGHT, HORIZON, shown))
    }
    if (bounce) {
      bounce.intensity = day.bounce * up
      bounce.color.copy(blue).lerp(day.above, lit)
      bounce.groundColor.copy(dark).lerp(day.below, lit)
    }
    scene.environmentIntensity = day.around * around
    // The lamps come on as the light goes, and are fully lit by sunset.
    lampsOn.value = 1 - smooth(0.45, 0.7, l)
    lampGlass.emissiveIntensity = lerp(day.lamp, LAMP, lampsOn.value)
    lampGlass.emissive.copy(day.glass).lerp(warm, lampsOn.value)
    setLamps(lampsOn.value, game.graphics?.level)
  }

  game.settings?.push({
    id: 'bright',
    name: 'Always bright',
    on: () => !real,
    set(on) {
      real = !on
      store.set(SAVED, !real)
      wait = 0
    },
  })

  return {
    update(dt) {
      // Skipping time on the bar moves the sun at once.
      const skipped = game.clock?.ahead ?? 0
      if (skipped !== ahead) {
        ahead = skipped
        wait = 0
      }
      if ((wait -= dt) <= 0) {
        wait = EVERY
        look()
        setLamps(lampsOn.value, game.graphics?.level) // the graphics level can change while you play
        under = game.indoors?.(me.pos.x, me.pos.z) ? 1 : 0
      }
      const want = real ? light.elevation : AFTERNOON,
        k = 1 - Math.exp(-Math.min(dt, 0.1) * 1.6)
      // The first time there is nothing to glide from.
      shown = shown === shown ? shown + (want - shown) * k : want
      inside += (under - inside) * k
      // Only when something has changed enough to see.
      const through = clouds.sun + clouds.sky
      if (
        Math.abs(shown - drawnSun) < 5e-5 &&
        Math.abs(inside - drawnInside) < 2e-3 &&
        Math.abs(through - drawnClouds) < 2e-3
      )
        return
      drawnClouds = through
      drawnSun = shown
      drawnInside = inside
      draw()
    },
  }
}
