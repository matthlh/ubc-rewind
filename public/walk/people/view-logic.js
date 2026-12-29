// How much you see, the three ways to look at yourself, where the camera goes to look back at your face, and how it bobs as you
// walk. No drawing here.
import { WALK } from './pace.js'

// Degrees from top to bottom, on a wide screen and a tall one. A trial from 2026-12-29, to make campus feel less big and walking
// less fast. It was 66 and 78.
export const ANGLE = { wide: 60, tall: 72 }
export const angleFor = (width, height) => (width < height ? ANGLE.tall : ANGLE.wide)

// In the order V goes through them. The words are for the list in Settings on a phone, where it is called See yourself.
export const VIEWS = [
  ['first', 'Off'],
  ['behind', 'From behind'],
  ['front', 'From the front'],
]

// me.third is true whenever you see yourself, from either side. carry.js and volley.js turn it on for a while and put it back.
// me.front is true only while the camera is in front of you.
// held() is true while something you are doing needs the view from behind, or has a camera of its own. The side you chose waits.
export function makeView(me, held) {
  let front = false
  const view = {
    get now() {
      return !me.third ? 'first' : front ? 'front' : 'behind'
    },
    set(name) {
      me.third = name !== 'first'
      front = name === 'front'
      view.settle()
    },
    // What V does. While the view is held there is only one side to see yourself from.
    next() {
      if (held()) return void (me.third = !me.third)
      const i = VIEWS.findIndex(([name]) => name === view.now)
      view.set(VIEWS[(i + 1) % VIEWS.length][0])
    },
    // Every frame, before the camera is placed.
    settle() {
      me.front = me.third && front && !held()
    },
  }
  view.settle()
  return view
}

// Which way the camera looks, as a yaw. From the front that is back at you.
export const gazeOf = me => (me.front ? me.gaze : me.yaw)

// How far your eyes rise and fall with your steps, in metres. walked is how far those steps have taken you: add bobStep to it
// every frame. It is small, and no quicker at a run than at a walk: three times this, at four bobs a second, made a player dizzy.
// The camera only does it while it is your eyes, so not when you see yourself.
const BOB = 0.007,
  RATE = 2.3 // radians of the bob for each metre walked
export const bobStep = (speed, dt) => Math.min(speed, WALK) * dt
export const eyeBob = ({ walked, speed, seen, calm }) =>
  calm || seen ? 0 : Math.sin(walked * RATE) * BOB * Math.min(1, speed / WALK)

const FAR = 2.7, // metres from you
  ROOM = 1.6, // with less than this in front of you, it goes round to the side
  CLOSE = 0.75, // and never comes nearer than this if there is a way round
  STEP = Math.PI / 12,
  MOST = Math.PI * 0.75,
  // The mouse goes further up and down than this camera can: up would put it in the ground.
  UP = 0.32,
  DOWN = 0.8

// How much lower your face is than standing, in metres, so the camera in front goes down with you.
// Sitting is less on a chair and more on the ground, so this is in between.
export const SINK = { sit: 0.45, pet: 0.7, pushups: 0.9, lie: 1 }

// How far round from straight ahead there is room, in radians. free(a) is the metres free that way, and was where it is now.
// It stays on the side it is on, unless the other one is much closer.
export function wayRound(free, was) {
  let best = 0,
    most = free(0),
    least = Infinity
  if (most >= ROOM) return 0
  for (const side of [1, -1])
    for (let a = STEP; a <= MOST; a += STEP) {
      const far = free(a * side),
        cost = a - (side * was > 0 ? 1 : 0)
      if (far < ROOM) {
        // Nowhere has enough room yet, so remember where there is most.
        if (least === Infinity && far > most) {
          most = far
          best = a * side
        }
        continue
      }
      if (cost < least) {
        least = cost
        best = a * side
      }
      break
    }
  return best
}

// Where the camera goes to look back at you.
// at: the spot on you it looks at. room(dx, dz, most): metres free that way, up to most. low and high (x, z): how far down and up
// it may go there. was: how far round it is now. ease: how much of the way it moves this time, from 0 to 1.
export function facing({ at, yaw, pitch, room, low, high, was, ease }) {
  const tilt = pitch > 0 ? pitch * UP : pitch * DOWN,
    want = FAR * Math.cos(tilt),
    out = a => [-Math.sin(yaw + a), -Math.cos(yaw + a)],
    free = a => room(...out(a), FAR),
    to = wayRound(free, was),
    part = was + (to - was) * ease,
    // Going round past your nose would put it in your face, so then it cuts.
    round = free(part) < CLOSE ? to : part,
    [dx, dz] = out(round),
    flat = Math.min(want, Math.max(0.3, free(round))),
    x = at.x + dx * flat,
    z = at.z + dz * flat,
    y = Math.max(low(x, z), Math.min(high(x, z), at.y - Math.tan(tilt) * flat))
  return { x, y, z, yaw: yaw + round + Math.PI, pitch: Math.atan2(at.y - y, flat), round }
}
