// How much the game draws: the three graphics levels, which one suits a computer, and how many frames a second to draw.
// graphics.js puts these to work.

// fps     the most frames a second
// sharp   the most pixels drawn for each point on the screen. sharpness.js goes lower by itself when frames come late
// shadow  the sharp shadows near you: size in pixels, how far they reach and how far behind you they may lag, in metres
// trees   full trees near you: how many of each kind, how far out, and within how many metres they have every leaf
// crowd   the most students around you. Guessed: nobody has measured what one costs to draw
// lamps   how many street lamps light each spot, at most the NEAREST in lamps-logic.js
// beams   how many other people's flashlights light what they point at, at most one less than the BEAMS in lamps.js
// Only read while loading, so a change waits until the game is opened again:
// smooth  smooth edges
// small   smaller pictures of the ground and of far shadows, which take less memory
export const LEVELS = {
  low: {
    ...{ name: 'Low', fps: 30, sharp: 1, smooth: false, small: true },
    shadow: { size: 1024, reach: 60, slack: 7 },
    trees: { room: 14, reach: 30, full: 0 },
    ...{ crowd: 120, lamps: 2, beams: 1 },
  },
  medium: {
    ...{ name: 'Medium', fps: 60, sharp: 1.25, smooth: true, small: false },
    shadow: { size: 2048, reach: 80, slack: 8 },
    trees: { room: 30, reach: 50, full: 20 },
    ...{ crowd: 200, lamps: 4, beams: 3 },
  },
  high: {
    ...{ name: 'High', fps: 60, sharp: 1.75, smooth: true, small: false },
    shadow: { size: 4096, reach: 105, slack: 10 },
    trees: { room: 60, reach: 72, full: 34 },
    ...{ crowd: 300, lamps: 4, beams: 3 },
  },
}
const ORDER = Object.keys(LEVELS)

// Phones draw less at every level. Medium is what every phone got before there were levels.
const PHONE = {
  low: { sharp: 1, shadow: { size: 1024, reach: 45, slack: 6 }, trees: { room: 8, reach: 18, full: 0 } },
  medium: { sharp: 1.4, shadow: { size: 1536, reach: 60, slack: 7 }, trees: { room: 14, reach: 24, full: 34 } },
  high: { sharp: 1.75, shadow: { size: 2048, reach: 60, slack: 7 }, trees: { room: 14, reach: 24, full: 34 } },
}
export const levelOf = (id, phone) => ({ ...LEVELS[id], ...(phone && { ...PHONE[id], small: true, crowd: 80 }) })
// What a level means, in one line for Settings. On a phone Medium and High draw the same trees and reach as far.
export function meaning(id, phone) {
  if (id === 'auto')
    return `Picks a level for your ${phone ? 'phone' : 'computer'}, and goes lower if it can’t keep up.`
  const { fps } = levelOf(id, phone)
  return {
    low: `Up to ${fps} frames a second. The least sharp, with fewer detailed trees and shadows.`,
    medium: `Up to ${fps} frames a second. Sharper than Low, with more detailed trees and shadows.`,
    high: `Up to ${fps} frames a second. The sharpest, ${phone ? 'with the sharpest shadows' : 'with detailed trees and shadows furthest out'}.`,
  }[id]
}
// True if some of a level has to wait until the game is opened again.
export const waits = (level, opened) => level.smooth !== opened.smooth || level.small !== opened.small
export const isLevel = id => ORDER.includes(id)
// The next one down, or nothing below Low.
export const below = id => ORDER[ORDER.indexOf(id) - 1]

// Stepping down can come from one bad moment, such as a call or a low battery, so it doesn't last for good. A day later the
// game opens one level higher again, up to the first guess. Each time that turns out too much, it waits twice as long.
// down is { at, times }: when Auto last stepped down, in ms, and how often it has.
const DAY = 24 * 60 * 60 * 1000
export function retry(found, guess, down, now) {
  if (ORDER.indexOf(found) >= ORDER.indexOf(guess)) return found
  const times = Math.min(6, Math.max(1, Number(down?.times) || 1)),
    since = now - (Number(down?.at) || 0)
  return since >= DAY * 2 ** (times - 1) ? ORDER[ORDER.indexOf(found) + 1] : found
}

// A first guess from what the browser says about the computer. gpu is the graphics chip's name, memory is in GB. Any of them
// may be missing. A wrong guess upwards is put right by Struggle.
export function suits({ phone, gpu = '', memory, cores } = {}) {
  if (phone) return memory <= 3 ? 'low' : 'medium'
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'low'
  if (memory <= 4 || cores <= 2) return 'low'
  // An AMD card has a number after RX. "RX Vega 10 Graphics" is built into a laptop's processor.
  if (/\bRTX\b|GTX 1[06]\d\d|Radeon(\(TM\))? RX \d{3}|\bArc\b/i.test(gpu)) return 'high'
  // The chips built into most laptops without a graphics card of their own.
  if (/intel/i.test(gpu)) return 'low'
  return 'medium'
}

// Which frames to draw, so a fast screen doesn't keep the graphics chip busy for nothing.
const EARLY = 2 // ms. Screens are never exactly on time
export class Pace {
  constructor() {
    this.due = 0
  }
  // now and gap are in ms. True if this frame should be drawn.
  draw(now, gap) {
    if (now < this.due - EARLY && this.due - now <= gap * 2) return false
    // On a screen that doesn't divide evenly, like 90 Hz, what this one was late by comes off the next wait.
    const late = now - this.due
    this.due = now + gap - (late > EARLY && late < gap ? late : 0)
    return true
  }
}

// How to play a frame that took this many ms: { times, dt }, dt in seconds. A long one is played as two shorter ones and drawn once,
// so that a slow computer isn't in slow motion and nothing has to cope with a bigger step than it was made for. Longer than
// a tenth of a second is cut short: most often the tab was in the background, and nobody should jump ahead after that.
const STEP = 0.05,
  LONGEST = 0.1
export function steps(ms) {
  const all = Math.min(LONGEST, ms / 1000),
    times = Math.max(1, Math.ceil(all / STEP))
  return { times, dt: all / times }
}

// Says when a computer can't keep up, even after sharpness.js has drawn fewer pixels for a while.
export class Struggle {
  constructor() {
    this.clear()
  }
  clear() {
    this.sum = this.count = this.late = 0
  }
  // ms is how long the last frame took. True once it has been slow for about 12 seconds more than it has been fine.
  frame(ms, gap) {
    // Longer than this and the tab was in the background.
    if (ms > 1000) return false
    this.sum += ms
    this.count++
    if (this.sum < 500) return false
    this.late = Math.max(0, this.late + (this.sum / this.count > gap * 1.4 ? this.sum : -this.sum))
    this.sum = this.count = 0
    if (this.late < 12000) return false
    this.clear()
    return true
  }
}
