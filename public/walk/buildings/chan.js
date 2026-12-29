// The Chan Shun Concert Hall: the tall drum of the Chan Centre for the Performing Arts. The rest of the building is drawn
// from its scanned roof, like any other building. The drum's outline is the tight line round the scanned edge of its high
// roof, which takes off the scan's stair-steps and is never more than 1.2 m outside it. Where the drum stands on the edge
// of the building, that line is UBC's map outline itself. The height is the scan's. The scan does not show an exact
// circle: the drum is 45 m by 47 m, and it curves more tightly on some sides than others.
// Read off two photographs (docs/BUILDING.md has the links): pale concrete below, a band of silvery metal round the top
// quarter, and a flat ring that stands out at the top like a brim. How tall the band is, how far the ring stands out and
// every colour are guessed. The small blocks under the ring and the climbing plants on the concrete are left out.
//
// along is metres east and across is metres south, from the middle of the drum's roof. Heights are the world's own.
import { made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [-188.7 + e, -466 + s]
// The drum is the one large piece of the scanned roof.
export const rest = p => p.size < 1000

// The first 12 corners are on the outside of the building, where the wall comes down to the ground.
const OUTSIDE = 12,
  HALL = [
    [21.9, -11.4],
    [22.3, -9.8],
    [22.5, -7.3],
    [22.3, -4.4],
    [21, 0.8],
    [18.7, 5.6],
    [17.2, 7.8],
    [13.8, 11.9],
    [10, 15.5],
    [3.4, 20.1],
    [-1.5, 22.3],
    [-6.6, 23.5],
    [-14.1, 22.9],
    [-17.6, 20.1],
    [-19.3, 18.3],
    [-21.4, 15.4],
    [-22, 13.3],
    [-22.3, 10.1],
    [-22.3, 8.1],
    [-21.7, 4.8],
    [-20.9, 1.2],
    [-19.4, -2.9],
    [-15.4, -9.7],
    [-6.5, -20.6],
    [-1.5, -23.2],
    [3.3, -24.1],
    [10.8, -22.6],
    [12.7, -22.1],
    [17.3, -19],
    [20.1, -15.1],
  ]
const TOP = 104.89, // the scanned roof
  LIP = 0.45, // how far the wall stands up past it, as on every other flat roof
  BAND = 99.4, // where the metal starts: about the top quarter
  BRIM = 1.2, // how far the ring at the top stands out
  THICK = 0.35,
  UNDER = 87.5 // just below the lowest roof that meets the drum
const concrete = made(TEXTURE.concrete, [1.3, 1.23, 1.16], { seed: 0.5 }),
  SILVER = [0.55, 0.57, 0.6],
  RING = [0.5, 0.5, 0.49],
  ROOF = [0.089, 0.088, 0.085]

export function build(kit) {
  const walls = sides(HALL).map(([a, b]) => {
    const run = Math.hypot(b[0] - a[0], b[1] - a[1])
    return { a, b, run, out: [-(b[1] - a[1]) / run, (b[0] - a[0]) / run, 0] }
  })
  // Each corner moved out (or in) by so many metres, square to both of its walls.
  const moved = d =>
    walls.map((w, i) => {
      const v = walls.at(i - 1),
        k = d / (1 + w.out[0] * v.out[0] + w.out[1] * v.out[1])
      return [w.a[0] + (w.out[0] + v.out[0]) * k, w.a[1] + (w.out[1] + v.out[1]) * k]
    })
  // Where the wall turns only a little, shade it as a curve, not as flat pieces.
  const shared = (w, v) => {
    const s = [w.out[0] + v.out[0], w.out[1] + v.out[1]],
      l = Math.hypot(...s)
    return l > 1.93 ? [s[0] / l, s[1] / l, 0] : w.out
  }
  const outside = p => HALL.indexOf(p) < OUTSIDE,
    level = (points, up) => kit.face(kit.start(points).flat[1] > 0 === up ? points : [...points].reverse(), RING),
    [rim, back] = [moved(BRIM), moved(-0.3)],
    tall = TOP + LIP,
    under = tall - THICK,
    up = y => y - kit.b.floor + 21.5
  let from = 0
  walls.forEach((w, i) => {
    const { a, b, run } = w,
      j = (i + 1) % walls.length,
      low = outside(a) || outside(b) ? Math.min(kit.ground(...a), kit.ground(...b)) - 0.6 : UNDER,
      [left, right] = [shared(w, walls.at(i - 1)), shared(w, walls[j])],
      round = [left, right, right, left],
      piece = (y0, y1) => [
        [...a, y0],
        [...b, y0],
        [...b, y1],
        [...a, y1],
      ],
      at = (y0, y1) => [
        [from, y0],
        [from + run, y0],
        [from + run, y1],
        [from, y1],
      ]
    kit.panel(piece(low, BAND), concrete, at(up(low), up(BAND)), [run, BAND - low, BAND - low + 0.5, run], round)
    // The metal has a rib every 0.45 m round the drum.
    kit.face(piece(BAND, under), SILVER, { kind: KIND.metal, at: at(BAND, under), normals: round })
    // The ring at the top: its underside, its edge, its top and the back of the wall behind it.
    level(
      [
        [...a, under],
        [...b, under],
        [...rim[j], under],
        [...rim[i], under],
      ],
      false,
    )
    kit.strip(rim[i], rim[j], under, tall, RING)
    level(
      [
        [...back[i], tall],
        [...back[j], tall],
        [...rim[j], tall],
        [...rim[i], tall],
      ],
      true,
    )
    kit.strip(back[j], back[i], TOP - 0.25, tall, RING)
    from += run
  })
  kit.lid(HALL, TOP, ROOF, { kind: KIND.gravel })
  // The dark line on the ground, along the outside only. The rest of this ring is indoors.
  kit.grounded([...HALL.slice(0, OUTSIDE + 1), [0, 0]])
}
