// Walter C. Koerner Library: a stone base, a long green glass front with fins standing off it, a glass vault over the middle
// with a white fan of steel in front of it, and a grey half-round stair tower at each end. The outline and heights come from
// the campus map and the height scan. The fins, the fan, the towers and the diamond windows on the back are from
// photographs (docs/BUILDING.md has the links), so how many there are is right or close and their exact places are not.
//
// along is metres south and across is metres west, from the middle. Heights are the world's own.
import { glazed, made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (s, w) => [-190.5 + 0.4691 * s - 0.8832 * w, -127.5 + 0.8832 * s + 0.4691 * w]

const [N, S, E, W, BAY] = [-31.6, 31.2, -5.2, 9.8, 13.4],
  DECK = 93.9,
  EAVE = 107.2,
  ROOF = 110.5,
  // Where the middle bay starts and ends, and the vault over it.
  [M0, M1, CROWN, SPRING] = [-9.6, 7.4, 114.3, 110.7],
  MID = (M0 + M1) / 2
// The stone base is a little wider than the glass above it.
const [B0, B1, FRONT] = [-32, 34.2, -9]
export const base = [
  [B0 + 0.6, FRONT],
  [B1, FRONT],
  [B1, W],
  [M1, W],
  [M1, BAY],
  [M0, BAY],
  [M0, W],
  [B0, W],
]
export const posts = [
  [N - 0.2, 0, 3.4],
  [S + 0.2, 0, 3.4],
]

const stone = made(TEXTURE.stone, [1.05, 1.08, 1.12], { seed: 0.4 }),
  beige = made(TEXTURE.concrete, [1.25, 1.1, 0.82], { seed: 0.7 }),
  slots = made(TEXTURE.concrete, [0.85, 0.85, 0.85], { win: [0.72, 0.99, 0, 0.3], kind: 4, bay: 1.05, storey: 1.3 }),
  green = glazed({ bay: 2.1, storey: 3.35, frame: 0.35, glass: [0.42, 0.82, 0.84] }),
  clear = glazed({ bay: 1.1, storey: 2.2, frame: 0.5, glass: [0.5, 0.95, 0.92] }),
  doors = glazed({ bay: 1.4, storey: 3, frame: 0.2 }),
  GREY = [0.2, 0.21, 0.225],
  FIN = [0.42, 0.66, 0.64],
  WHITE = [0.8, 0.82, 0.8],
  PANE = [0.12, 0.3, 0.29],
  DARK = [0.05, 0.075, 0.085]
const metal = at => ({ kind: KIND.metal, at })

// Grey ribbed metal through points in the order you see them from outside, left to right, smooth where it bends.
function ribbed(kit, path, y0, y1, middle) {
  let m = 0
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      out = p => {
        const d = [p[0] - middle[0], p[1] - middle[1]],
          r = Math.hypot(...d)
        return [d[0] / r, d[1] / r, 0]
      },
      at = [
        [m, y0],
        [m + l, y0],
        [m + l, y1],
        [m, y1],
      ]
    kit.face(
      [
        [...a, y0],
        [...b, y0],
        [...b, y1],
        [...a, y1],
      ],
      GREY,
      {
        ...metal(at),
        normals: [out(a), out(b), out(b), out(a)],
      },
    )
    m += l
  }
}
// A rounded arch from one height up to its crown and down again.
const arch = (from, to, spring, crown, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    return [from + (to - from) * t, spring + (crown - spring) * Math.sin(Math.PI * t) ** 0.8]
  })

export function build(kit) {
  stoneBase(kit)
  front(kit)
  ends(kit)
  back(kit)
  over(kit)
}

