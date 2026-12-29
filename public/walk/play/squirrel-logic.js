// What the squirrel by the engineers' E does: pokes about on the grass, watches you walk up, and runs up a tree if anybody
// runs at it. No drawing here. See squirrel.js
// Everyone sees the same one. It moves in steps of a fixed length, counted on the clock everyone shares, and every ROUND
// seconds it starts again from dice that the round decides, at a place it has walked to by then. What people do to it
// arrives as a message with the step it counts from, so every browser works out the same run without hearing where it is.
import { apart as far, chance, clamp, wrap } from '../engine/maths.js'

export const LAWN = { x: 132.2, z: 364.9, near: 2, far: 8.5 } // the grass round the E: metres from its middle
export const STARTLE = { pace: 5.4, near: 7.5 } // someone going this fast (m/s) this close sends it up a tree
export const TICKS = 30, // steps a second
  ROUND = 24, // seconds
  WRAP = 4000 // steps are counted round and round in messages, which hold no big numbers
// What people do to it: someone runs at it, walks up to it, kneels down to pet it, gets up.
export const [SCARE, STAY, PET, LEAVE] = [0, 1, 2, 3]
const LATER = 0.25 // seconds from doing something to it noticing, so that by then everyone has heard
export const stamp = seconds => Math.floor((seconds + LATER) * TICKS) % WRAP

const HOP = 1.5, // m/s, pottering
  HOME = 2.4, // on its way to where the next round starts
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

const around = random => {
  const a = random() * Math.PI * 2,
    r = LAWN.near + random() * (LAWN.far - LAWN.near)
  return { x: LAWN.x + Math.sin(a) * r, z: LAWN.z + Math.cos(a) * r }
}

export class Squirrel {
  // trees: [{ x, z, h }] it can climb. grass(x, z): somewhere it may stop. open(x, z): somewhere it can run over.
  constructor({ trees, grass, open = grass }) {
    Object.assign(this, { trees, grass, open, tick: -Infinity, heard: [], yaw: 0, slide: 0, asked: -Infinity })
  }

  /* ---------- The clock ---------- */
  // Where it stands as a round starts.
  home(round) {
    const random = chance(round * 7919)
    for (let i = 0; i < 40; i++) {
      const at = around(random)
      if (this.grass(at.x, at.z)) return at
    }
    return { x: LAWN.x + LAWN.far, z: LAWN.z }
  }
  // From the first step of a round, as if nobody had come near.
  begin(round) {
    Object.assign(this, { tick: round * ROUND * TICKS, up: 0, slide: 0, speed: 0, goal: null, tree: null, round: 0 })
    Object.assign(this, { shy: 0, by: null, mode: 'stand', x: NaN, z: NaN, next: this.home(round) }, this.home(round))
    this.heard.length = 0
    this.turnOver(round)
    this.wasAt()
  }
  // Where it was a step ago, to draw it in between.
  wasAt() {
    this.x0 = this.x
    this.z0 = this.z
    this.up0 = this.up
    this.round0 = this.round
  }
  turnOver(round) {
    this.random = chance(round)
    const { next } = this
    this.next = this.home(round + 1)
    // Still up a tree, or being petted: that goes on, and it starts afresh a round later.
    if (!(far(this, next) < 0.3 && this.idle())) return
    Object.assign(this, next, { goal: null, shy: 0, by: null, up: 0 })
    this.go('stand', 0.5 + this.random())
  }
  idle = () => ['stand', 'sit', 'eat', 'hop'].includes(this.mode)
  // Brings it to a moment, in seconds on the shared clock. After a long time away it works out the round so far.
  until(seconds) {
    const to = Math.floor(seconds * TICKS),
      behind = to - this.tick
    if (behind > ROUND * TICKS || behind < -2 * TICKS) this.begin(Math.floor(to / (ROUND * TICKS)))
    while (this.tick < to) this.step()
  }
  // Something somebody did: [what, the step it counts from, where they stand, which way they face].
  told([what, at, x, z, yaw = 0]) {
    if (![SCARE, STAY, PET, LEAVE].includes(what) || !(at >= 0 && at < WRAP)) return
    if (what !== LEAVE && !(far({ x, z }, LAWN) < 40)) return
    // The closest step with that count.
    const off = ((((at - this.tick) % WRAP) + WRAP * 1.5) % WRAP) - WRAP / 2
    if (Math.abs(off) > 3 * TICKS) return
    if (this.heard.length < 20) this.heard.push({ what, at: this.tick + off, x, z, yaw })
    this.heard.sort((a, b) => a.at - b.at || a.what - b.what || a.x - b.x)
  }
  // Would it mind you now? What to tell everyone, or null. Not again and again.
  minds(me) {
    if (this.tick - this.asked < 2.5 * TICKS) return null
    const d = far(this, me),
      scared = d < STARTLE.near && me.speed > STARTLE.pace && !['dash', 'up'].includes(this.mode)
    if (!scared && !(d < 2.4 && this.mode === 'hop' && !this.shy)) return null
    this.asked = this.tick
    return scared ? SCARE : STAY
  }
  happen({ what, x, z, yaw }) {
    if (what === SCARE) {
      if (this.mode === 'cling') this.t = 0
      else if (this.mode === 'down') this.go('up')
      else if (!this.tree) this.flee({ x, z })
    } else if (what === STAY) {
      if (this.mode === 'hop') this.go('sit', 3 + this.random() * 3)
    } else if (what === PET) {
      if (this.idle()) this.pet({ x, z, yaw })
    } else this.leave()
  }

