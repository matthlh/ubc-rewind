// How far along each thing the guide asks for is, from 0 to 1. No drawing here, so it can be tested without a browser.
import { clamp } from '../engine/maths.js'

export const WALK = 18 // metres to walk before the next thing

// Adds up what you really walk. A jump on the map, or being put somewhere, is no walk.
export function walker(most = WALK) {
  let last = null,
    sum = 0
  return ({ x, z }) => {
    const d = last ? Math.hypot(x - last.x, z - last.z) : 0
    last = { x, z }
    if (d < 3) sum += d
    return clamp(sum / most)
  }
}
// Getting nearer to something. It never goes back while you look around, and stops short of full: being there is not doing it.
export function nearing(reach = 1.6, most = 0.85) {
  let from = 0,
    best = 0
  return d => {
    from ||= Math.max(d, reach + 1)
    best = Math.max(best, clamp((from - d) / (from - reach)) * most)
    return best
  }
}
