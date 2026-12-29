// Which doors have tape across them, and the shape of it. No drawing here, so it can be tested without a browser.
import { sizeOf } from './doors-logic.js'

export const NEAR = 40 // metres. Further off, the tape is not drawn

const WIDE = 0.11, // metres across the strip. Real tape is 0.075, which is hard to see from a few steps away
  OVER = 0.05, // how far past the opening it goes, onto the frame
  LOW = 0.55, // where it is stuck on, up from the ground and down from the top of the door
  STRIPE = 0.13, // how long each black stripe is, and the yellow between them
  SLANT = 0.08 // how far the top of a stripe is ahead of its bottom

// Every door you can't go through, with the size of it. Only a building with an inside has doors that open.
export const taped = buildings =>
  buildings
    .filter(b => !b.indoors)
    .flatMap(b =>
      b.doors.map(d => ({ x: d.x, y: d.y, z: d.z, nx: d.nx, nz: d.nz, year: b.year, size: sizeOf(b, d.main) })),
    )

// The two strips that cross over a door, seen from outside. x is from its middle and y from the ground. Each has the corners of
// the yellow band and of every black stripe on it, going round from the bottom left.
export function strips({ wide, high }) {
  const half = wide / 2 + OVER
  return [
    [LOW, high - LOW],
    [high - LOW, LOW],
  ].map(([from, to]) => {
    const long = Math.hypot(half * 2, to - from),
      ux = (half * 2) / long,
      uy = (to - from) / long,
      // s along the strip from its left end, t across it from its middle.
      at = (s, t) => [-half + ux * s - uy * t, from + uy * s + ux * t],
      box = (a, b, slant) => [at(a, -WIDE / 2), at(b, -WIDE / 2), at(b + slant, WIDE / 2), at(a + slant, WIDE / 2)],
      stripes = []
    for (let s = STRIPE / 2; s + STRIPE + SLANT < long; s += STRIPE * 2) stripes.push(box(s, s + STRIPE, SLANT))
    return { band: box(0, long, 0), stripes }
  })
}
