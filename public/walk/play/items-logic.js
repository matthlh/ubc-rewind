// What can be picked up, where it lives, and how it flies, bounces and rolls. No drawing here, so it can be tested without
// a browser. Everyone works out a throw for themselves from the same start, so the same steps must give the same path.
import { clamp } from '../engine/maths.js'

// r: how far its middle sits off the ground at rest. bounce: how much speed it keeps. slow: how fast rolling or sliding
// stops, in m/s². big: carried in the palm from below. hit: how hard it lands on someone, 0 to 1. glide: how much of its
// weight the air holds up while it is quick. food: a gull will take it out of your hands, see gulls-logic.js.
export const KINDS = {
  basketball: { name: 'the basketball', r: 0.12, bounce: 0.76, slow: 0.5, big: true, hit: 0.75, rolls: true },
  soccer: { name: 'the soccer ball', r: 0.11, bounce: 0.6, slow: 0.7, big: true, hit: 0.7, rolls: true },
  disc: { name: 'the disc', r: 0.02, bounce: 0.2, slow: 5, hit: 0.35, glide: 0.8 },
  backpack: { name: 'the backpack', r: 0.16, bounce: 0.12, slow: 9, hit: 0.9 },
  notebook: { name: 'the notebook', r: 0.02, bounce: 0.1, slow: 6, hit: 0.3 },
  cup: { name: 'the coffee cup', r: 0.06, bounce: 0.3, slow: 3, hit: 0.3, food: true },
  cone: { name: 'the traffic cone', r: 0.24, bounce: 0.25, slow: 6, big: true, hit: 0.6 },
  marker: { name: 'the marker', r: 0.012, bounce: 0.35, slow: 2.5, hit: 0.2 },
  wrap: { name: 'the wrap', r: 0.06, bounce: 0.1, slow: 6, hit: 0.2, food: true },
}
// [kind, x, z, which marker colour]. A thing is its place in this list, here and on the server, so add new ones at the end.
export const ITEMS = [
  // Around the E, where everyone starts
  ['basketball', 135.6, 369.2],
  ['disc', 137.5, 362],
  ['marker', 128.5, 361, 0],
  ['soccer', 129.5, 370.5],
  ['cone', 126, 366],
  // Courts and fields
  ['basketball', 102.8, -90],
  ['basketball', 525, 527.6],
  ['basketball', 72.5, 845.6],
  ['basketball', 1018.4, 245.7],
  ['basketball', 1477.9, 442.9],
  ['basketball', 146.5, -1028.4],
  ['soccer', 245, -128],
  ['soccer', 876, 847],
  ['soccer', 131.3, 827.1],
  ['soccer', 727, 925],
  ['disc', -95, -60],
  ['disc', -39.5, -232.2],
  ['disc', -60, 860],
  ['disc', -480, 10],
  // Left behind by somebody
  ['backpack', -150, -150],
  ['backpack', 180, -70],
  ['backpack', 60, 240],
  ['backpack', 92.8, 530],
  ['backpack', 353.4, 531.5],
  ['backpack', -122.1, -328.2],
  ['notebook', -43.6, -205],
  ['notebook', -175, -95],
  ['notebook', -60, 60],
  ['notebook', 340, 130],
  ['notebook', 504.9, 305.5],
  ['cup', 150, -100],
  ['cup', -90, 90],
  ['cup', 190, 330],
  ['cup', 407.5, 53.7],
  ['cone', 218.6, 297.2],
  ['cone', 250, -60],
  ['cone', 110, 440],
  ['marker', 165, -75, 1],
  ['marker', -134.8, -185.9, 2],
  ['marker', -80, 10, 3],
  ['marker', 244.9, 360, 4],
  ['marker', 60, 560, 5],
  ['marker', -478.2, -17, 0],
  ['marker', 550.5, 368.2, 1],
  // Somebody's lunch. Carry it about outside and a gull comes for it: see gulls-logic.js
  ['wrap', 117.4, -127.5], // a few steps from the patio where the seagull sits
  ['wrap', -319, -411], // by the Rose Garden
  ['wrap', -62.5, 61.5],
  ['wrap', 192.5, 331.5],
  ['wrap', 342.5, 131.5],
]
export const AWAY = 120 // seconds something lies where it landed before it is back in its place
export const FASTEST = 19 // m/s, the hardest throw
const STEP = 1 / 90,
  FALL = 9.8,
  LONGEST = 20 // seconds before anything still rolling is called stopped

// How fast something leaves your hand. power is 0 to 1, for how long you held the button. A soft throw goes up a little
// first, and a hard one nearly straight at what you look at.
export function throwSpeed(yaw, pitch, power, own = [0, 0]) {
  const v = 5.5 + (FASTEST - 7.5) * clamp(power),
    up = clamp(pitch + 0.22 - 0.18 * clamp(power), -1.2, 1.35)
  return [
    -Math.sin(yaw) * Math.cos(up) * v + own[0] * 0.5,
    Math.sin(up) * v,
    -Math.cos(yaw) * Math.cos(up) * v + own[1] * 0.5,
  ]
}

