// Live weather over campus: where to ask, how to read the answer, how often to ask, and how much rain or snow to draw.
// weather.js asks and draws. Nothing here touches the page, so tests can run it.
import { isLevel } from '../engine/graphics-logic.js'

// The weather comes from Open-Meteo, which needs no key and no account. Its data are CC BY 4.0, so this credit has to be
// shown beside the reading: weather.js puts both in the Weather app on the phone. See docs/BUILDING.md for the terms.
export const CREDIT = {
  text: 'Weather data by Open-Meteo.com',
  url: 'https://open-meteo.com/',
  licence: 'CC BY 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
}

// Always campus, never where the player is. The same spot cars-logic.js uses for the sun.
export const PLACE = { lat: 49.2655, lng: -123.2525 }
// What is asked for, and so all that is kept from an answer.
export const FIELDS = ['temperature_2m', 'weather_code', 'cloud_cover', 'wind_speed_10m']
export const urlFor = (place = PLACE) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lng}&current=${FIELDS.join(',')}`

export const EVERY = 15 * 60 * 1000 // ms. This browser never asks more often, however many times the game is opened
export const KEEP = 60 * 60 * 1000 // ms. An answer older than this is no longer the weather now
export const WAIT = 8000 // ms to wait for an answer before giving up

// What the game shows when it does not know: a clear day. tempC is null, because no temperature is known.
export const CLEAR = { kind: 'clear', cloud: 0, rain: 0, snow: 0, fog: 0, windKmh: 0, tempC: null }

// weather_code is the World Meteorological Organization's code for the weather now, as Open-Meteo's documentation lists
// them. How hard each one rains or snows here, from 0 to 1, is our own reading of "slight, moderate, heavy".
const RAIN = {
  ...{ 51: 0.15, 53: 0.25, 55: 0.35 }, // drizzle
  ...{ 56: 0.15, 57: 0.35 }, // freezing drizzle
  ...{ 61: 0.35, 63: 0.65, 65: 1 }, // rain
  ...{ 66: 0.35, 67: 1 }, // freezing rain
  ...{ 80: 0.35, 81: 0.65, 82: 1 }, // showers
  ...{ 95: 0.65, 96: 0.8, 99: 1 }, // thunderstorms. No lightning is drawn
}
const SNOW = {
  ...{ 71: 0.35, 73: 0.65, 75: 1 }, // snow
  77: 0.25, // snow grains
  ...{ 85: 0.45, 86: 1 }, // snow showers
}
const FOG = [45, 48]
// How much of the sky codes 0 to 3 cover (clear, mainly clear, partly cloudy, overcast), when the answer has no cloud cover.
const COVER = [0, 0.2, 0.5, 1]

const within = (v, low, high) => (typeof v === 'number' && v >= low && v <= high ? v : null)
const round = v => Math.round(v * 100) / 100

// An answer from the service as { kind, cloud, rain, snow, fog, windKmh, tempC }, or null if it is not one we can trust.
// kind is 'clear', 'cloud', 'fog', 'rain' or 'snow'. cloud, rain, snow and fog go from 0 to 1.
export function read(answer) {
  const now = answer?.current
  if (!now || typeof now !== 'object') return null
  const code = now.weather_code
  if (!Number.isInteger(code) || code < 0 || code > 99) return null
  const rain = RAIN[code] ?? 0,
    snow = SNOW[code] ?? 0,
    fog = FOG.includes(code) ? 1 : 0,
    cover = within(now.cloud_cover, 0, 100)
  // Rain, snow and fog all come with a grey sky, whatever the cover says.
  const cloud =
    rain || snow || fog ? Math.max(0.85, (cover ?? 100) / 100) : cover === null ? (COVER[code] ?? 0) : cover / 100
  const kind = snow ? 'snow' : rain ? 'rain' : fog ? 'fog' : cloud >= 0.5 ? 'cloud' : 'clear'
  return {
    kind,
    cloud: round(cloud),
    rain,
    snow,
    fog,
    windKmh: within(now.wind_speed_10m, 0, 400) ?? 0,
    tempC: within(now.temperature_2m, -80, 60),
  }
}

// A few words for the Weather app.
export function describe(weather) {
  const hard = Math.max(weather.rain, weather.snow),
    how = hard >= 0.9 ? 'Heavy ' : hard <= 0.35 ? 'Light ' : ''
  if (weather.kind === 'snow' || weather.kind === 'rain')
    return (how + weather.kind).replace(/^./, c => c.toUpperCase())
  if (weather.kind === 'fog') return 'Fog'
  if (weather.kind === 'cloud') return weather.cloud >= 0.9 ? 'Overcast' : 'Cloudy'
  return weather.cloud >= 0.15 ? 'Mostly clear' : 'Clear'
}

// When to ask, and what the weather is meanwhile. It asks at most once every EVERY, counting earlier visits and tries that
// failed, and never while an answer is on its way. saved is what save() gave last time, from store.js: it may be anything.
export class Watch {
  constructor(saved, now) {
    const time = v => (Number.isFinite(v) && v > 0 ? Math.min(v, now) : 0) // a time in the future means the clock was changed
    this.asked = time(saved?.asked)
    this.at = time(saved?.at)
    this.weather = read({ current: saved?.current })
    this.current = this.weather ? saved.current : null
    this.busy = false
  }
  due(now) {
    return !this.busy && now - this.asked >= EVERY
  }
  // Call just before asking. All three of these return what to keep in the store.
  ask(now) {
    this.busy = true
    this.asked = now
    return this.save()
  }
  // An answer came, good or bad. A bad one changes nothing, and the last good one stays until it is too old.
  got(answer, now) {
    this.busy = false
    const weather = read(answer)
    if (weather) {
      this.weather = weather
      this.at = now
      this.current = Object.fromEntries(FIELDS.map(f => [f, answer.current[f]]))
    }
    return this.save()
  }
  // No answer: offline, too slow, or the service said no.
  failed() {
    this.busy = false
    return this.save()
  }
  save() {
    return { asked: this.asked, at: this.at, current: this.current }
  }
  // The weather to show: the last answer while it is fresh enough, and a clear day otherwise. live says which. at is when
  // the answer came, in ms, or 0.
  now(now) {
    return this.weather && now - this.at < KEEP
      ? { ...this.weather, at: this.at, live: true }
      : { ...CLEAR, at: 0, live: false }
  }
}

// The level in use, from what graphics.js keeps in the store: the player's choice, or the one Auto found.
export const levelFrom = (choice, found) => (isLevel(choice) ? choice : isLevel(found) ? found : 'low')

// The most raindrops or snowflakes drawn at once, at each graphics level. Phones get half. Tuned by guess, not measured.
export const MOST = { low: 300, medium: 900, high: 1800 }
export const most = (level, phone) => Math.round((MOST[level] ?? MOST.low) * (phone ? 0.5 : 1))
// How many to draw for rain or snow of this strength, from 0 to 1. Even a drizzle shows a few.
export function flecks(strength, level, phone) {
  if (!(strength > 0.02)) return 0
  return Math.round(most(level, phone) * (0.25 + 0.75 * Math.min(1, strength)))
}

// How the weather changes the view. haze multiplies how thick the scene's fog is: 1 leaves it alone. lid is how much of
// the sky is painted over in the fog's colour, and veil how much grey lies over the whole picture, both from 0 to 1.
// sun and sky are how much of the sun, and of the light from the rest of the sky, gets through. wet is how wet the ground is.
// Every number here is a guess, and none has been seen on a screen yet.
export function lookOf(weather) {
  const { cloud, rain, snow, fog } = weather
  return {
    haze: Math.max(1 + cloud * 1.5, 1 + rain * 8, 1 + snow * 14, 1 + fog * 60),
    lid: Math.max(cloud * 0.85, fog),
    veil: Math.max(cloud * 0.14, fog * 0.3),
    sun: (1 - 0.8 * cloud) * (1 - 0.4 * Math.max(rain, snow)) * (1 - 0.5 * fog),
    sky: 1 - 0.1 * cloud - 0.2 * rain,
    wet: rain && Math.min(1, 0.45 + 0.55 * rain),
  }
}
export const CALM = lookOf(CLEAR)

// Glides from v towards goal, and stops there rather than creeping closer for ever.
export const ease = (v, goal, k) => (Math.abs(goal - v) < 1e-3 ? goal : v + (goal - v) * k)

// What is falling round you: { kind: 'rain' or 'snow', hard: 0 to 1 }. When the weather changes from one to the other, or
// stops, what was falling thins out to nothing as itself. Only then does the other start. dry is true under a roof, where it stops at once.
export function fall(falling, weather, k, dry = false) {
  if (dry) falling.hard = 0
  const next = dry ? null : weather.snow > 0 ? 'snow' : weather.rain > 0 ? 'rain' : null
  if (next && falling.hard <= 0.02) falling.kind = next
  falling.hard = ease(falling.hard, next === falling.kind ? Math.max(weather.rain, weather.snow) : 0, k)
  return falling
}

// Weather to look at while working on the game, for ?dev&weather= in the address: one of KINDS, as strong as hard says from
// 0 to 1, in the shape read() gives. Null for anything else. See peek-logic.js
export const KINDS = ['clear', 'cloud', 'rain', 'snow', 'fog']
export function pretend(kind, hard) {
  if (!KINDS.includes(kind)) return null
  if (kind === 'clear') return { ...CLEAR }
  const strong = hard ?? (kind === 'rain' || kind === 'snow' ? 0.65 : 1),
    grey = kind === 'cloud' ? strong : Math.max(0.85, strong)
  return { ...CLEAR, kind, cloud: grey, [kind]: strong, windKmh: 12 }
}

// Where one drop is inside the block of air that follows the camera: v kept between -size / 2 and size / 2.
export const wrap = (v, size) => ((((v + size / 2) % size) + size) % size) - size / 2
