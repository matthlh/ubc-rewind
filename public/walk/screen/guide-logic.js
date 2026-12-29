// A new player's first day: which errand comes next, how far along it is, and what ticks it off. No drawing here, so it can be
// tested without a browser. guide.js says how things stand, several times a second:
//   guide, ball, bike, nest   metres to the guide's place by the E, the free basketball, the nearest free bike and the Nest's
//                             door. Infinity if there is none
//   holding, ride             what you hold and what you ride, or null
//   thrown, fives             how many things you have thrown, and high fives you have swung at
//   app                       'map' or 'photos' while that is open on the phone, 'other' for anything else on it, or ''
//   led                       whether the light is on the Nest
//   missing                   whether Photos shows a building with a view nobody has sent yet
//   busy                      whether something covers the walk, and the card with it
import { clamp } from '../engine/maths.js'
import { CARDS, SKIPPED } from './guide-cards.js'
import { THERE } from './waypoint-logic.js'

// Where the guide stands. By the E it is between that and everyone who starts, a few steps from the nearest of them. By the Nest it is beside the main door, which is where Show the way leads. yaw is the way they face while nobody is
// near, and name what the light there is called.
export const STOPS = {
  e: { x: 132.1, z: 373.5, yaw: -2.83, name: 'The E' },
  nest: { x: 213.2, z: -78.3, yaw: 3.14, name: 'AMS Student Nest' },
}
export const TALK = 4.5, // metres from the guide that finish the first card: close enough to talk
  BESIDE = 3.2, // metres from the guide that count as being with them
  SHORT = 100 // metres to a bike that is still worth the walk
const TICKED = 1.15, // seconds a finished card stays
  GONE = 4 // seconds without a ball or a bike before the card for it is left out

// Getting nearer to something. It stops short of full: being there is not doing it.
export const closer = (from, now, reach = 1.6, most = 0.85) =>
  Number.isFinite(from) ? clamp((from - now) / (Math.max(from, reach + 1) - reach)) * most : 0

const BALL = 'basketball'
// How far along each card is, from 0 to 1. was is how things stood when it came.
const DOING = {
  'walk-to-guide': (was, now) => (now.guide <= TALK ? 1 : closer(was.guide, now.guide, TALK, 1)),
  'pick-up-basketball': (was, now) => (now.holding === BALL ? 1 : closer(was.ball, now.ball)),
  // Only a real throw. Putting it down is not one.
  'throw-basketball': (was, now) => (now.thrown > was.thrown ? 1 : 0),
  'high-five': (was, now) => (now.fives > was.fives ? 1 : 0),
  'open-map': (was, now) => (now.app === 'map' ? 1 : now.app ? 0.5 : 0),
  // Already there, there is no way to show.
  'show-way-to-nest': (was, now) => (now.led || now.nest <= THERE ? 1 : 0),
  'take-bike': (was, now) => (now.ride === 'bike' ? 1 : closer(was.bike, now.bike)),
  // On a bike, on foot, or on anything else.
  'ride-to-nest': (was, now) => (now.nest <= THERE ? 1 : closer(was.nest, now.nest, THERE, 1)),
  'choose-photo-building': (was, now) => (now.missing ? 1 : now.app === 'photos' ? 0.5 : 0),
}
const noBall = now => now.holding !== BALL && !Number.isFinite(now.ball)
// Cards you can't do from here, so the day goes on without them.
const CANT = {
  'pick-up-basketball': noBall,
  'throw-basketball': noBall,
  'take-bike': now => now.ride !== 'bike' && (now.bike > SHORT || now.nest <= THERE),
}

export class FirstDay {
  constructor() {
    this.at = -1
    this.ticked = new Set() // the ids of the cards you have done
  }
  get on() {
    return this.at >= 0
  }
  get card() {
    return CARDS[this.at] ?? null
  }
  // Whether you have done the last errand, which is what gives the hoodie. It may be ticked off without its card coming up.
  get finished() {
    return this.ticked.has(CARDS.at(-2).id)
  }
  // The card whose words fit just now. Put the ball down and you have to pick it up again before you can throw it.
  says(now) {
    const { card } = this
    if (card.last && !this.finished) return SKIPPED
    return card.id === 'throw-basketball' && now.holding !== BALL
      ? CARDS.find(c => c.id === 'pick-up-basketball')
      : card
  }
  start(now) {
    this.ticked.clear()
    this.picked = null // how things stood when you picked the ball up
    this.show(0, now)
  }
  stop() {
    this.at = -1
  }
  // Past every errand that is left, to the card that asks what you want next.
  skip(now) {
    this.show(CARDS.length - 1, now)
  }
  // Goes to card i, past any that are done already or can't be done.
  show(i, now) {
    for (; !CARDS[i].last; i++) {
      const { id } = CARDS[i]
      this.was = this.picked && id === 'throw-basketball' ? { ...now, thrown: this.picked.thrown } : now
      if (DOING[id](this.was, now) >= 1) this.tick(id, now)
      else if (!this.leave(id, now)) break
    }
    Object.assign(this, { at: i, full: 0, done: false, told: false, gone: 0, left: TICKED })
  }
  leave(id, now) {
    // Never having had the ball, there is nothing to throw.
    return (id === 'throw-basketball' && !this.ticked.has('pick-up-basketball')) || Boolean(CANT[id]?.(now))
  }
  tick(id, now) {
    this.ticked.add(id)
    // You may well throw it before the card for that comes. That counts.
    if (id === 'pick-up-basketball') this.picked = now
  }
  // dt seconds on. Says what happened: 'done' when a card is, 'ticked' once you can see it, 'next' for another card, or ''.
  // The last card asks something, so it stays until you answer.
  step(now, dt) {
    const { card } = this
    if (!card || card.last) return ''
    if (!this.done) {
      this.full = Math.max(this.full, DOING[card.id](this.was, now))
      if (this.full >= 1) {
        this.done = true
        this.tick(card.id, now)
        return 'done'
      }
      this.gone = this.leave(card.id, now) ? this.gone + dt : 0
      if (this.gone > GONE) return (this.show(this.at + 1, now), 'next')
    }
    if (now.busy || !this.done) return ''
    if (!this.told) return ((this.told = true), 'ticked')
    if ((this.left -= dt) >= 0) return ''
    return (this.show(this.at + 1, now), 'next')
  }
}

// Whether a high five has got as far as the swing, from what someone's arms are doing: see hands() in pairs-logic.js. Holding a
// hand up is not one yet. Someone pulling away at the last moment is.
export const swung = plan => plan?.twist > 0.05 || plan?.twist < -0.2

// The basketball a card means: the nearest one to you that nobody holds, out of those within reach of home. Or null.
export function findBall(list, home, reach, me) {
  let best = null,
    least = Infinity
  for (const o of list) {
    if (o.kind !== BALL || o.by || Math.hypot(o.x - home.x, o.z - home.z) > reach) continue
    const d = Math.hypot(o.x - me.x, o.z - me.z)
    if (d >= least) continue
    least = d
    best = o
  }
  return best
}