// world: ground(x, z, y) is the height underfoot, for something at height y. block(p, r) moves p out of anything solid and returns the way out as
// [nx, ny, nz], or null. It may add how much speed is kept and how much it slides, as off takes them. p has x, y, z and what
// they were a step ago as ox, oy, oz. each(flight) runs after every step.
export class Flight {
  constructor(kind, x, y, z, vx, vy, vz) {
    Object.assign(this, { kind: KINDS[kind], x, y, z, ox: x, oy: y, oz: z, vx, vy, vz })
    this.t = this.owed = 0
    this.flung = Math.hypot(vx, vy, vz)
    this.still = false
    this.down = false // on the ground, rolling or sliding
    this.knock = 0 // how hard it last hit something, for the sound. Whoever plays it sets it back to 0
  }
  get speed() {
    return Math.hypot(this.vx, this.vy, this.vz)
  }
  run(dt, world) {
    this.owed = Math.min(this.owed + dt, 0.25)
    while (this.owed >= STEP && !this.still) {
      this.owed -= STEP
      this.step(world)
      world.each?.(this)
    }
  }
  // All the way to where it stops, at once.
  finish(world) {
    while (!this.still) this.step(world)
    return this
  }
  // Off a surface facing (nx, ny, nz): what goes into it comes back smaller, and what runs along it drags a little.
  off(nx, ny, nz, keep = this.kind.bounce, drag = 0.93) {
    const into = this.vx * nx + this.vy * ny + this.vz * nz
    if (into >= 0) return 0
    const back = into * (1 + (into < -0.7 ? keep : 0))
    this.vx = (this.vx - nx * into) * drag + nx * (into - back)
    this.vy = (this.vy - ny * into) * drag + ny * (into - back)
    this.vz = (this.vz - nz * into) * drag + nz * (into - back)
    this.knock = Math.max(this.knock, -into)
    return -into
  }
  step(world) {
    const { kind } = this,
      { r } = kind
    this.t += STEP
    this.ox = this.x
    this.oy = this.y
    this.oz = this.z
    if (!this.down) {
      const quick = kind.glide ? kind.glide * clamp((Math.hypot(this.vx, this.vz) - 3) / 7) : 0,
        air = 1 - (kind.glide ? 0.35 : 0.1) * STEP
      this.vy -= FALL * (1 - quick) * STEP
      this.vx *= air
      this.vz *= air
    }
    this.x += this.vx * STEP
    this.y += this.vy * STEP
    this.z += this.vz * STEP
    const out = world.block?.(this, r)
    if (out) {
      this.off(...out)
      if (out[1] > 0.9 && Math.hypot(this.vx, this.vy, this.vz) < 0.6) this.stop()
    }
    const ground = world.ground(this.x, this.z, this.y)
    if (this.y <= ground + r + (this.down ? 0.02 : 0)) {
      const e = 0.25,
        sx = (world.ground(this.x + e, this.z, this.y) - world.ground(this.x - e, this.z, this.y)) / (2 * e),
        sz = (world.ground(this.x, this.z + e, this.y) - world.ground(this.x, this.z - e, this.y)) / (2 * e),
        l = Math.hypot(sx, 1, sz),
        n = [-sx / l, 1 / l, -sz / l]
      this.y = ground + r
      if (this.down) {
        // Rolling: the slope pulls, the grass slows it.
        const flat = Math.hypot(this.vx, this.vz),
          pull = kind.rolls ? FALL * 0.6 : 0,
          hold = Math.max(0, 1 - (kind.slow * STEP) / (flat || 1))
        this.vx = this.vx * hold + n[0] * pull * STEP
        this.vz = this.vz * hold + n[2] * pull * STEP
        this.vy = 0
        if (flat < 0.12 && Math.hypot(n[0], n[2]) * pull <= kind.slow) this.stop()
      } else if (this.off(...n) * kind.bounce < 0.7) this.down = true
      if (ground < 0.5) this.stop() // the sea keeps it
    } else if (this.down && this.y > ground + r + 0.05) this.down = false
    else if (this.down) this.y = ground + r
    if (this.t > LONGEST) this.stop()
  }
  stop() {
    this.vx = this.vy = this.vz = 0
    this.still = true
  }
}

// How hard a flying thing hits someone standing at (x, z) with their feet at y, or 0 for a miss. 0.6 knocks them over:
// see DOWN in people/shove.js.
export function hits(f, x, y, z) {
  if (f.still || f.y < y || f.y > y + 1.95) return 0
  const fast = Math.hypot(f.vx, f.vz)
  if (fast < 3.5) return 0
  // The nearest it came to them during the last step, so nothing quick passes straight through.
  const dx = f.x - f.ox,
    dz = f.z - f.oz,
    k = clamp(((x - f.ox) * dx + (z - f.oz) * dz) / (dx * dx + dz * dz || 1))
  if (Math.hypot(f.ox + dx * k - x, f.oz + dz * k - z) > 0.27 + f.kind.r) return 0
  return clamp(f.kind.hit * (fast / 13), 0.12, 1)
}

