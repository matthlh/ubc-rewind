// How far along each thing the guide asks for is, from 0 to 1. No drawing here, so it can be tested without a browser.
import { clamp } from '../engine/maths.js'

export const WALK = 18 // metres to walk before the next thing

// Adds up what you really walk. A jump on the map, or being put somewhere, is no walk, and nor is a ride: onFoot is whether
// your own legs are doing it.
export function walker(most = WALK) {
  let last = null,
    sum = 0
  return ({ x, z }, onFoot = true) => {
    const d = last ? Math.hypot(x - last.x, z - last.z) : 0
    last = { x, z }
    if (onFoot && d < 3) sum += d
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
// Only a real throw counts. from and count are how many things you have thrown, then and now, so letting go is not enough.
export const threw = (from, count) => (count > from ? 1 : 0)
// The basketball a step means: the nearest one to you that nobody holds, out of those within reach of home. Or null.
export function findBall(list, home, reach, me) {
  let best = null,
    least = Infinity
  for (const o of list) {
    if (o.kind !== 'basketball' || o.by || Math.hypot(o.x - home[0], o.z - home[1]) > reach) continue
    const d = Math.hypot(o.x - me.x, o.z - me.z)
    if (d >= least) continue
    least = d
    best = o
  }
  return best
}