function stoneBase(kit) {
  const ring = [
      [B0, FRONT],
      [B1, FRONT],
      [B1, W],
      [B0, W],
    ],
    foot = (a, b) => Math.min(kit.ground(...a), kit.ground(...b)) - 0.6
  for (const [a, b] of sides(ring)) {
    // The back is one wall down to the ground.
    if (a[1] === W && b[1] === W) continue
    const front = a[1] < 0 && b[1] < 0,
      holes = front ? [{ s0: MID - B0 - 5.5, s1: MID - B0 + 5.5, y0: 88.8, y1: 91.6, look: doors }] : []
    kit.facade(a, b, foot(a, b), 91.7, stone, holes)
    kit.wall(a, b, 91.7, 93, slots)
  }
  const eave = [
    [B0 - 0.6, FRONT - 0.7],
    [B1 + 0.6, FRONT - 0.7],
    [B1 + 0.6, W - 0.1],
    [B0 - 0.6, W - 0.1],
  ]
  kit.slab(eave, 93, DECK, [0.5, 0.49, 0.47], { top: null })
  kit.lid(eave, DECK, [0.13, 0.19, 0.08], { kind: KIND.planted })
  kit.box(MID - 5.6, MID + 5.6, -12.2, FRONT + 0.1, 91.6, 92.2, [0.62, 0.62, 0.6])
}

// The glass front is on the east, so left to right from outside is south to north.
function front(kit) {
  kit.wall([S, E], [M1 - 0.6, E], DECK, EAVE, green)
  kit.wall([M0 + 0.6, E], [N, E], DECK, EAVE, green)
  const bend = (from, to) =>
    [0, 0.25, 0.5, 0.75, 1].map(t => [
      from + (to - from) * Math.sin((t * Math.PI) / 2),
      E + 2.2 * (1 - Math.cos((t * Math.PI) / 2)),
    ])
  ribbed(kit, bend(M1 - 0.6, MID + 4.6), DECK, EAVE + 0.4, [M1 - 0.6, E + 2.2])
  ribbed(kit, bend(M0 + 0.6, MID - 4.6).reverse(), DECK, EAVE + 0.4, [M0 + 0.6, E + 2.2])
  kit.wall([MID + 4.6, E + 2.2], [MID - 4.6, E + 2.2], DECK, SPRING + 0.4, clear)
  for (const s of [10.4, 16.4, 22.4, 28.4])
    for (const u of [MID + s, MID - s]) {
      kit.bar([u, E - 1, DECK + 1], [u, E - 1, EAVE + 0.5], 0.14, 1.1, FIN)
      for (const y of [95.4, 99.8, 104.2, EAVE + 0.4]) kit.bar([u, E + 0.1, y], [u, E - 1.9, y], 0.22, 0.22, GREY)
    }
  kit.strip([S, E - 0.1], [N, E - 0.1], EAVE - 0.35, EAVE + 0.1, GREY)
}

function ends(kit) {
  for (const way of [-1, 1]) {
    const s = way < 0 ? N : S,
      // Written for the north end, and turned round for the south one.
      run = path => (way < 0 ? path : [...path].reverse()),
      wall = (w0, w1, y0, y1, style) =>
        kit.wall(
          ...run([
            [s, w0],
            [s, w1],
          ]),
          y0,
          y1,
          style,
        )
    ribbed(
      kit,
      run([
        [s, E],
        [s, -3],
      ]),
      DECK,
      EAVE,
      [s - way * 50, (E - 3) / 2],
    )
    wall(3, 8.6, DECK, EAVE, green)
    wall(8.6, W, DECK, EAVE, beige)
    const tower = Array.from({ length: 11 }, (_, i) => {
        const t = (i / 10) * Math.PI
        return [s + way * Math.sin(t) * 3.2, -3.2 * Math.cos(t)]
      }),
      foot = Math.min(...tower.map(p => kit.ground(...p))) - 0.6
    ribbed(kit, run(tower), foot, EAVE + 1.4, [s, 0])
    kit.lid(tower, EAVE + 1.4, GREY)
    kit.strip(
      ...run([
        [s, 3.2],
        [s, -3.2],
      ]),
      EAVE,
      EAVE + 1.4,
      GREY,
    )
  }
}

