// The Great Hall of the Museum of Anthropology: six rows of concrete posts and beams, each row taller and narrower than the
// one behind it, with tall glass between them. The rest of the museum is drawn from its scanned roof, like any other
// building. The width and height of each row come from the height scan, and the longest beam comes out at the 55 m it is
// known to be. How the posts and glass stand is from photographs (docs/BUILDING.md has the links).
// This is only the building. The works inside and outside it are not shown here.
//
// along is metres towards the sea and across is metres to the right as you walk that way. Heights are the world's own.
import { glazed, made, sides, TEXTURE } from './kit.js'

export const place = (u, v) => [-560 - 0.9229 * u + 0.385 * v, -428 - 0.385 * u - 0.9229 * v]
// The hall is the one large piece of the scanned roof on the side by the sea.
export const rest = p => !(p.size > 600 && p.box[0] < -555)

// Each row: how far out its front is, where its beam starts and ends, and the top of the beam.
const ROWS = [
  [2.4, -11.4, 9.6, 85.3],
  [-1.2, -15.2, 14.6, 83.8],
  [-4.8, -18.4, 18.4, 82.2],
  [-8.4, -21.6, 21.8, 80.7],
  [-12, -25.6, 24.8, 79.3],
  [-15.6, -28, 27, 77.9],
]
const TALL = 1.75,
  DEEP = 2.1,
  REACH = 4 // how far a beam sticks out past its posts
const concrete = made(TEXTURE.concrete, [1, 0.98, 0.93], { seed: 0.5 }),
  glass = glazed({ bay: 2.1, storey: 3.1, frame: 0.3, glass: [0.75, 0.85, 0.85] }),
  PALE = [0.44, 0.43, 0.4],
  PANES = [0.1, 0.125, 0.135]

const block = (kit, u0, u1, v0, v1, y0, y1) => {
  const ring = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  for (const [a, b] of sides(ring)) kit.wall(a, b, y0, y1, concrete)
  kit.lid(ring, y1, PALE)
  kit.boards(ring, y0, concrete)
}

export function build(kit) {
  const foot = (...at) => Math.min(...at.map(p => kit.ground(...p))) - 0.5
  ROWS.forEach(([u, v0, v1, y], i) => {
    const under = y - TALL,
      [p0, p1] = [v0 + REACH, v1 - REACH],
      next = ROWS[i + 1]
    block(kit, u - DEEP, u, v0, v1, under, y)
    for (const [a, b] of [
      [p0 - 0.45, p0 + 0.45],
      [p1 - 0.45, p1 + 0.45],
    ])
      block(kit, u - 1.5, u - 0.1, a, b, foot([u, a], [u, b]), under)
    const g = u - 0.8,
      // Seen from the sea, the higher v is on the left.
      pane = (b, a, head) => kit.wall(a, b, foot(a, b), head, glass)
    if (!i) {
      pane([g, p0], [g, p1], under)
      const [a, b] = [
        [g + 0.12, p0],
        [g + 0.12, p1],
      ]
      kit.strip(b, a, 73, 73.45, PALE)
    }
    if (!next) return
    const h = next[0] - 0.8,
      low = next[3] - TALL,
      [q0, q1] = [next[1] + REACH, next[2] - REACH]
    // Back along each side to the next row, then out to its post.
    pane([h, p0], [g, p0], low)
    pane([g, p1], [h, p1], low)
    pane([h, q0], [h, p0], low)
    pane([h, p1], [h, q1], low)
    // The glass roof between this beam and the next, and the wall under this beam above it.
    kit.face(
      [
        [u - DEEP, p0, under],
        [u - DEEP, p1, under],
        [next[0], p1, next[3] - 0.3],
        [next[0], p0, next[3] - 0.3],
      ].reverse(),
      PANES,
    )
    for (const [v, way] of [
      [p0, 1],
      [p1, -1],
    ]) {
      const side = [
        [h, v, low],
        [u - DEEP, v, low],
        [u - DEEP, v, under],
        [h, v, next[3] - 0.3],
      ]
      kit.face(way > 0 ? side : side.reverse(), PANES)
    }
  })
  // From the last row back to the rest of the museum.
  const [u, v0, v1, y] = ROWS.at(-1)
  kit.lid(
    [
      [u - 3, v0],
      [u - DEEP + 0.1, v0],
      [u - DEEP + 0.1, v1],
      [u - 3, v1],
    ],
    y - 0.4,
    PALE,
  )
}
