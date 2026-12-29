// The sky and the light follow the real sun over campus: daylight by day, red as it sets, dark at night with the lamps lit.
// The sums are in daylight-logic.js. The time is game.clock's, so skipping ahead on the time bar moves the sun too.
//
// The sky is a photo of an afternoon, and the far shadows are a picture taken once from where the sun is in it. So the sun
// stays where the photo has it, and only how bright and what colour everything is follows the real one: the sky photo is
// tinted, the sun, the light from the sky and the haze are dimmed and coloured, and the lamps glow. That costs a few numbers
// a frame, the same at every graphics level and on phones. Nothing new is drawn, and nothing is made while you play.
import { lerp, smooth } from '../engine/maths.js'
import { daylightAt, glowOf, HORIZON, lightOf, momentOf, TWILIGHT } from './daylight-logic.js'
import { skyLook } from './sky.js'
import { lampGlass } from './street.js'

const SAVED = 'rewind-daylight'
// Real daylight is on until someone turns it off in Settings.
const ON_AT_FIRST = true
// The sun is worked out twice a second. It moves a degree in four minutes.
const EVERY = 0.5
// With real daylight off it is always this afternoon: the sun well up, in radians.
const AFTERNOON = 0.7
// Each is how much is left at night, where 1 is the day. All set without seeing them drawn: see docs/BUILDING.md.
const NIGHT = { sky: [0.035, 0.05, 0.1], sun: 0.05, bounce: 0.3, around: 0.07 },
  LAMP = 2.4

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
  }
  const moon = new THREE.Color(0.55, 0.66, 1),
    red = new THREE.Color(1, 0.5, 0.26),
    blue = new THREE.Color(0.42, 0.52, 0.78),
    dark = new THREE.Color(0.2, 0.22, 0.27)
  const tint = skyLook.tint.value,
    low = skyLook.low.value

  let real = store.get(SAVED, ON_AT_FIRST) !== false,
    wait = 0,
    ahead = 0,
    // What is drawn: how high the sun counts as being, and how far indoors you are. Both glide, so nothing jumps.
    shown = NaN,
    inside = 0,
    under = 0,
    drawnSun = NaN,
    drawnInside = NaN
  // What every other feature reads. The same object all along, filled in again as the sun moves.
  const light = (game.daylight = { elevation: 0, azimuth: 0, phase: 'day', night: false, light: 1, glow: 0, real })

  function look() {
    const now = Date.now(),
      t = game.clock?.t
    light.real = real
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

  function draw() {
    const l = Math.sqrt(lightOf(shown)),
      g = glowOf(shown),
      direct = smooth(HORIZON, 0.175, shown),
      // Indoors the lights are on, whatever the hour.
      lit = Math.max(l, inside * 0.8)
    tint.setRGB(
      lerp(NIGHT.sky[0], 1, l) * lerp(1, 1.06, g),
      lerp(NIGHT.sky[1], 1, l) * lerp(1, 0.8, g),
      lerp(NIGHT.sky[2], 1, l) * lerp(1, 0.64, g),
    )
    low.setRGB(0.5 * g * l, 0.2 * g * l, 0.07 * g * l)
    if (day.haze) scene.fog.color.copy(day.haze).multiply(tint)
    if (sun) {
      sun.intensity = day.sun * lerp(NIGHT.sun, 1, direct)
      // Red as it sets, then the cold little light of a night sky.
      sun.color
        .copy(day.sunColour)
        .lerp(red, g * 0.8)
        .lerp(moon, 1 - smooth(TWILIGHT, HORIZON, shown))
    }
    if (bounce) {
      bounce.intensity = day.bounce * lerp(NIGHT.bounce, 1, lit)
      bounce.color.copy(blue).lerp(day.above, lit)
      bounce.groundColor.copy(dark).lerp(day.below, lit)
    }
    scene.environmentIntensity = day.around * lerp(NIGHT.around, 1, lit)
    // The lamps come on as the light goes, and are fully lit by sunset.
    lampGlass.emissiveIntensity = lerp(day.lamp, LAMP, 1 - smooth(0.45, 0.7, l))
  }

  game.settings?.push({
    name: 'Real daylight',
    on: () => real,
    set(on) {
      store.set(SAVED, (real = Boolean(on)))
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
        under = game.indoors?.(me.pos.x, me.pos.z) ? 1 : 0
      }
      const want = real ? light.elevation : AFTERNOON,
        k = 1 - Math.exp(-Math.min(dt, 0.1) * 1.6)
      // The first time there is nothing to glide from.
      shown = shown === shown ? shown + (want - shown) * k : want
      inside += (under - inside) * k
      // Only when something has changed enough to see.
      if (Math.abs(shown - drawnSun) < 5e-5 && Math.abs(inside - drawnInside) < 2e-3) return
      drawnSun = shown
      drawnInside = inside
      draw()
    },
  }
}
