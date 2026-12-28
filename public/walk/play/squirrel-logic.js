// What the squirrel by the engineers' E does: pokes about on the grass, watches you walk up, and runs up a tree if anybody
// runs at it. No drawing here. See squirrel.js
import { apart as far, clamp, wrap } from '../engine/maths.js'

export const LAWN = { x: 132.2, z: 364.9, near: 2, far: 8.5 } // the grass round the E: metres from its middle
export const STARTLE = { pace: 5.4, near: 7.5 } // someone going this fast (m/s) this close sends it up a tree
const HOP = 1.5, // m/s, pottering
  DASH = 6.2,
  CLIMB = 2.6,
  PETTED = 3.4, // seconds
  ARM = 0.7 // metres in front of you it comes, to be petted

// The trunk of a drawn tree of the first kind in trees.js, h metres tall, y metres up. Measured from its model.
export const trunk = (h, y) => h * Math.max(0.006, 0.0251 - (y / h) * 0.0322) * 0.94

export const facing = (dx, dz) => Math.atan2(-dx, -dz)

// Which of its methods runs in each mode. In any other mode it has stopped somewhere on the ground.
const DOING = {
  dash: 'dashing',
  up: 'climbing',
  cling: 'clinging',
  down: 'comingDown',
  come: 'comingOver',
  pet: 'beingPetted',
  hop: 'hopping',
}

