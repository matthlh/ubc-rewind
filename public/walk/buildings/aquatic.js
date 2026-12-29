// The UBC Aquatic Centre: a folded white metal roof that comes down over a ribbon of glass. The outline and the roof heights
// come from the campus map and the height scan. Where the white dips and lifts along each side is read off photographs
// (docs/BUILDING.md has the links), so those points are close, not measured.
//
// along is metres east and across is metres south, from the north-west corner. Heights are the world's own.
import { glazed, made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [228 + 0.883 * e + 0.4695 * s, -263.2 - 0.4695 * e + 0.883 * s]

const WHITE = [0.8, 0.81, 0.82],
  UNDER = [0.62, 0.63, 0.64],
  VALLEY = 24,
  RIDGE = 52
// The roof is flat on the west, climbs to one long ridge, then slopes down to the east.
const roof = e =>
  e < VALLEY ? 96.3 : e < RIDGE ? 96.3 + ((e - VALLEY) / (RIDGE - VALLEY)) * 5.5 : 101.8 - ((e - RIDGE) / 38.5) * 3.9

// Going round from the south-west corner: the edge of the roof, the foot of the glass under it, how low the white comes
// down, and how high the glass goes.
const ROUND = [
  [[0.4, 73.8], [5, 68.5], 95.2, 93.6],
  [[VALLEY, 72.8], [24.3, 72], 90.9, 90.7],
  [[RIDGE, 69.1], [51.6, 65.8], 96.8, 95.3],
  [[74, 67.4], [73.8, 66.4], 92.7, 92.4],
  [[90.5, 66.3], [88, 63.5], 95, 93.4],
  [[90.4, 38], [89.6, 38], 92.5, 92.3],
  [[90.3, 14], [88.6, 14], 94.6, 93.6],
  [[90.2, 0], [89.2, 1], 93.4, 93.1],
  [[RIDGE, 0], [52, 0.9], 93, 92.8],
  [[VALLEY, 0], [24, 0.9], 92.5, 92.3],
  [[0, 0], [0.9, 0.9], 92.5, 92.3],
  [[0.25, 46], [1.1, 46], 91.6, 91.4],
]
export const base = ROUND.map(r => r[1])

const glass = glazed({ bay: 2.2, storey: 3.2, frame: 0.7, glass: [0.95, 1.05, 1.02] }),
  black = made(TEXTURE.concrete, [0.22, 0.22, 0.23], { seed: 0.6 })

export function build(kit) {
  const top = p => [...p, roof(p[0])]
  ROUND.forEach(([a, inA, foldA, headA], i) => {
    const [b, inB, foldB, headB] = ROUND[(i + 1) % ROUND.length],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      at = [
        [0, 0],
        [long, 0],
        [long, 8],
        [0, 8],
      ]
    kit.face([[...a, foldA], [...b, foldB], top(b), top(a)], WHITE, { kind: KIND.metal, at })
    // Underneath it folds back to the glass, in two flat pieces.
    kit.face(
      [
        [...inA, headA],
        [...inB, headB],
        [...b, foldB],
      ],
      UNDER,
      { kind: KIND.metal, at },
    )
    kit.face(
      [
        [...inA, headA],
        [...b, foldB],
        [...a, foldA],
      ],
      UNDER,
      { kind: KIND.metal, at: [at[0], at[2], at[3]] },
    )
    const sill = [inA, inB].map(p => Math.max(kit.ground(...p) + 0.3, 88.6)),
      foot = Math.min(kit.ground(...inA), kit.ground(...inB)) - 0.6
    kit.wall(inA, inB, foot, sill, black)
    kit.wall(inA, inB, sill, [headA, headB], glass)
  })
  const at = ring => ({ kind: KIND.metal, at: ring.map(([e, s]) => [s, e]) }),
    // Flat pieces between the folds, each with its corners on the edge of the roof.
    [sw, valleyS, ridgeS, , se, , , ne, ridgeN, valleyN, nw] = ROUND.map(r => r[0])
  for (const ring of [
    [sw, valleyS, valleyN, nw],
    [valleyS, ridgeS, ridgeN, valleyN],
    [ridgeS, se, ne, ridgeN],
  ])
    kit.face(ring.map(top), WHITE, at(ring))
  // The south edge bends a little between the ridge and the south-east corner.
  const bend = ROUND[3][0]
  kit.face([top(ridgeS), top(bend), top(se)], WHITE, at([ridgeS, bend, se]))
  // A low raised part on the flat side.
  const raised = [
    [4, 8],
    [21, 8],
    [21, 61],
    [4, 61],
  ]
  for (const [a, b] of sides(raised)) kit.strip(a, b, 96.2, 97.1, UNDER)
  kit.lid(raised, 97.1, [0.6, 0.61, 0.62], { kind: KIND.membrane })
}
