// Gulls that take food out of your hands, anywhere outdoors. Only the rules are here: when one takes an interest, how long
// it warns you, what saves your food, the path it flies and how long before another comes. gulls.js draws the bird.
// Whoever holds the food runs the gull that is after it, and tells the others when it comes and how it leaves. That is all
// they need to see the same bird: see FriendsGull.
// Every number below is tuned by guess. None of it is measured from real gulls.
import { room } from '../art/quiet.js'
import { KINDS } from './items-logic.js'
import { isNight } from './night-animals-logic.js'
import { clamp, lerp, TAU } from '../engine/maths.js'

export const FIRST = 20, // seconds food has to be out in the open before a gull can notice it
  KEEN = 60, // seconds after that until one is as likely as it gets
  EVERY = 40, // seconds between looks, on average, once it is. Half that while you stand still
  STILL = 0.5, // m/s: slower than this is standing still
  ARRIVE = 2.5, // seconds it takes to fly in, crying
  WARN = 5, // seconds it then circles over you before it turns in
  DIVE = 1, // seconds from turning in to reaching your hand
  LEAVE = 2.6, // seconds it takes to fly off
  AFTER = { take: 300, miss: 90 }, // seconds before another comes: after it got your food, and after it did not
  MARGIN = 12, // metres outside a quiet area you have to be before one comes, so there is room for its circle
  GAP = 2, // metres the gull itself keeps outside every quiet area, all the way along its path. See clearWay
  START = 45, // metres off where it flies in from
  CLEAR = 4.5 // metres: it comes no closer than this until it turns in

// What a gull wants: anything in KINDS marked food. Today that is the wrap and the coffee cup.
export const isFood = kind => Boolean(KINDS[kind]?.food)

// Gulls sleep at night: the real one over campus, on the clock everyone in a server shares. How bright somebody keeps their
// own screen (game.daylight) has no say, or one friend's gull would sleep while another's stole food.
export const asleep = (game, ms) => isNight({ clock: game?.clock }, ms)

// What you can be doing and still lose your food: standing, walking, sitting on a bench, or a small gesture.
const IDLE = new Set(['', 'sit', 'phone', 'talk', 'wave', 'point', 'shrug', 'clap', 'cheer'])

// Why a gull leaves you alone just now, or '' if it may come. s is what gulls.js sees about you.
export function spared(s) {
  if (!s.started) return 'not started'
  if (!s.food) return 'no food'
  if (s.indoors) return 'indoors'
  if (s.quiet) return 'quiet'
  if (s.night) return 'night'
  if (s.riding) return 'riding'
  if (s.playing) return 'playing'
  if (s.limp || !IDLE.has(s.act ?? '')) return 'busy'
  if (s.menu) return 'menu'
  if (s.low > 0.5) return 'crouched'
  return ''
}

// Can a gull fly straight from one spot to the other without crossing a quiet area (art/quiet.js)? room() says how far it is
// to the nearest one, so nothing closer than that can be in the way, and it can look that far ahead in one go.
export function clearWay(x, z, toX, toZ) {
  const long = Math.hypot(toX - x, toZ - z)
  for (let at = 0; ;) {
    const k = long ? at / long : 0,
      free = room(lerp(x, toX, k), lerp(z, toZ, k))
    if (free < GAP) return false
    if (at >= long) return true
    at = Math.min(long, at + free)
  }
}
// Turns away from the way it would like to go, nearest first.
const TURNS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]

// How a message to the others begins.
const [COMES, TOOK, LEFT] = [0, 1, 2]

const ease = k => k * k * (3 - 2 * k)