export class Squirrel {
  // trees: [{ x, z, h }] it can climb. grass(x, z): somewhere it may stop. open(x, z): somewhere it can run over.
  constructor({ trees, grass, open = grass, random = Math.random }) {
    Object.assign(this, { trees, grass, open, random })
    Object.assign(this, { mode: 'stand', t: 0, wait: 2, up: 0, yaw: 0, speed: 0, goal: null, tree: null, round: 0 })
    const at = this.spot() ?? LAWN
    this.x = at.x
    this.z = at.z
  }
  go(mode, wait = Infinity) {
    this.mode = mode
    this.t = 0
    this.wait = wait
  }
  // Somewhere on the grass it can reach in a straight line.
  spot() {
    for (let i = 0; i < 40; i++) {
      const a = this.random() * Math.PI * 2,
        r = LAWN.near + this.random() * (LAWN.far - LAWN.near),
        home = { x: LAWN.x + Math.sin(a) * r, z: LAWN.z + Math.cos(a) * r }
      if (!this.grass(home.x, home.z)) continue
      if (this.x === undefined || far(this, LAWN) > LAWN.far + 1) return home
      // Mostly short trips.
      const d = far(this, home),
        k = Math.min(1, (1 + this.random() * 3) / (d || 1)),
        s = { x: this.x + (home.x - this.x) * k, z: this.z + (home.z - this.z) * k }
      if (this.grass(s.x, s.z) && this.clear(s)) return s
    }
    return null
  }
  clear(to) {
    const n = Math.ceil(far(this, to) / 0.25)
    for (let i = 1; i <= n; i++)
      if (!this.open(this.x + ((to.x - this.x) * i) / n, this.z + ((to.z - this.z) * i) / n)) return false
    return true
  }
  turn(yaw, dt, quick) {
    this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-dt * quick))
  }
  // One step along the ground, round anything in the way. Gives how far is left.
  run(to, pace, dt) {
    const d = far(this, to)
    if (d < 0.02) return 0
    const ahead = Math.atan2(to.x - this.x, to.z - this.z),
      step = Math.min(d, pace * dt)
    for (const a of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) {
      const dx = Math.sin(ahead + a),
        dz = Math.cos(ahead + a),
        look = Math.min(d, 0.3)
      if (a && !this.open(this.x + dx * look, this.z + dz * look)) continue
      if (!a && look < d && !this.open(this.x + dx * look, this.z + dz * look)) continue
      this.x += dx * step
      this.z += dz * step
      this.turn(facing(dx, dz), dt, 14)
      break
    }
    this.speed = step / dt
    return far(this, to)
  }
  flee(from) {
    // A close tree, and rather one behind it than one behind you.
    let best = null,
      least = Infinity
    for (const t of this.trees) {
      const d = far(this, t),
        past =
          ((t.x - this.x) * (from.x - this.x) + (t.z - this.z) * (from.z - this.z)) /
          ((d || 1) * (far(this, from) || 1))
      if (d + past * 8 < least) {
        least = d + past * 8
        best = t
      }
    }
    if (!best) return
    this.tree = best
    this.high = Math.min(2.3 + this.random() * 0.6, best.h * 0.13) // under the first branches
    this.go('dash')
  }
  // Put on the trunk: round is the way out from its middle.
  hang() {
    const r = trunk(this.tree.h, this.up)
    this.x = this.tree.x + Math.sin(this.round) * r
    this.z = this.tree.z + Math.cos(this.round) * r
  }
  // May someone standing here pet it now?
  tame(p, reach = 1.9) {
    if (far(this, LAWN) > LAWN.far + 2) return false // on its way back from a tree
    return ['stand', 'sit', 'eat', 'hop'].includes(this.mode) && !this.shy && far(this, p) < reach && !(p.speed > 4.5)
  }
  // p has the way they face too, as yaw.
  pet(p) {
    this.goal = { x: p.x - Math.sin(p.yaw) * ARM, z: p.z - Math.cos(p.yaw) * ARM }
    this.by = p
    this.go('come', 3)
  }
  leave() {
    if (this.mode === 'pet' || this.mode === 'come') this.go('stand', 1)
    this.by = null
  }
  // people: everyone near, [{ x, z, speed, yaw, petting }]. petting is for the others: someone else on their knees with it.
  // Everybody has their own squirrel, so yours goes over to them, and it looks like the same one.
  step(dt, people) {
    if (!(dt > 0)) return
    this.t += dt
    this.shy = Math.max(0, (this.shy ?? 0) - dt)
    this.speed = 0
    let close = null,
      scare = null
    for (const p of people) {
      const d = far(this, p)
      if (!close || d < far(this, close)) close = p
      if (d < STARTLE.near && p.speed > STARTLE.pace) scare = p
    }
    const treed = ['dash', 'up', 'cling', 'down'].includes(this.mode)
    if (scare && !treed) this.flee(scare)
    const theirs = treed || scare ? null : people.find(p => p.petting && far(p, LAWN) < LAWN.far + 4)
    if (theirs && !['come', 'pet'].includes(this.mode)) this.pet(theirs)
    else if (this.by?.petting && !theirs) this.leave()
    this[DOING[this.mode] ?? 'stopped'](dt, close, scare)
  }
  /* What it does in each mode. close: whoever is closest. scare: someone running at it. */
  dashing(dt) {
    const { tree } = this,
      r = trunk(tree.h, 0),
      a = Math.atan2(this.x - tree.x, this.z - tree.z),
      foot = { x: tree.x + Math.sin(a) * (r + 0.1), z: tree.z + Math.cos(a) * (r + 0.1) }
    if (this.run(foot, DASH, dt) >= 0.3 && this.t <= 9) return
    this.round = a
    this.go('up')
  }
  climbing(dt) {
    this.up = Math.min(this.high, this.up + CLIMB * dt)
    this.speed = CLIMB
    this.round += dt * 1.1
    this.hang()
    if (this.up === this.high) this.go('cling', 7 + this.random() * 3)
  }
  clinging(dt, close, scare) {
    if (scare) this.t = 0
    if (close) this.hideFrom(close, dt)
    this.hang()
    if (this.t > this.wait + (close && far(this, close) < 4 ? 8 : 0)) this.go('down')
  }
  // Round the side of the trunk from you, where it can still keep an eye on you.
  hideFrom(someone, dt) {
    const them = Math.atan2(someone.x - this.tree.x, someone.z - this.tree.z),
      off = wrap(this.round - them),
      want = (off < 0 ? -1 : 1) * 1.45,
      gap = wrap(want - off)
    if (Math.abs(gap) > 0.35) this.dodge = true
    if (!this.dodge) return
    this.round += clamp(gap, -2.4 * dt, 2.4 * dt)
    this.speed = 1.2
    if (Math.abs(gap) < 0.05) this.dodge = false
  }
  comingDown(dt, close, scare) {
    if (scare) this.go('up')
    this.up = Math.max(0, this.up - 1.3 * dt)
    this.speed = 1.3
    this.hang()
    if (this.up) return
    const r = trunk(this.tree.h, 0) + 0.25
    this.x = this.tree.x + Math.sin(this.round) * r
    this.z = this.tree.z + Math.cos(this.round) * r
    this.yaw = facing(Math.sin(this.round), Math.cos(this.round))
    this.tree = null
    this.go('stand', 0.8)
  }
  comingOver(dt) {
    const pace = far(this, this.goal) > 1.6 ? DASH : HOP * 1.3
    if (this.run(this.goal, pace, dt) < 0.06 || this.t > this.wait) this.go('pet', PETTED)
  }
  beingPetted(dt) {
    this.turn(facing(this.by.x - this.x, this.by.z - this.z) + 0.75, dt, 7)
    if (this.t <= this.wait) return
    this.shy = 5
    this.go('eat', 4)
  }
  hopping(dt, close) {
    if (close && far(this, close) < 2.4 && !this.shy) return this.go('sit', 3 + this.random() * 3)
    const pace = far(this, LAWN) > LAWN.far + 2 ? HOP * 1.8 : HOP
    if (this.run(this.goal, pace, dt) < 0.04 || this.t > 14) this.go(...this.rest())
  }
  // It looks at whoever is close, and lets you walk right up.
  stopped(dt, close) {
    if (close && far(this, close) < 3.4 && this.mode !== 'eat') this.watch(close, dt)
    if (this.t <= this.wait) return
    this.goal = this.spot()
    if (this.goal) this.go('hop')
    else this.go(...this.rest())
  }
  watch(someone, dt) {
    const way = facing(someone.x - this.x, someone.z - this.z)
    if (Math.abs(wrap(way - this.yaw)) > 0.5) this.looking = true
    if (this.looking) this.turn(way, dt, 6)
    if (Math.abs(wrap(way - this.yaw)) < 0.08) this.looking = false
    if (this.mode === 'stand') this.go('sit', 3 + this.random() * 4)
  }
  rest() {
    const r = this.random()
    if (far(this, LAWN) > LAWN.far + 1) return ['stand', 0.4 + r]
    if (r < 0.4) return ['stand', 0.6 + this.random() * 1.6]
    return r < 0.65 ? ['sit', 2 + this.random() * 3] : ['eat', 4 + this.random() * 5]
  }
}
