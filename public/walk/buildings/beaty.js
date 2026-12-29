// The Beaty Biodiversity Centre: only the long, low glass pavilion that stands by itself beside Main Mall, with the main
// door at its north end. Tall dark glass, a row of slim concrete columns in front of it down each long side, and a thin
// flat roof that reaches out past the columns. The taller block behind it is drawn from its scanned roofs, like any other
// building. The pavilion's outline and height come from the campus map and the height scan, and the colour of the top of
// its roof from the roof scan. The glass, the columns and the roof's edge follow two photographs (docs/BUILDING.md has
// the links), and every size and distance among them is guessed. Nothing inside it is shown.
//
// along is metres east, away from Main Mall, and across is metres south, from the pavilion's north-west corner. Heights
// are the world's own.
import { glazed, made, rect, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [94.58 + 0.882 * e + 0.4712 * s, 230.1 - 0.4712 * e + 0.882 * s]
// The pavilion is the one large piece of the scanned roof on the Main Mall side.
export const rest = p => !(p.size > 600 && p.box[1] < 135)

// Its outline on the map, taken as the line of the glass: 55.2 m long, 13.15 m wide at the north end and 13.34 m at the
// south.
const LONG = 55.15,
  wide = s => 13.15 + (0.19 * s) / LONG,
  // The outline, or a line this far outside it.
  round = (d = 0) => [
    [-d, -d],
    [wide(0) + d, -d],
    [wide(LONG) + d, LONG + d],
    [-d, LONG + d],
  ]
const TOP = 99.7,
  UNDER = TOP - 0.35,
  OUT = 1.2, // from the glass to the middle of a column
  EAVE = 1.8, // from the glass to the edge of the roof
  THICK = 0.4,
  COLUMNS = 12, // down each long side
  PALE = [0.56, 0.56, 0.54],
  // As the roof scan saw it from above.
  DARK = [0.081, 0.075, 0.069]
const column = k => ((k + 0.5) * LONG) / COLUMNS
export const posts = Array.from({ length: COLUMNS }, (_, k) => column(k)).flatMap(s => [
  [-OUT, s, THICK / 2],
  [wide(s) + OUT, s, THICK / 2],
])

const concrete = made(TEXTURE.concrete, [1.02, 1.01, 0.98], { seed: 0.5 }),
  glass = glazed({ bay: 2.3, storey: 7, frame: 0.2, glass: [0.55, 0.63, 0.66] })

export function build(kit) {
  kit.grounded(round())
  for (const [a, b] of sides(round())) kit.wall(a, b, Math.min(kit.ground(...a), kit.ground(...b)) - 0.5, UNDER, glass)
  for (const [e, s, r] of posts)
    for (const [a, b] of sides(rect(e - r, e + r, s - r, s + r)))
      kit.wall(a, b, kit.ground(e, s) - 0.5, UNDER, concrete)
  // The roof: dark on top, pale at its edge and underneath.
  kit.slab(round(EAVE), UNDER, TOP, PALE, { top: DARK, kind: KIND.gravel })
}
