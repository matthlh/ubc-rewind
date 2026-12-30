// Which doors have tape across them, which have cones too, and the shape of the tape. No drawing here, so it can be tested
// without a browser.
import { quiet } from '../art/quiet.js'
import { buildingsNear, inside } from './campus.js'
import { lived, sizeOf } from './doors-logic.js'

export const NEAR = 40 // metres. Further off, the tape and the cones are not drawn

const WIDE = 0.11, // metres from the bottom of the strip to the top. Real tape is 0.075, which is hard to see from a few steps away
  OVER = 0.05, // how far past the opening it goes, onto the frame
  UP = 1.1, // how high its middle is: between your waist and your chest
  STRIPE = 0.13, // how long each black stripe is, and the yellow between them
  SLANT = 0.08, // how far the top of a stripe is ahead of its bottom
  LARGE = 800, // square metres of ground a building covers before its main doors get cones
  ROUND = 0.18, // half the width of a cone
  // Where a cone may stand, the best first: this far to the side of the opening, and this far out from the wall.
  STANDS = [0.35, 0.2].flatMap(beside => [0.75, 1, 1.25].map(out => [beside, out]))

// How much ground a building covers, in square metres, less its courtyards.
const ring = points =>
  Math.abs(
    points.reduce((sum, p, i) => {
      const q = points[(i + 1) % points.length]
      return sum + p.x * q.y - q.x * p.y
    }, 0) / 2,
  )
export const covers = b =>
  b.polys.reduce((sum, [outside, ...holes]) => sum + ring(outside) - holes.reduce((s, h) => s + ring(h), 0), 0)
// Cones only stand at the way into a large building that nobody lives in. One at every side door and shed would be clutter.
// None stand near an Indigenous work or one of the places in quiet.js.
const large = b => !lived(b) && covers(b) >= LARGE

// Every door you can't go through, with the size of it. Only a building with an inside has doors that open.
export const taped = buildings =>
  buildings
    .filter(b => !b.indoors)
    .flatMap(b => {
      const big = large(b)
      return b.doors.map(d => ({
        ...{ x: d.x, y: d.y, z: d.z, nx: d.nx, nz: d.nz },
        ...{ year: b.year, size: sizeOf(b, d.main), cones: Boolean(d.main) && big && !quiet(d.x, d.z) },
      }))
    })

// Whether a cone can stand here: none of it in a wall, such as where the wall turns a corner beside the door, and not in a quiet
// place, which may start between the door and the cone.
const stands = (x, z, buildings) =>
  !quiet(x, z) &&
  [
    [0, 0],
    [ROUND, 0],
    [-ROUND, 0],
    [0, ROUND],
    [0, -ROUND],
  ].every(([i, j]) => !buildingsNear(buildings, x + i, z + j).some(b => inside(b, x + i, z + j)))
// Where the two cones of a door stand, as [x, z]: one on each side, clear of the way out. A lone cone looks like a mistake, so
// where only one fits there are none.
export function conesAt({ x, z, nx, nz, size }, buildings) {
  const spots = [-1, 1].map(side =>
    STANDS.map(([beside, out]) => {
      const along = side * (size.wide / 2 + beside)
      return [x + nx * out + nz * along, z + nz * out - nx * along]
    }).find(spot => stands(...spot, buildings)),
  )
  return spots.every(Boolean) ? spots : []
}

// The level strip across a door, seen from outside. x is from its middle and y from the ground. It has the corners of the
// yellow band and of every black stripe on it, going round from the bottom left.
export function strip({ wide }) {
  const half = wide / 2 + OVER,
    low = UP - WIDE / 2,
    top = UP + WIDE / 2,
    box = (a, b, slant) => [
      [a, low],
      [b, low],
      [b + slant, top],
      [a + slant, top],
    ],
    // As many stripes as fit, with the same yellow left over at both ends.
    count = Math.floor((half * 2 - STRIPE - SLANT) / (STRIPE * 2)) + 1,
    first = -((count * 2 - 1) * STRIPE + SLANT) / 2,
    stripes = Array.from({ length: count }, (_, i) => first + i * STRIPE * 2).map(x => box(x, x + STRIPE, SLANT))
  return { band: box(-half, half, 0), stripes }
}
