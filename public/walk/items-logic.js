// What can be picked up, where it lives, and how it flies, bounces and rolls. No drawing here, so it can be tested without
// a browser. Everyone works out a throw for themselves from the same start, so the same steps must give the same path.
import { clamp } from './maths.js'

// r: how far its middle sits off the ground at rest. bounce: how much speed it keeps. slow: how fast rolling or sliding
// stops, in m/s². big: carried in the palm from below. hit: how hard it lands on someone, 0 to 1. glide: how much of its
// weight the air holds up while it is quick.
export const KINDS = {
  basketball: { name: 'the basketball', r: 0.12, bounce: 0.76, slow: 0.5, big: true, hit: 0.75, rolls: true },
  soccer: { name: 'the soccer ball', r: 0.11, bounce: 0.6, slow: 0.7, big: true, hit: 0.7, rolls: true },
  disc: { name: 'the disc', r: 0.02, bounce: 0.2, slow: 5, hit: 0.35, glide: 0.8 },
  backpack: { name: 'the backpack', r: 0.16, bounce: 0.12, slow: 9, hit: 0.9 },
  notebook: { name: 'the notebook', r: 0.02, bounce: 0.1, slow: 6, hit: 0.3 },
  cup: { name: 'the coffee cup', r: 0.06, bounce: 0.3, slow: 3, hit: 0.3 },
  cone: { name: 'the traffic cone', r: 0.24, bounce: 0.25, slow: 6, big: true, hit: 0.6 },
  marker: { name: 'the marker', r: 0.012, bounce: 0.35, slow: 2.5, hit: 0.2 },
}
// [kind, x, z, which marker colour]. A thing is its place in this list, here and on the server, so add new ones at the end.
export const ITEMS = [
  // Around the E, where everyone starts
  ['basketball', 129, 370],
  ['disc', 137.5, 362],
  ['marker', 128.5, 361, 0],
  ['soccer', 138, 371],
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

// world: ground(x, z) is the height underfoot. block(p, r) moves p out of anything solid and returns the way out as
// [nx, ny, nz], or null. p has x, y, z and what they were a step ago as ox, oy, oz. each(flight) runs after every step.
export class Flight {
  constructor(kind, x, y, z, vx, vy, vz) {
    Object.assign(this, { kind: KINDS[kind], x, y, z, ox: x, oy: y, oz: z, vx, vy, vz })
    this.t = this.owed = 0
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
  off(nx, ny, nz, keep = this.kind.bounce) {
    const into = this.vx * nx + this.vy * ny + this.vz * nz
    if (into >= 0) return 0
    const back = into * (1 + (into < -0.7 ? keep : 0)),
      drag = 0.93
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
    const ground = world.ground(this.x, this.z)
    if (this.y <= ground + r + (this.down ? 0.02 : 0)) {
      const e = 0.25,
        sx = (world.ground(this.x + e, this.z) - world.ground(this.x - e, this.z)) / (2 * e),
        sz = (world.ground(this.x, this.z + e) - world.ground(this.x, this.z - e)) / (2 * e),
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

// How hard a flying thing hits someone standing at (x, z) with their feet at y, or 0 for a miss. 0.45 knocks them over.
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
