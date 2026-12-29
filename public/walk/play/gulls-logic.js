// Gulls that take food out of your hands, anywhere outdoors. Only the rules are here: when one takes an interest, how long
// it warns you, what saves your food, the path it flies and how long before another comes. gulls.js draws the bird.
// Each player has their own gull, as with the squirrel, so nothing here is sent to anyone.
// Every number below is tuned by guess. None of it is measured from real gulls.
import { KINDS } from './items-logic.js'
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
  MARGIN = 12, // metres it stays out from the edge of a quiet area, so it never flies over a work
  CLEAR = 4.5 // metres: it comes no closer than this until it turns in

// What a gull wants: anything in KINDS marked food. Today that is the wrap and the coffee cup.
export const isFood = kind => Boolean(KINDS[kind]?.food)

// Item 24 (day and night) sets game.daylight. Until that is there, gulls are about at any hour. This is the one place to
// change if night should be read from somewhere else.
export const asleep = game => Boolean(game?.daylight?.night)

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
    if (this.mode === 'come') return open ? this.come(you) : this.leave('flee', 'left')
    if (this.mode === 'circle') return open ? this.circle(dt, you) : this.leave('flee', 'left')
    if (this.mode === 'dive') return open ? this.dive(you) : this.leave('flee', 'miss')
    return this.away()
  }
  // Where it is on its circle over you, k of the way through the warning.
  ring(you, k) {
    const r = lerp(9, 6, k)
    this.x = you.x + Math.cos(this.a) * r
    this.y = you.y + lerp(11, 6.5, k)
    this.z = you.z + Math.sin(this.a) * r
  }
  spot(you) {
    this.a = this.random() * TAU
    this.set(this.from, you.x + Math.cos(this.a - 1.2) * 45, you.y + 24, you.z + Math.sin(this.a - 1.2) * 45)
    this.at(this.from)
    return this.turn('come', 'spot')
  }
  come(you) {
    const k = Math.min(1, this.t / (ARRIVE * this.slow))
    this.ring(you, 0)
    this.x = lerp(this.from[0], this.x, ease(k))
    this.y = lerp(this.from[1], this.y, ease(k))
    this.z = lerp(this.from[2], this.z, ease(k))
    return k < 1 ? null : this.turn('circle', null)
  }
  circle(dt, you) {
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
    this.set(this.to, this.x + (dx / d) * 22, this.y + 9, this.z + (dz / d) * 22)
    return this.turn(mode, what)
  }
  away() {
    const k = Math.min(1, this.t / LEAVE)
    this.x = lerp(this.from[0], this.to[0], k)
    this.y = lerp(this.from[1], this.to[1], k * k * 0.7 + k * 0.3)
    this.z = lerp(this.from[2], this.to[2], k)
    return k < 1 ? null : this.turn('away', 'gone')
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
