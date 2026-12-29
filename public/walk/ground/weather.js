// Live weather: what the sky over campus is really doing right now, as rain, snow, a grey sky and fog.
// weather-logic.js has the rules: where to ask, how to read the answer and how often.
//
// The player's own browser asks the weather service, so that service sees the player's network address, as any site a
// browser opens does. It is only ever asked about campus, never about where the player is. Live weather in Settings turns
// it off, and then nothing is asked at all.
//
// It sets game.weather = { kind, cloud, rain, snow, fog, windKmh, tempC, at, live }. The object stays the same one, so other
// features can keep hold of it. live is false when the weather is not known, or is switched off: then it is a clear day.
// Skipping the clock ahead with N does not change the weather, because nobody knows what it will be then.
//
// It makes the scene's fog thicker, wets the ground, and draws three things of its own: the rain or snow, a lid over the sky
// and a thin grey veil over the picture. It never touches the sun: it says in `clouds` how much gets through, and daylight.js
// does the rest. See light.js.
import { FAR_WALL } from './land.js'
import { clouds, wetGround } from './light.js'
import { peek } from './peek-logic.js'
import {
  CALM,
  CLEAR,
  CREDIT,
  describe,
  ease,
  fall,
  flecks,
  levelFrom,
  lookOf,
  most,
  urlFor,
  WAIT,
  Watch,
  wrap,
} from './weather-logic.js'

const SAVED = 'rewind-weather', // the last answer, and when this browser last asked
  SWITCH = 'rewind-weather-on' // what the player last chose in Settings
// Live weather is on until someone turns it off in Settings.
const ON_AT_FIRST = true
// The block of air round the camera that rain and snow fall through, in metres.
const WIDE = 36,
  TALL = 20
// Metres a second, and how long a streak of rain is. Tuned by guess: none of this has been seen on a screen yet.
const RAIN = { fall: 9, long: 0.55 },
  SNOW = { fall: 1.3, sway: 0.4 }
const DROP = 0xb9c6d2

// A soft round dot, so a snowflake is not a square.
function dot() {
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }),
    ctx = c.getContext('2d'),
    glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 15)
  glow.addColorStop(0, '#fff')
  glow.addColorStop(0.5, '#fffc')
  glow.addColorStop(1, '#fff0')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 32, 32)
  return c
}

