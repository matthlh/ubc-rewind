// The clock campus runs on: the time in Vancouver, or another time somebody set. No page here, so it can be tested
// without a browser. online/clock.js brings it what the server says, so everyone in a server has the same time.
import { nextChange, vancouver, wave, weekday } from './crowd-plan.js'

export const FURTHEST = 366 * 1440 // minutes the time can be set away from now
// What a server says: the time in Vancouver in ms, not a timestamp. Browsers with an old list of time zones have the hour wrong,
// as BC stopped changing its clocks in 2026.
export const timeNow = (now = Date.now()) => Math.round(vancouver(now) * 6e4)
export const isAhead = v => Number.isFinite(v) && Math.abs(v) <= FURTHEST
const JUMP = 0.5, // minutes. Less than this is eased in
  CATCH = 9, // how many times faster it runs while it is behind
  POURING = 0.55 // minutes after classes let out, when the first people are coming through the doors

// now: this computer's own clock, in ms. may: whether you may set the time.
export class Clock {
  #now
  #may
  #off = 0 // ms the server's time in Vancouver is ahead of this computer's
  #heard = false // whether the server you are in has said its time
  #slip = 0 // minutes still to be eased away
  #at
  t // minutes on a Vancouver clock, as in crowd-plan.js. The same all through a frame
  ahead = 0 // minutes ahead of the real time, or 0
  jumped = new Set() // called with the new t

  constructor({ now = Date.now, may = () => true } = {}) {
    this.#now = now
    this.#may = may
    this.tick()
  }
  get minutes() {
    return ((this.t % 1440) + 1440) % 1440
  }
  get day() {
    return weekday(Math.floor(this.t / 1440))
  }
  // The real time everyone in the server shares, whatever hour the host has set. For what a new hour must not move, like the 99.
  get real() {
    return this.#real()
  }
  get wave() {
    return wave(this.t)
  }
  get mine() {
    return Boolean(this.#may())
  }
  // Minutes since midnight of the day the clock is on. More than 1440 is a later day. null is now.
  set(minutes) {
    if (!this.mine || (minutes !== null && !Number.isFinite(minutes))) return false
    const ahead = minutes === null ? 0 : Math.floor(this.t / 1440) * 1440 + minutes - this.#real()
    if (!isAhead(ahead)) return false
    this.#change(() => (this.ahead = ahead))
    return true
  }
  // The next time classes let out, as set() takes it, or null when none is known.
  next() {
    const change = nextChange(this.t)
    return change && change.at + POURING - Math.floor(this.t / 1440) * 1440
  }

  // Every frame.
  tick() {
    const now = this.#now(),
      went = Math.max(0, (now - (this.#at ?? now)) / 6e4)
    this.#at = now
    // Time never runs backwards, or everyone would walk back: a clock that is early waits for the real one.
    this.#slip = this.#slip > 0 ? Math.max(0, this.#slip - went) : Math.min(0, this.#slip + went * CATCH)
    this.t = this.#real() + this.ahead + this.#slip
  }
  // You came into a server, or left for a walk by yourself: { now: the server's timeNow(), ahead }. Older servers say neither.
  joined({ now, ahead = 0 }) {
    this.#change(() => {
      this.#heard = false
      this.#hear(now)
      this.ahead = ahead
    })
  }
  // The server said its time again. True if it is set to another one than before.
  follow({ now, ahead = this.ahead }) {
    const other = ahead !== this.ahead
    this.#change(() => {
      this.#hear(now)
      this.ahead = ahead
    })
    return other
  }

  #real() {
    return vancouver(this.#now()) + this.#off / 6e4
  }
  // A message that took long to get here makes the server look behind, never ahead. So the one furthest ahead is the best.
  #hear(now) {
    if (!now) return
    const off = now - vancouver(this.#now()) * 6e4
    if (!this.#heard || off > this.#off) this.#off = off
    this.#heard = true
  }
  #change(act) {
    const was = this.t
    act()
    const to = this.#real() + this.ahead,
      jump = Math.abs(to - was) > JUMP
    this.#slip = jump ? 0 : was - to
    this.t = to + this.#slip
    if (jump) for (const f of this.jumped) f(this.t)
  }
}
