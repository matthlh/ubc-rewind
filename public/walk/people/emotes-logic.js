// Which emote the mouse is pointing at, and what letting go of the key does. No page here, so it can be tested by itself.
import { TAU } from '../engine/maths.js'

export const FAR = 90 // pixels from the middle that the mouse can get, so turning round is as quick from anywhere
const TAP = 250, // ms. A shorter press than this only opens the wheel
  ENOUGH = 26, // how far the mouse has to go before it counts
  BACK = 12 // and how near the middle it has to come again to choose nothing

// Which of n places around the circle x, y points at, from the top and clockwise, or -1 for none. now is the one before.
export function aimed(x, y, n, now = -1) {
  const d = Math.hypot(x, y)
  if (d < ENOUGH) return d < BACK ? -1 : now
  return (Math.round((Math.atan2(x, -y) / TAU) * n) + n) % n
}

// The key came up after this many ms: 'pick' what is chosen, 'stay' open for a click, or 'close' with nothing picked.
export const letGo = (ms, chosen) => (chosen >= 0 ? 'pick' : ms < TAP ? 'stay' : 'close')
