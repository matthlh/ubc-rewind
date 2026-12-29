// What the raccoon and the coyote do after dark: when one turns up near you, where it walks, how it keeps away from people
// and when it leaves. They never come at anyone. No drawing here. See night-animals.js
// What is real about them and what is guessed is in docs/BUILDING.md. Every number in this file is a guess, made for feel.
import { room } from '../art/quiet.js'
import { vancouver } from '../crowd/crowd-plan.js'
import { clamp, TAU, wrap } from '../engine/maths.js'
import { darkness } from '../travel/cars-logic.js'
import { facing, STARTLE } from './squirrel-logic.js'

// amble and hurry are m/s. Players walk at 3.9 and run at 10.8 (pace.js), far quicker than real people, so these are quick too.
// shy: someone this close, in metres, and it moves off. bolt: this close, and it leaves for good.
// rest: seconds it stands between walks. trip: metres it walks at a time.
export const KINDS = {
  raccoon: { amble: 1.1, hurry: 5.2, shy: 6, bolt: 2.6, rest: [3, 9], trip: [3, 9] },
  coyote: { amble: 3.2, hurry: 11.5, shy: 16, bolt: 8, rest: [2, 6], trip: [8, 22] },
}
// Where one turns up: this far from you, in metres. first and again: seconds of night, outdoors, before one does.
export const SPAWN = { near: 26, far: 44, tries: 12, first: [20, 70], again: [45, 150] }
export const FAR = 75, // metres from you at which it is forgotten
  CLEAR = 6, // metres they keep outside every quiet place in art/quiet.js
  ROAM = 58, // metres from you it will wander, so it stays where you might see it
  COYOTE = 0.35, // how often the one that turns up is a coyote. Never two coyotes at once
  STAY = [70, 160], // seconds one stays about before it goes of its own accord
  BOTHERED = 9 // seconds of moving off from people, all told, before it has had enough and leaves
// The sun this far below the horizon is night: 1 is where darkness() in cars-logic.js stops, about 3.4 degrees down.
export const DARK = 1
const GOING = { after: 2.5, clear: 30 }, // leaving: it is gone from sight after this long, or once this far from everyone
  APPEAR = 1.5, // seconds to fade in, and out
  VANISH = 1.2,
  LOOK = 0.6, // metres ahead it checks the ground
  FAN = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.5, -1.5] // ways round something, all less than a quarter turn

// Is it night? With Real daylight on, day and night (game.daylight) says so, so they come when the screen goes dark. With
// it off the screen is always an afternoon, and they keep to the real night all the same: this asks the same sun the car
// lights follow, on the game's own clock, which players can move ahead. This is the one place to change.
export function isNight(game, ms = Date.now()) {
  const sky = game?.daylight
  if (sky && sky.real !== false && typeof sky.night === 'boolean') return sky.night
  const t = game?.clock?.t
  return darkness(typeof t === 'number' ? ms + (t - vancouver(ms)) * 6e4 : ms) >= DARK
}
// May an animal be here? Never in or near the quiet places round Indigenous works.
export const allowed = (x, z) => room(x, z) > CLEAR

// Which of its methods runs in each mode.
const DOING = { rest: 'resting', roam: 'roaming', away: 'backingOff', leave: 'leaving' }
const blank = () => ({
  ...{ out: false, kind: 'raccoon', x: 0, z: 0, yaw: 0, way: 0, speed: 0, mode: 'rest', t: 0, wait: 0 },
  ...{ age: 0, stay: 0, seen: 0, bother: 0, gx: 0, gz: 0 },
})

