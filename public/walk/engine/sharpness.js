// How many pixels to draw. Drops as soon as frames come late, climbs back slowly when there is room, and stops trying
// when fewer pixels do not help, because then something else is the slow part.
// All of these are for 60 frames a second, 16.7 ms each. For fewer, they stretch.
const LATE = 21, // ms a frame, on average
  EASY = 17.8,
  VERY = 40,
  GAP = 1000 / 60

export class Sharpness {
  constructor(max, min = 0.7) {
    Object.assign(this, {
      max,
      min,
      ratio: max,
      wait: 4000,
      calm: 0,
      from: null,
      wasted: 0,
      until: 0,
      climbed: -1e9,
      long: false,
    })
    this.clear()
  }
  clear() {
    this.sum = this.count = 0
  }
  // Changes the most it may draw, and starts from there.
  limit(max) {
    Object.assign(this, { max, ratio: max, calm: 0, from: null, wasted: 0, until: 0 })
    this.clear()
  }
  // ms is how long the last frame took, now is the time and gap is how long a frame is meant to take, all in ms.
  // True if `ratio` changed.
  frame(ms, now, gap = GAP) {
    // One long gap means the tab was in the background, or something was loading. One after another is a very slow computer.
    const alone = ms > 150 && !this.long
    this.long = ms > 150
    if (alone || ms > 1000) return false
    this.sum += ms
    this.count++
    if (this.sum < 500 || this.count < 8) return false
    const pace = (this.sum / this.count) * (GAP / gap)
    this.clear()
    return pace > LATE ? this.drop(pace, now) : this.rest(pace, now)
  }
  drop(pace, now) {
    this.calm = 0
    if (now < this.until) return false
    // Did the last drop buy anything?
    if (this.from) {
      if (pace > this.from.pace * 0.95) this.wasted++
      else this.wasted = 0
      if (this.wasted >= 4) {
        const back = this.from.start
        this.from = null
        this.wasted = 0
        this.until = now + 30000
        return this.set(back)
      }
    }
    // Sharpened too far a moment ago: wait longer before trying that again.
    if (now - this.climbed < 5000) this.wait = Math.min(120000, this.wait * 2)
    if (this.ratio <= this.min) return false
    this.from = { pace, start: this.wasted ? this.from.start : this.ratio }
    return this.set(this.ratio * (pace > VERY ? 0.78 : 0.88))
  }
  rest(pace, now) {
    this.from = null
    this.wasted = 0
    if (pace > EASY || this.ratio >= this.max) {
      this.calm = 0
      return false
    }
    this.calm ||= now
    if (now - this.calm < this.wait) return false
    this.calm = 0
    this.climbed = now
    return this.set(this.ratio * 1.08)
  }
  set(ratio) {
    const next = Math.max(this.min, Math.min(this.max, ratio)),
      changed = next !== this.ratio
    this.ratio = next
    return changed
  }
}
