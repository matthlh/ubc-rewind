// Buchanan Tower: two thin wings of offices, one each side of a taller, longer spine that sticks out at both ends. The
// outline is the campus map's, and the heights of the wings and the spine are the height scan's. The 13 rows of windows
// are UBC's count of floors, spread evenly up the wings. The ribs up the long sides, the strip of paired windows between
// two bare piers at each end, and the plain top are read off two photographs. Every size and spacing of those is guessed
// (docs/BUILDING.md).
//
// along is metres down the long side that faces north-north-west, from its western corner. across is metres from that
// side towards the opposite one. Heights are the world's own.
import { between, made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [-91.97 + 0.8819 * e + 0.4715 * s, -342.78 - 0.4715 * e + 0.8819 * s]

// How far the strip of windows at each end stands back between its piers, and where it starts and stops.
const BACK = 0.5,
  STRIP = [9.7, 13.5]
// The map's outline, corner by corner, with the strip at each end let into it.
const OUTLINE = [
  ...[
    [33.78, 5.52],
    [33.77, 0],
    [0, 0],
    [0, 5.39],
    [1.09, 5.35],
    [1.1, 6.73],
    [-3.35, 6.73],
  ],
  ...[
    [-3.36, STRIP[0]],
    [-3.36 + BACK, STRIP[0]],
    [-3.37 + BACK, STRIP[1]],
    [-3.37, STRIP[1]],
  ],
  ...[
    [-3.38, 16.5],
    [0.94, 16.43],
    [0.97, 17.45],
    [-0.12, 17.49],
    [-0.1, 23.14],
    [33.67, 23.14],
    [33.72, 17.65],
    [32.81, 17.67],
    [32.78, 16.65],
    [36.86, 16.57],
  ],
  ...[
    [36.85, STRIP[1]],
    [36.85 - BACK, STRIP[1]],
    [36.83 - BACK, STRIP[0]],
    [36.83, STRIP[0]],
  ],
  ...[
    [36.82, 6.77],
    [32.62, 6.78],
    [32.63, 5.53],
  ],
]
export const base = OUTLINE
const corners = (...list) => list.map(i => OUTLINE[i]),
  NORTH = corners(0, 1, 2, 3, 4, 5, 26, 27),
  SPINE = corners(5, 6, 7, 8, 9, 10, 11, 12, 19, 20, 21, 22, 23, 24, 25, 26),
  SOUTH = corners(12, 13, 14, 15, 16, 17, 18, 19)

const FLOOR = 84.35,
  // The scan has one wing's roof at 126.16 and the other's at 126.18.
  WING = 126.17,
  TOP = 131.19,
  STOREY = (WING - FLOOR) / 13,
  CONCRETE = [1.22, 1.21, 1.18],
  GLASS = { glass: [1, 0.97, 0.9], frame: 0.08, storey: STOREY, seed: 0.34 }

const bare = made(TEXTURE.concrete, CONCRETE, { seed: 0.34 }),
  // The long sides: a narrow window between each pair of ribs.
  offices = made(TEXTURE.concrete, CONCRETE, { win: [0.5, 0.52, 0.26, 0.4], bay: 1.535, ...GLASS }),
  // Each end: two windows side by side on every floor.
  pair = made(TEXTURE.concrete, CONCRETE, { win: [0.72, 0.6, 0.22, 0.25], bay: 1.9, ...GLASS }),
  dark = made(TEXTURE.panel, [0.34, 0.34, 0.35], { seed: 0.34 }),
  GRAVEL = [0.13, 0.12, 0.13]

const long = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]),
  // Past the ends of the wings there is only the spine.
  past = ([e]) => e < -1 || e > 34.5,
  set = ([e]) => (e > -3.2 && e < -2) || (e > 35.5 && e < 36.6)

// Concrete ribs standing out from a wall, one at each edge of a bay.
function ribs(kit, a, b, y0, y1, bays, wide = 0.26, deep = 0.35) {
  const run = long(a, b),
    out = [(-(b[1] - a[1]) / run) * deep, ((b[0] - a[0]) / run) * deep],
    off = p => [p[0] + out[0], p[1] + out[1]]
  for (let k = 0; k <= bays; k++) {
    const at = Math.min(run - wide / 2, Math.max(wide / 2, (k * run) / bays)),
      p = between(a, b, (at - wide / 2) / run),
      q = between(a, b, (at + wide / 2) / run)
    kit.wall(p, off(p), y0, y1, bare)
    kit.wall(off(p), off(q), y0, y1, bare)
    kit.wall(off(q), q, y0, y1, bare)
  }
}

export function build(kit) {
  const foot = (a, b) => Math.min(kit.ground(...a), kit.ground(...b)) - 0.5
  for (const [a, b] of sides(OUTLINE)) {
    const low = foot(a, b)
    if (past(a) || past(b)) {
      // An end of the spine: the strip of windows with a dark panel above it, or a bare pier.
      if (set(a) && set(b)) {
        kit.wall(a, b, low, FLOOR, bare)
        kit.wall(a, b, FLOOR, WING, pair)
        kit.wall(a, b, WING, TOP - 0.6, dark)
        kit.wall(a, b, TOP - 0.6, TOP, bare)
      } else kit.wall(a, b, low, TOP, bare)
    } else if (long(a, b) < 20) {
      // The short ends of the wings, and the steps where a wing meets the spine.
      kit.wall(a, b, low, WING, bare)
    } else {
      kit.wall(a, b, low, FLOOR, bare)
      kit.wall(a, b, FLOOR, WING, offices)
      ribs(kit, a, b, low, WING, Math.round(long(a, b) / offices.bay))
    }
  }
  // The long sides of the spine, where they show above the wings.
  kit.wall(OUTLINE[26], OUTLINE[5], WING, TOP, bare)
  kit.wall(OUTLINE[12], OUTLINE[19], WING, TOP, bare)

  kit.lid(NORTH, WING, GRAVEL, { kind: KIND.gravel })
  kit.lid(SOUTH, WING, GRAVEL, { kind: KIND.gravel })
  kit.lid(SPINE, TOP, [0.1, 0.1, 0.09], { kind: KIND.gravel })
  // Something about 0.8 m high stands in one corner of each wing's roof in the scan.
  kit.box(30.6, 33.4, 2.2, 5.2, WING, WING + 0.8, [0.36, 0.36, 0.36], { under: null })
  kit.box(0.3, 3.8, 17.9, 21.4, WING, WING + 0.8, [0.36, 0.36, 0.36], { under: null })
}