export class NightAnimals {
  // open(x, z): ground an animal can stand on: outdoors, dry, on the map and with nothing in the way.
  // most: how many there can be at once, 2 at the very most.
  constructor({ open, random = Math.random, most = 2 }) {
    this.open = (x, z) => allowed(x, z) && open(x, z)
    this.random = random
    this.most = most
    this.wait = this.between(SPAWN.first)
    this.pool = [blank(), blank()] // made once, and used again
  }
  between([a, b]) {
    return a + this.random() * (b - a)
  }
  get count() {
    let n = 0
    for (const a of this.pool) if (a.out) n++
    return n
  }
  // people: everyone near, [{ x, z, speed }], you first. night: see isNight. indoors: you are inside a building.
  step(dt, night, indoors, people) {
    if (!(dt > 0)) return
    for (const a of this.pool) if (a.out) this.live(a, dt, night, people)
    // Only the dark, with you outdoors, counts towards the next one.
    if (!night || indoors || !people.length || this.count >= Math.min(this.most, this.pool.length)) return
    if ((this.wait -= dt) > 0) return
    this.wait = this.arrive(people) ? this.between(SPAWN.again) : 5
  }
  choose() {
    for (const a of this.pool) if (a.out && a.kind === 'coyote') return 'raccoon'
    return this.random() < COYOTE ? 'coyote' : 'raccoon'
  }
  // One turns up, somewhere out of everyone's way. Gives it, or null if no spot was found this time.
  arrive(people, kind = this.choose()) {
    const you = people[0]
    let a = null
    for (const b of this.pool) if (!b.out) a ??= b
    if (!a || !you) return null
    for (let i = 0; i < SPAWN.tries; i++) {
      const turn = this.random() * TAU,
        d = SPAWN.near + this.random() * (SPAWN.far - SPAWN.near),
        x = you.x + Math.sin(turn) * d,
        z = you.z + Math.cos(turn) * d
      if (!this.open(x, z) || this.least(x, z, people) < SPAWN.near - 0.01) continue
      a.out = true
      a.kind = kind
      a.x = x
      a.z = z
      // Side on to you, as if it were passing.
      a.way = turn + (this.random() < 0.5 ? 1.4 : -1.4)
      a.yaw = facing(Math.sin(a.way), Math.cos(a.way))
      a.speed = a.age = a.seen = a.bother = 0
      a.stay = this.between(STAY)
      this.go(a, 'rest', 1 + this.random() * 2)
      return a
    }
    return null
  }
  go(a, mode, wait = Infinity) {
    a.mode = mode
    a.t = 0
    a.wait = wait
  }
  drop(a) {
    a.out = false
    a.seen = a.speed = 0
    this.wait = Math.max(this.wait, this.between(SPAWN.again))
  }
  // Metres from here to the nearest person.
  least(x, z, people) {
    let least = Infinity
    for (const p of people) least = Math.min(least, Math.hypot(p.x - x, p.z - z))
    return least
  }
  live(a, dt, night, people) {
    const k = KINDS[a.kind],
      you = people[0]
    if (!you || Math.hypot(you.x - a.x, you.z - a.z) > FAR) return this.drop(a)
    a.t += dt
    a.age += dt
    a.speed = 0
    let close = you,
      least = Infinity,
      rushed = false
    for (const p of people) {
      const d = Math.hypot(p.x - a.x, p.z - a.z)
      if (d < least) {
        least = d
        close = p
      }
      if (d < k.shy && p.speed > STARTLE.pace) rushed = true
    }
    if (a.mode !== 'leave') {
      // Daylight, time to go, someone too close or running, or followed about for too long: it leaves.
      // Someone near: it moves off and waits.
      if (!night || a.age > a.stay || least < k.bolt || rushed || a.bother > BOTHERED) this.go(a, 'leave')
      else if (a.mode !== 'away' && least < k.shy) this.go(a, 'away')
    }
    this[DOING[a.mode]](a, dt, k, close, least, people)
    const going = a.mode === 'leave' && (a.t > GOING.after || least > GOING.clear)
    a.seen = clamp(a.seen + (going ? -dt / VANISH : dt / APPEAR))
    if (going && a.seen === 0) this.drop(a)
  }
  /* What it does in each mode. close: whoever is closest, least metres away. */
  resting(a, dt, k, close, least, people) {
    // A coyote keeps an eye on whoever is about. Turning to look is all it does.
    if (a.kind === 'coyote' && least < 45) this.turn(a, Math.atan2(close.x - a.x, close.z - a.z), dt, 3)
    if (a.t <= a.wait) return
    if (this.pick(a, k, people)) this.go(a, 'roam')
    else this.go(a, 'rest', this.between(k.rest))
  }
  roaming(a, dt, k, close, least, people) {
    const left = Math.hypot(a.gx - a.x, a.gz - a.z)
    if (left < 0.3 || a.t > 25 || !this.walk(a, Math.atan2(a.gx - a.x, a.gz - a.z), k.amble, dt, people, k))
      this.go(a, 'rest', this.between(k.rest))
  }
  backingOff(a, dt, k, close, least, people) {
    if (least > k.shy * 1.3) return this.go(a, 'rest', this.between(k.rest))
    a.bother += dt
    this.walk(a, this.awayFrom(a, close, least), k.amble * 1.5, dt, people, k)
  }
  leaving(a, dt, k, close, least, people) {
    this.walk(a, this.awayFrom(a, close, least), k.hurry, dt, people, k)
  }
  // The way that leads straight away from someone.
  awayFrom(a, someone, d) {
    return d > 0.01 ? Math.atan2(a.x - someone.x, a.z - someone.z) : a.way
  }
  turn(a, way, dt, quick) {
    a.way += wrap(way - a.way) * (1 - Math.exp(-dt * quick))
    a.yaw = facing(Math.sin(a.way), Math.cos(a.way))
  }
  // Somewhere to walk to next, well away from everybody.
  pick(a, k, people) {
    for (let i = 0; i < 8; i++) {
      const turn = this.random() * TAU,
        d = this.between(k.trip),
        x = a.x + Math.sin(turn) * d,
        z = a.z + Math.cos(turn) * d
      if (!this.open(x, z) || this.least(x, z, people) < k.shy * 1.25) continue
      if (Math.hypot(people[0].x - x, people[0].z - z) > ROAM) continue
      a.gx = x
      a.gz = z
      return true
    }
    return false
  }
  // One step that way, round anything in the way. It never takes a step that brings it nearer to somebody who is close:
  // with nowhere to go, it stays where it is. Gives whether it moved.
  walk(a, way, pace, dt, people, k) {
    const step = pace * dt,
      ahead = Math.max(LOOK, step)
    for (const bend of FAN) {
      const dx = Math.sin(way + bend),
        dz = Math.cos(way + bend),
        x = a.x + dx * step,
        z = a.z + dz * step
      if (!this.open(a.x + dx * ahead, a.z + dz * ahead) || this.nearer(a, x, z, people, k.shy)) continue
      if (ahead > step && !this.open(x, z)) continue
      a.x = x
      a.z = z
      this.turn(a, way + bend, dt, 8)
      a.speed = pace
      return true
    }
    return false
  }
  // Would standing there be closer to anyone who is within reach of it now?
  nearer(a, x, z, people, reach) {
    for (const p of people) {
      const was = Math.hypot(p.x - a.x, p.z - a.z)
      if (was < reach && Math.hypot(p.x - x, p.z - z) < was) return true
    }
    return false
  }
}