  /* ---------- What it does ---------- */
  go(mode, wait = Infinity) {
    this.mode = mode
    this.t = 0
    this.wait = wait
  }
  // Somewhere on the grass it can reach in a straight line.
  spot() {
    for (let i = 0; i < 40; i++) {
      const home = around(this.random)
      if (!this.grass(home.x, home.z)) continue
      if (far(this, LAWN) > LAWN.far + 1) return home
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
    return this.idle() && !this.shy && far(this, p) < reach && !(p.speed > 4.5)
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
  // One step of 1 / TICKS seconds.
  step() {
    const dt = 1 / TICKS
    this.wasAt()
    this.tick++
    this.t += dt
    this.shy = Math.max(0, this.shy - dt)
    this.speed = 0
    if (this.tick % (ROUND * TICKS) === 0) this.turnOver(this.tick / (ROUND * TICKS))
    while (this.heard.length && this.heard[0].at <= this.tick) this.happen(this.heard.shift())
    // Off to where the next round starts, in good time.
    const left = ROUND - (this.tick % (ROUND * TICKS)) / TICKS
    if (this.idle() && this.goal !== this.next && left < far(this, this.next) / HOME + 2) {
      this.goal = this.next
      this.go('hop')
    }
    this[DOING[this.mode] ?? 'stopped'](dt)
  }
  /* What it does in each mode. */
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
  clinging() {
    this.hang()
    if (this.t > this.wait) this.go('down')
  }
  comingDown(dt) {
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
  hopping(dt) {
    const homeward = this.goal === this.next,
      pace = homeward ? HOME : far(this, LAWN) > LAWN.far + 2 ? HOP * 1.8 : HOP
    if (this.run(this.goal, pace, dt) < 0.04 || this.t > 14) this.go(...(homeward ? ['stand', Infinity] : this.rest()))
  }
  stopped() {
    if (this.t <= this.wait) return
    this.goal = this.spot()
    if (this.goal) this.go('hop')
    else this.go(...this.rest())
  }

  /* ---------- Only on your own screen ---------- */
  // Which way it looks, and which side of a trunk it keeps to. Neither changes where it goes next.
  // people: everyone near, [{ x, z }]
  notice(people, dt) {
    let close = null
    for (const p of people) if (!close || far(this, p) < far(this, close)) close = p
    const clinging = this.mode === 'cling'
    if (clinging && close) this.hideFrom(close, dt)
    else this.slide -= clamp(this.slide, -1.6 * dt, 1.6 * dt)
    this.watched = ['stand', 'sit'].includes(this.mode) && Boolean(close) && far(this, close) < 3.4
    if (this.watched) this.watch(close, dt)
  }
  // Round the side of the trunk from you, where it can still keep an eye on you.
  hideFrom(someone, dt) {
    const them = Math.atan2(someone.x - this.tree.x, someone.z - this.tree.z),
      off = wrap(this.round + this.slide - them),
      want = (off < 0 ? -1 : 1) * 1.45,
      gap = wrap(want - off)
    if (Math.abs(gap) > 0.35) this.dodge = true
    if (!this.dodge) return
    this.slide = wrap(this.slide + clamp(gap, -2.4 * dt, 2.4 * dt))
    this.speed = 1.2
    if (Math.abs(gap) < 0.05) this.dodge = false
  }
  watch(someone, dt) {
    const way = facing(someone.x - this.x, someone.z - this.z)
    if (Math.abs(wrap(way - this.yaw)) > 0.5) this.looking = true
    if (this.looking) this.turn(way, dt, 6)
    if (Math.abs(wrap(way - this.yaw)) < 0.08) this.looking = false
  }
  rest() {
    const r = this.random()
    if (far(this, LAWN) > LAWN.far + 1) return ['stand', 0.4 + r]
    if (r < 0.4) return ['stand', 0.6 + this.random() * 1.6]
    return r < 0.65 ? ['sit', 2 + this.random() * 3] : ['eat', 4 + this.random() * 5]
  }
}