// One gull. Call step(dt, you) every frame with
//   you: { x, y, z, speed, spared, hx, hy, hz }   your feet, how fast you move, spared() of you, and where the food is
// It gives back what just happened, or null:
//   'spot'  it has seen your food and is flying in      'dive'  it has turned in
//   'take'  it has your food                            'miss'  you saved it during the dive
//   'left'  you saved it before the dive                'gone'  it is out of sight again
// mode is 'away', 'come', 'circle', 'dive', 'off' (leaving with your food) or 'flee' (leaving without).
export class Gull {
  constructor({ random = Math.random, calm = false } = {}) {
    this.random = random
    this.slow = calm ? 1.5 : 1 // more warning for anyone who asked for less motion
    this.mode = 'away'
    this.t = 0
    this.out = 0 // seconds your food has been out
    this.rest = 0 // seconds until one may come again
    this.x = this.y = this.z = 0
    this.a = 0 // where on its circle it is
    this.from = [0, 0, 0]
    this.to = [0, 0, 0]
  }
  get seen() {
    return this.mode !== 'away'
  }
  // How likely one is to notice in the next second.
  chance(speed) {
    if (this.rest > 0 || this.out < FIRST) return 0
    return (clamp((this.out - FIRST) / KEEN) / EVERY) * (speed < STILL ? 2 : 1)
  }
  step(dt, you) {
    this.rest = Math.max(0, this.rest - dt)
    this.t += dt
    const open = you.spared === ''
    this.out = open ? this.out + dt : Math.max(0, this.out - dt * 2)
    if (this.mode === 'away') return open && this.random() < this.chance(you.speed) * dt ? this.spot(you) : null
    if (this.mode === 'off' || this.mode === 'flee') return this.away()
    const gaveUp = this.mode === 'dive' ? 'miss' : 'left'
    if (!open) return this.leave('flee', gaveUp)
    const { x, y, z } = this,
      what = this[this.mode](you, dt)
    if (clearWay(x, z, this.x, this.z)) return what
    // You moved, and following you would take it over a quiet area. It goes back to where it was and leaves.
    Object.assign(this, { x, y, z })
    return this.leave('flee', gaveUp)
  }
  // Where it is on its circle over you, k of the way through the warning.
  ring(you, k) {
    const r = lerp(9, 6, k)
    this.x = you.x + Math.cos(this.a) * r
    this.y = you.y + lerp(11, 6.5, k)
    this.z = you.z + Math.sin(this.a) * r
  }
  spot(you) {
    // From any side that has a clear way in. With none, it does not come.
    const first = this.random() * TAU
    for (const turn of TURNS) {
      const a = first + turn,
        x = you.x + Math.cos(a - 1.2) * START,
        z = you.z + Math.sin(a - 1.2) * START
      if (!clearWay(x, z, you.x + Math.cos(a) * 9, you.z + Math.sin(a) * 9)) continue
      this.a = a
      this.set(this.from, x, you.y + 24, z)
      this.at(this.from)
      return this.turn('come', 'spot')
    }
    return null
  }
  come(you) {
    const k = Math.min(1, this.t / (ARRIVE * this.slow))
    this.ring(you, 0)
    this.x = lerp(this.from[0], this.x, ease(k))
    this.y = lerp(this.from[1], this.y, ease(k))
    this.z = lerp(this.from[2], this.z, ease(k))
    return k < 1 ? null : this.turn('circle', null)
  }
  circle(you, dt) {
    const k = Math.min(1, this.t / (WARN * this.slow))
    this.a += dt * 1.1
    this.ring(you, k)
    if (k < 1) return null
    this.set(this.from, this.x, this.y, this.z)
    return this.turn('dive', 'dive')
  }
  dive(you) {
    const k = Math.min(1, this.t / (DIVE * this.slow)),
      e = ease(k)
    this.x = lerp(this.from[0], you.hx, e)
    this.y = lerp(this.from[1], you.hy, e) + Math.sin(k * Math.PI) * 0.75
    this.z = lerp(this.from[2], you.hz, e)
    if (k < 1) return null
    // On the way it came in, and up.
    this.rest = AFTER.take
    return this.leave('off', 'take', you.hx - this.from[0], you.hz - this.from[2])
  }
  // Flying off, from wherever it is: with what it took, or with nothing.
  leave(mode, what, dx = this.x - this.from[0], dz = this.z - this.from[2]) {
    const d = Math.hypot(dx, dz) || 1
    if (mode === 'flee') {
      this.rest = Math.max(this.rest, AFTER.miss)
      this.out = 0
    }
    this.set(this.from, this.x, this.y, this.z)
    // Straight up if every way out crosses a quiet area.
    this.set(this.to, this.x, this.y + 22, this.z)
    for (const turn of TURNS) {
      const sin = Math.sin(turn),
        cos = Math.cos(turn),
        x = this.x + ((dx * cos - dz * sin) / d) * 22,
        z = this.z + ((dx * sin + dz * cos) / d) * 22
      if (!clearWay(this.x, this.z, x, z)) continue
      this.set(this.to, x, this.y + 9, z)
      break
    }
    return this.turn(mode, what)
  }
  away() {
    const k = Math.min(1, this.t / LEAVE)
    this.x = lerp(this.from[0], this.to[0], k)
    this.y = lerp(this.from[1], this.to[1], k * k * 0.7 + k * 0.3)
    this.z = lerp(this.from[2], this.to[2], k)
    return k < 1 ? null : this.turn('away', 'gone')
  }
  // What to tell everyone about something that just happened, as up to six numbers, or null.
  news(what) {
    if (what === 'spot') return [COMES, this.a, ...this.from, this.slow]
    if (what === 'take' || what === 'miss' || what === 'left') return [what === 'take' ? TOOK : LEFT, ...this.to]
    return null
  }
  turn(mode, what) {
    this.mode = mode
    this.t = 0
    return what
  }
  set(p, x, y, z) {
    p[0] = x
    p[1] = y
    p[2] = z
  }
  at(p) {
    this.x = p[0]
    this.y = p[1]
    this.z = p[2]
  }
}

/* ---------- Somebody else's ---------- */
// The gull after a friend's food. It flies the same path round them as it does on their screen, and they say how it ends.
export class FriendsGull extends Gull {
  // Returns what happened, as step() does, or null if that makes no sense.
  told([what, ...n]) {
    if (!n.every(Number.isFinite)) return null
    if (what === COMES && n.length === 5 && n[4] >= 1 && n[4] <= 2) {
      this.a = n[0]
      this.slow = n[4]
      this.set(this.from, n[1], n[2], n[3])
      this.at(this.from)
      return this.turn('come', 'spot')
    }
    if ((what !== TOOK && what !== LEFT) || n.length !== 3 || !['come', 'circle', 'dive'].includes(this.mode))
      return null
    this.set(this.from, this.x, this.y, this.z)
    this.set(this.to, ...n)
    if (Math.hypot(n[0] - this.x, n[2] - this.z) > 60) return this.turn('away', 'gone')
    return what === TOOK ? this.turn('off', 'take') : this.turn('flee', 'left')
  }
  step(dt, you) {
    if (!this.seen) return null
    this.t += dt
    if (this.mode === 'off' || this.mode === 'flee') return this.away()
    const { x, y, z } = this,
      what = this[this.mode](you, dt)
    if (clearWay(x, z, this.x, this.z)) return what
    Object.assign(this, { x, y, z })
    return this.leave('flee', 'left')
  }
  // It waits at their hand to hear whether it got the food, but not for long.
  dive(you) {
    const long = DIVE * this.slow
    if (this.t < long) return super.dive(you)
    if (this.t > long + 2) return this.leave('flee', 'left')
    this.x = you.hx
    this.y = you.hy
    this.z = you.hz
    return null
  }
}