/* ---------- Catching ---------- */
export const REACH = 1.25, // metres from your hands. Something further off than this can't be caught
  EARLY = 0.55, // seconds a press waits for the thing to arrive
  AHEAD = 0.7 // seconds before it arrives that you are told. A quick answer to that is not too early
const HAND = 0.75, // this near, it is in your hands
  TOP = 1.9, // how high your hands go without stretching
  HOP = 0.7, // what a jump adds
  MISSED = 0.35, // seconds after a miss before you can try again, so hammering the key is no good
  OWN = 0.5 // seconds before you can catch your own throw

// How far p is from the hands of someone: { x, y, z, yaw }, y at their feet. Down by the knees it is one to pick up instead.
// Behind you is harder than in front.
export function fromHands(p, who) {
  const up = p.y - who.y
  if (up < 0.45) return Infinity
  const dx = p.x - who.x,
    dz = p.z - who.z,
    flat = Math.hypot(dx, dz),
    behind = flat > 0.3 ? Math.max(0, (dx * Math.sin(who.yaw) + dz * Math.cos(who.yaw)) / flat) : 0
  return Math.hypot(flat * (1 + 0.7 * behind), Math.max(0, up - TOP) * 2)
}
// Thrown or kicked, and still in the air. Something put down is not a catch.
export const loose = (f, t = f.t) => !f.still && !f.down && f.flung > 2.5 && (f.by !== 'me' || t > OWN)

// When it will come within reach: { in: seconds, jump: whether only a jump gets you there }, or null if it won't soon.
// One that drops into your hands a moment later is not one to jump for, so this looks further ahead than it tells.
// who(t) is where you will be by then.
export function meets(f, who, world) {
  const g = Object.assign(Object.create(Flight.prototype), f)
  let jump = null
  for (let t = 0; t <= AHEAD + 1 && !g.still && !g.down; t += STEP) {
    const w = who(t)
    if (loose(g)) {
      if (fromHands(g, w) <= REACH) return t <= AHEAD ? { in: t, jump: false } : null
      if (!jump && t <= AHEAD && fromHands(g, { ...w, y: w.y + HOP }) <= REACH) jump = { in: t, jump: true }
    }
    g.step(world)
  }
  return jump
}

// Your two hands. A press a little early still counts, and then they close when the thing is as near as it gets.
export class Hands {
  constructor() {
    this.until = this.next = -Infinity
    this.sure = null
  }
  press(now) {
    if (now < this.next) return false
    this.until = now + EARLY
    this.next = this.until + MISSED
    this.sure = null
    return true
  }
  open(now) {
    return now <= this.until
  }
  // Ask after every step of a flight. True once, when it is caught.
  close(f, who, now) {
    if (!loose(f)) return false
    const d = fromHands(f, who)
    if (this.open(now) && d <= REACH) this.sure = f
    if (this.sure !== f || (d > HAND && d < fromHands({ x: f.ox, y: f.oy, z: f.oz }, who))) return false
    this.until = this.next = -Infinity
    this.sure = null
    return true
  }
}

// Why you missed, for the first few times: 'early', 'late' or 'jump'. Nothing is said about one you never tried for, since it
// may not have been for you.
const LATE = 0.4 // seconds after it went by that a press was still meant for it
export class Misses {
  constructor(most = 2) {
    this.left = most
    this.forget()
  }
  forget() {
    this.flight = this.tried = null
    this.passed = -Infinity
  }
  // Every frame. coming: { flight, in, jump }, what you could catch next, or null. open: your hands are still up.
  follow(coming, open, now) {
    if (coming) {
      if (coming.flight !== this.flight) this.tried = null
      this.flight = coming.flight
      return null
    }
    if (!this.flight || open) return null
    const { tried } = this
    this.flight = this.tried = null
    if (tried) return this.say(tried.in > EARLY ? 'early' : tried.jump && 'jump')
    this.passed = now
    return null
  }
  // Hands up, for this one.
  press(coming) {
    this.tried ??= { in: coming.in, jump: coming.jump }
  }
  // A press with nothing to catch.
  late(now) {
    if (now - this.passed > LATE) return null
    this.passed = -Infinity
    return this.say('late')
  }
  say(why) {
    if (!why || !this.left) return null
    this.left--
    return why
  }
}

// For whoever decides. They only know how a throw began, { x, y, z, v, at, over }, and not what it bounced off, so this asks
// if it could have been at [x, y, z] by now at all. from: which throw is meant, by where it began. over: when it came to
// rest, or 0. Someone on a slow line sees all of it a little later, and may still be watching it fly.
export function couldBe(throwing, [x, y, z], from, now) {
  const { v, at, over } = throwing,
    t = now - at + 0.5
  if (Math.hypot(from[0] - throwing.x, from[1] - throwing.z) > 0.01 || t > LONGEST || (over && now - over > 1))
    return false
  if (y > throwing.y + Math.max(0, v[1]) ** 2 / (2 * FALL) / (1 - KINDS.disc.glide) + 2) return false
  return Math.hypot(x - throwing.x, z - throwing.z) < Math.hypot(v[0], v[2]) * t + t * t + 3
}
