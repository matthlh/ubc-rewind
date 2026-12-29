// The Robert H. Lee Alumni Centre: a box of white glass fins with a bend in it, standing out over a set-back ground floor
// with a wooden ceiling. The outline and the height come from the campus map and the height scan. The height of each band
// is read off photographs (docs/BUILDING.md has the links).
//
// along is metres east and across is metres south, from the bend in the south side. Heights are the world's own.
import { glazed, made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [182.6 + 0.883 * e + 0.4695 * s, -36.6 - 0.4695 * e + 0.883 * s]

const BOX = [
    [-15.7, -20.7],
    [13.1, -20.8],
    [13.1, -19.2],
    [36, -19.2],
    [36.2, -3.3],
    [32.2, -3.2],
    [32.3, 8.8],
    [0, 0],
    [-15.6, 0.1],
  ],
  // The screen on top steps back on the north.
  SCREEN = [[-15.7, -18.6], [13.1, -18.6], [36, -18.6], ...BOX.slice(4)]
export const base = [
  [-13.2, -20.2],
  [12.8, -20.2],
  [12.8, -18.8],
  [35.4, -18.8],
  [35.4, -3.8],
  [31.4, -3.8],
  [31.4, 5.8],
  [0.4, -2.6],
  [-13.2, -2.5],
]
const FLOOR = 86.55,
  UNDER = 90.7,
  BAND = 98.9,
  ROOF = 102.2,
  WHITE = [0.78, 0.8, 0.8]
// The top edge climbs towards the south-west corner.
const top = ([e, s]) => (s > -15 && e < 0 ? 102.7 + (-e / 15.7) * 1.1 : 102.7)

const fins = made(TEXTURE.panel, [1.25, 1.3, 1.32], {
    win: [0.8, 0.95, 0.03, 0.22],
    ...{ kind: 4, bay: 0.75, storey: 4.1, frame: 0.9, glass: [0.72, 0.92, 0.98] },
  }),
  screen = made(TEXTURE.panel, [1.3, 1.34, 1.36], {
    win: [0.45, 0.97, 0.02, 0.1],
    ...{ kind: 4, bay: 0.75, storey: 3.6, frame: 1, glass: [1.8, 1.9, 1.9] },
  }),
  shop = glazed({ bay: 1.8, storey: 4.2, frame: 0.2 }),
  cedar = made(TEXTURE.cedar, [1.5, 1.25, 0.95], { seed: 0.3 }),
  plinth = made(TEXTURE.concrete, [0.8, 0.8, 0.8])

export function build(kit) {
  for (const [a, b] of sides(base)) {
    kit.wall(a, b, Math.min(kit.ground(...a), kit.ground(...b)) - 0.5, FLOOR + 0.1, plinth)
    kit.wall(a, b, FLOOR + 0.1, UNDER, shop)
  }
  kit.boards(BOX, UNDER, cedar)
  for (const [a, b] of sides(BOX)) {
    kit.wall(a, b, UNDER, BAND, fins)
    kit.strip(a, b, UNDER - 0.12, UNDER + 0.12, WHITE)
  }
  kit.lid(BOX, BAND, [0.42, 0.43, 0.43], { kind: KIND.membrane })
  for (const [a, b] of sides(SCREEN)) {
    kit.wall(a, b, BAND, [top(a), top(b)], screen)
    // The back of the screen, above the roof.
    kit.strip(b, a, ROOF - 0.05, [top(b), top(a)], WHITE)
  }
  kit.lid(SCREEN, ROOF, [0.42, 0.43, 0.43], { kind: KIND.gravel })
  kit.box(18, 31, -13, -4, ROOF, 104, [0.5, 0.51, 0.52], { kind: KIND.membrane })
}