function back(kit) {
  const foot = (a, b) => Math.min(kit.ground(...a), kit.ground(...b)) - 0.6
  const wall = (a, b, y1) => kit.wall(a, b, foot(a, b), y1, beige)
  wall([N, W], [M0, W], EAVE)
  wall([M1, W], [S, W], EAVE)
  wall([M0, W], [M0, BAY], SPRING)
  wall([M1, BAY], [M1, W], SPRING)
  wall([M0, BAY], [M1, BAY], SPRING)
  // Dark strips of window between the bay's middle and its sides, and one band near the top.
  for (const s of [M0 + 3.4, M1 - 4.2]) kit.strip([s, BAY + 0.05], [s + 0.8, BAY + 0.05], 90, 108.5, DARK)
  // Small square windows stood on their corners.
  for (const [from, to] of [
    [N + 3, M0 - 2.6],
    [M1 + 2.6, S - 3],
  ])
    for (let i = 0; i < 6; i++)
      for (const y of [94.6, 98.6, 102.6]) {
        const s = from + ((to - from) * i) / 5,
          r = 0.62
        kit.face(
          [
            [s, W + 0.05, y - r],
            [s + r, W + 0.05, y],
            [s, W + 0.05, y + r],
            [s - r, W + 0.05, y],
          ],
          DARK,
        )
      }
}

function over(kit) {
  kit.lid(
    [
      [N, E],
      [S, E],
      [S, W],
      [N, W],
    ],
    EAVE,
    [0.36, 0.36, 0.35],
    { kind: KIND.gravel },
  )
  // The top floor, set back under a grey metal roof that sticks out past it.
  for (const [s0, s1] of [
    [-25.4, M0],
    [M1, 24.4],
  ]) {
    const room = [
      [s0, -3.4],
      [s1, -3.4],
      [s1, W],
      [s0, W],
    ]
    for (const [a, b] of sides(room)) kit.wall(a, b, EAVE, 109.9, green)
    const [a, b] = s0 < 0 ? [s0 - 1.6, s1 + 0.6] : [s1 + 1.6, s0 - 0.6].reverse()
    kit.box(a, b, -4.6, W + 0.4, 109.9, ROOF, GREY, { kind: KIND.metal })
  }
  // The vault, a band of glass at a time.
  const line = arch(M0, M1, SPRING, CROWN, 10),
    back = BAY - 0.05
  for (let i = 0; i + 1 < line.length; i++) {
    const [[s0, y0], [s1, y1]] = [line[i], line[i + 1]]
    kit.face(
      [
        [s0, back, y0],
        [s1, back, y1],
        [s1, E + 2.2, y1],
        [s0, E + 2.2, y0],
      ],
      PANE,
    )
    if (i) kit.bar([s0, back, y0 + 0.05], [s0, E + 2.2, y0 + 0.05], 0.12, 0.12, WHITE)
  }
  for (const w of [E + 2.2, 1, 5, 9, back])
    for (let i = 0; i + 1 < line.length; i++)
      kit.bar([line[i][0], w, line[i][1] + 0.08], [line[i + 1][0], w, line[i + 1][1] + 0.08], 0.16, 0.16, WHITE)
  // Its two rounded ends.
  for (const [w, way] of [
    [E + 2.2, -1],
    [back, 1],
  ])
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = way > 0 ? [line[i], line[i + 1]] : [line[i + 1], line[i]]
      kit.face(
        [
          [p[0], w, SPRING - 0.1],
          [q[0], w, SPRING - 0.1],
          [q[0], w, q[1]],
          [p[0], w, p[1]],
        ],
        PANE,
      )
    }
  // The white steel fan, wider at its front than at the glass.
  const rows = [
    [E + 2, arch(MID - 6.4, MID + 6.4, SPRING + 0.9, CROWN + 0.2, 10)],
    [E + 0.2, arch(MID - 7.6, MID + 7.6, SPRING + 1, CROWN + 0.6, 10)],
    [E - 1.8, arch(MID - 9, MID + 9, SPRING + 1.1, CROWN + 1, 10)],
  ]
  const spot = (r, i) => [rows[r][1][i][0], rows[r][0], rows[r][1][i][1]]
  for (let r = 0; r < 3; r++)
    for (let i = 0; i <= 10; i++) {
      if (i < 10) kit.bar(spot(r, i), spot(r, i + 1), 0.16, 0.2, WHITE)
      if (r < 2) kit.bar(spot(r, i), spot(r + 1, i), 0.14, 0.18, WHITE)
    }
}