export default function make(game) {
  const { THREE, scene, camera, store, el, phone } = game
  // ?dev&weather=rain shows that instead, and asks nobody. See peek-logic.js
  const pretended = peek().weather
  let on = pretended !== null || store.get(SWITCH, ON_AT_FIRST) !== false
  const watch = new Watch(store.get(SAVED, null), Date.now()),
    weather = (game.weather = { ...CLEAR, at: 0, live: false })
  let level = 'low',
    inside = false,
    goal = CALM
  // The weather as it stands, without asking anyone.
  function show() {
    if (!on) Object.assign(weather, CLEAR, { at: 0, live: false })
    else if (pretended) Object.assign(weather, pretended, { at: Date.now(), live: true })
    else Object.assign(weather, watch.now(Date.now()))
    goal = on ? lookOf(weather) : CALM
  }
  // Asks the service, if it is time to. Whatever goes wrong, the game says nothing and carries on with what it has.
  async function ask() {
    const now = Date.now()
    if (!on || pretended || !watch.due(now) || document.visibilityState !== 'visible' || navigator.onLine === false)
      return
    store.set(SAVED, watch.ask(now))
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), WAIT)
    try {
      // Nothing about the player or the page goes with it.
      const answer = await fetch(urlFor(), { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      store.set(SAVED, watch.got(answer.ok ? await answer.json() : null, Date.now()))
    } catch {
      watch.failed()
    }
    clearTimeout(timer)
    show()
  }

  /* ---------- What is drawn ---------- */
  const room = most('high', phone),
    at = new Float32Array(room * 3), // where each drop or flake is, from the camera
    ends = new Float32Array(room * 6) // both ends of each streak of rain
  for (let i = 0; i < room * 3; i++) at[i] = (Math.random() - 0.5) * (i % 3 === 1 ? TALL : WIDE)
  const streaks = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(ends, 3)),
    dots = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3))
  for (const g of [streaks, dots]) g.attributes.position.setUsage(THREE.DynamicDrawUsage)
  const rain = new THREE.LineSegments(
    streaks,
    new THREE.LineBasicMaterial({ color: DROP, transparent: true, opacity: 0.4, depthWrite: false }),
  )
  const flake = new THREE.CanvasTexture(dot())
  const snow = new THREE.Points(
    dots,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: flake, transparent: true, depthWrite: false }),
  )
  // Painted over the sky and the far mountains only: like the sky, it sits on the far wall of the view.
  const lid = new THREE.Mesh(
    new THREE.SphereGeometry(5000, 24, 12),
    new THREE.MeshBasicMaterial({
      ...{ transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false },
    }),
  )
  lid.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>\n${FAR_WALL}`,
    )
  }
  lid.renderOrder = -10
  // A sheet of thin grey over the whole picture, for the flat light under cloud. It is stuck to the screen, so turning quickly
  // never shows its edge.
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({
      ...{ transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false },
    }),
  )
  veil.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\ngl_Position = vec4(position.xy, 0., 1.);',
    )
  }
  veil.renderOrder = 9999
  for (const thing of [rain, snow, lid, veil]) {
    thing.frustumCulled = false
    thing.visible = false
    scene.add(thing)
  }
  // main.js sets how thick the fog is on a clear day. Nothing else changes it.
  const thin = scene.fog?.density

  /* ---------- Settings and the phone ---------- */
  ;(game.settings ??= []).push({
    name: 'Live weather',
    on: () => on,
    set(next) {
      on = !!next
      store.set(SWITCH, on)
      show()
      ask()
    },
  })
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener noreferrer' })
  function report() {
    if (!on) return 'Live weather is switched off in Settings, so campus has a clear day.'
    if (pretended) return `${describe(weather)}, because this page’s address says so.`
    if (!weather.live) return 'The weather could not be fetched, so campus has a clear day for now.'
    const time = new Date(weather.at).toLocaleTimeString('en-CA', {
      ...{ hour: 'numeric', minute: '2-digit', timeZone: 'America/Vancouver' },
    })
    const heat = weather.tempC === null ? '' : `, ${Math.round(weather.tempC)} °C`
    return `${describe(weather)}${heat}, wind ${Math.round(weather.windKmh)} km/h. UBC Vancouver, fetched at ${time}.`
  }
  // The credit Open-Meteo's licence asks for lives here, beside the reading.
  ;(game.apps ??= []).push({
    id: 'weather',
    name: 'Weather',
    icon: 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.2 3.5 3.5 0 0 0 7 18z',
    open: root =>
      root.append(
        el('p', { textContent: report() }),
        el('p', { textContent: 'The game turns the report into its own rain, snow, cloud and fog.' }),
        el('p', {}, link(CREDIT.text, CREDIT.url), ' (', link(CREDIT.licence, CREDIT.licenceUrl), ')'),
      ),
  })

  /* ---------- Every frame ---------- */
  let quick = 9,
    slow = 9,
    time = 0,
    wind = 0,
    haze = 1,
    cover = 0,
    dull = 0,
    lx = camera.position.x,
    ly = camera.position.y,
    lz = camera.position.z
  const falling = { kind: 'rain', hard: 0 }
  show()
  return {
    update(dt) {
      time += dt
      if ((quick += dt) > 0.5) {
        quick = 0
        inside = !!game.indoors?.()
      }
      if ((slow += dt) > 5) {
        slow = 0
        level = levelFrom(store.get('rewind-graphics', 'auto'), store.get('rewind-graphics-auto', null))
        show()
        ask()
      }
      // Weather drifts in and out over a few seconds.
      const k = 1 - Math.exp(-dt * 0.8),
        light = game.daylight?.light ?? 1
      fall(falling, weather, k, inside)
      wind = ease(wind, weather.windKmh, k)
      // Indoors the air is clear. Out of the window the sky stays as grey as it is.
      haze = ease(haze, inside ? 1 : goal.haze, k)
      dull = ease(dull, inside ? 0 : goal.veil, k)
      cover = ease(cover, goal.lid, k)
      clouds.sun = ease(clouds.sun, goal.sun, k)
      clouds.sky = ease(clouds.sky, goal.sky, k)
      // The ground takes longer to get wet, and longer still to dry.
      wetGround.value = ease(wetGround.value, goal.wet, 1 - Math.exp(-dt * (goal.wet > wetGround.value ? 0.3 : 0.1)))
      if (thin) scene.fog.density = thin * haze

      const eye = camera.position
      lid.visible = cover > 0.01
      if (lid.visible) {
        lid.position.copy(eye)
        lid.material.opacity = cover
        if (scene.fog) lid.material.color.copy(scene.fog.color)
      }
      veil.visible = dull > 0.01
      if (veil.visible) {
        // Darker by night, if something has set game.daylight.
        veil.material.color.setRGB(0.3 * light, 0.33 * light, 0.36 * light)
        veil.material.opacity = dull
      }

      const dx = eye.x - lx,
        dy = eye.y - ly,
        dz = eye.z - lz,
        n = Math.min(room, flecks(falling.hard, level, phone)),
        snowing = falling.kind === 'snow'
      lx = eye.x
      ly = eye.y
      lz = eye.z
      rain.visible = n > 0 && !snowing
      snow.visible = n > 0 && snowing
      if (!n) return
      // Nothing lights the drops and flakes, so they dim with the day.
      const seen = 0.2 + 0.8 * light
      if (snowing) snow.material.color.setScalar(seen)
      else rain.material.color.setHex(DROP).multiplyScalar(seen)
      // Each one stays where it is in the world as the camera moves, and comes back in on the far side when it leaves.
      // Rain leans further in more wind, and snow drifts. Which way is a guess: the wind's direction is not asked for.
      if (snowing) {
        const down = SNOW.fall * dt,
          drift = Math.min(3, wind / 12) * dt
        for (let i = 0; i < n; i++) {
          const j = i * 3
          at[j] = wrap(at[j] - dx + drift + Math.sin(time * 1.3 + i) * SNOW.sway * dt, WIDE)
          at[j + 1] = wrap(at[j + 1] - dy - down, TALL)
          at[j + 2] = wrap(at[j + 2] - dz + Math.cos(time * 1.1 + i) * SNOW.sway * dt, WIDE)
        }
        const spots = dots.attributes.position
        spots.clearUpdateRanges()
        spots.addUpdateRange(0, n * 3)
        spots.needsUpdate = true
        dots.setDrawRange(0, n)
        snow.position.copy(eye)
        return
      }
      const down = RAIN.fall * dt,
        lean = Math.min(0.6, wind / 60)
      for (let i = 0; i < n; i++) {
        const j = i * 3,
          e = i * 6,
          x = (at[j] = wrap(at[j] - dx + down * lean, WIDE)),
          y = (at[j + 1] = wrap(at[j + 1] - dy - down, TALL)),
          z = (at[j + 2] = wrap(at[j + 2] - dz, WIDE))
        ends[e] = x
        ends[e + 1] = y
        ends[e + 2] = z
        ends[e + 3] = x - RAIN.long * lean
        ends[e + 4] = y + RAIN.long
        ends[e + 5] = z
      }
      const lines = streaks.attributes.position
      lines.clearUpdateRanges()
      lines.addUpdateRange(0, n * 6)
      lines.needsUpdate = true
      streaks.setDrawRange(0, n * 2)
      rain.position.copy(eye)
    },
  }
}
