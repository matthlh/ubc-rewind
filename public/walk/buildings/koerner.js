// Walter C. Koerner Library: a stone base, a long green glass front with fins standing off it, a glass vault over the middle
// with a white fan of steel in front of it, a rounded grey stair tower on the south end and a flat-fronted bay on the north
// end. The outline and heights come from the campus map and the height scan, and so do the shape of the two ends and of the
// canopy over the doors. The fins, the fan, the grey ribbed metal and the diamond windows on the back are from photographs
// (docs/BUILDING.md has the links), so how many there are is right or close and their exact places are not.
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
// The north end steps out to NB as one flat-fronted bay, from the glass front across to NW. Its foot starts further east,
// at NF. All three are the map's.
const [NB, NF, NW] = [-34.6, -6.5, 7.2]
// The stair tower on the south end is a flattened half-round: where its middle is across, and half its width. The scan has
// the tall part of this end about 10 m wide where it leaves the building.
const [TC, TR] = [-0.1, 5.1]
// The canopy over the doors, as the map draws it: two wings that reach furthest at their inner ends, and a gap between
// them where the doors are. The scan has its top at 91.7.
const CANOPY = [
  [-13.2, FRONT + 0.1],
  [-13.2, -9.9],
  [-5.5, -12.9],
  [-4.8, -10.7],
  [-1, -11.2],
  [3, -10.7],
  [3.7, -13],
  [7.7, -11.7],
  [11.1, -10.2],
  [14.2, -9.5],
  [14.2, FRONT + 0.1],
]
export const base = [
  [B0 + 0.6, FRONT],
  [B1, FRONT],
  [B1, W],
  [M1, W],
  [M1, BAY],
  [M0, BAY],
  [M0, W],
  [B0, W],
  [B0, NW],
  [NB, NW],
  [NB, NF],
  [B0 + 0.6, NF],
]
export const posts = [[S + 0.2, 0, 3.4]]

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

// A bar without its two ends, for bars that meet end to end, where the ends are never seen.
function rod(kit, p, q, wide, tall, color) {
  const d = q.map((v, i) => v - p[i]),
    l = Math.hypot(...d),
    n = d.map(v => v / l),
    flat = Math.hypot(n[0], n[1]),
    side = flat < 1e-4 ? [1, 0, 0] : [-n[1] / flat, n[0] / flat, 0],
    up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]],
    at = (c, i, j) => c.map((v, k) => v + side[k] * i * wide * 0.5 + up[k] * j * tall * 0.5),
    ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
  ring.forEach(([i, j], k) => {
    const [m, o] = ring[(k + 1) % 4],
      way = kit.turn(side.map((v, c) => v * (i + m) + up[c] * (j + o))),
      points = [at(p, i, j), at(p, m, o), at(q, m, o), at(q, i, j)],
      { flat: f } = kit.start(points)
    kit.face(f[0] * way[0] + f[1] * way[1] + f[2] * way[2] < 0 ? [...points].reverse() : points, color)
  })
}
// A flat white strip lying just above the glass of the vault, through four corners given like the glass under it.
const lath = (kit, corners) =>
  kit.face(
    corners.map(([s, w, y]) => [s, w, y + 0.1]),
    WHITE,
  )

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
      holes = front ? [{ s0: MID - B0 - 5.5, s1: MID - B0 + 5.5, y0: 88.8, y1: 91.4, look: doors }] : []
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
  kit.slab(CANOPY, 91.4, 91.7, [0.62, 0.62, 0.6])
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
  ribbed(kit, bend(M1 - 0.6, MID + 4.6), DECK, ROOF, [M1 - 0.6, E + 2.2])
  ribbed(kit, bend(M0 + 0.6, MID - 4.6).reverse(), DECK, ROOF, [M0 + 0.6, E + 2.2])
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
    // What stands in front of each end hides its wall as far across as this.
    wall(way < 0 ? NW : TC + TR, 8.6, DECK, EAVE, green)
    wall(8.6, W, DECK, EAVE, beige)
  }
  southTower(kit)
  northBay(kit)
}

// The rounded stair tower on the south end, in grey ribbed metal from the ground to a little above the roof.
function southTower(kit) {
  const tower = Array.from({ length: 11 }, (_, i) => {
      const t = (i / 10) * Math.PI
      return [S + Math.sin(t) * 3.2, TC + TR * Math.cos(t)]
    }),
    foot = Math.min(...tower.map(p => kit.ground(...p))) - 0.6
  ribbed(kit, tower, foot, EAVE + 1.4, [S, TC])
  kit.lid(tower, EAVE + 1.4, GREY)
  kit.strip([S, TC - TR], [S, TC + TR], EAVE, EAVE + 1.4, GREY)
}

// The north end has no round tower. The map draws the whole end stepping out 3 m with a flat front, and the scan has its
// top level with the roof beside it. The foot is stone like the rest of the base, and what the tall part is clad in is
// guessed: the same grey ribbed metal as the south tower.
function northBay(kit) {
  const foot = [
      [B0 + 0.6, NF],
      [NB, NF],
      [NB, NW],
      [B0, NW],
    ],
    tall = [
      [N, E],
      [NB, E],
      [NB, NW],
      [N, NW],
    ],
    low = Math.min(...foot.map(p => kit.ground(...p))) - 0.6,
    // A long way off, so each face is lit as flat.
    far = [
      [0, -500],
      [-500, 0],
      [0, 500],
    ]
  for (let i = 0; i < 3; i++) {
    kit.wall(foot[i], foot[i + 1], low, 91.7, stone)
    kit.wall(foot[i], foot[i + 1], 91.7, 93, slots)
    ribbed(kit, [tall[i], tall[i + 1]], DECK, EAVE, [tall[i][0] - far[i][0], tall[i][1] - far[i][1]])
  }
  // Its ledge stops where the ledge round the rest of the base begins.
  kit.box(NB, B0 - 0.6, NF, NW, 93, DECK, [0.5, 0.49, 0.47], { under: null })
  kit.lid(tall, EAVE, [0.36, 0.36, 0.35], { kind: KIND.gravel })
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
  // The top floor, set back under a thin grey metal roof that reaches out past the glass front like a brim. How far is
  // guessed.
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
    kit.box(a, b, E - 0.8, W + 0.4, 109.9, ROOF, GREY, { kind: KIND.metal })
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
    // The white bars on the glass are flat strips: they are too thin and too high up to need sides.
    if (i)
      lath(kit, [
        [s0 - 0.06, back, y0],
        [s0 + 0.06, back, y0],
        [s0 + 0.06, E + 2.2, y0],
        [s0 - 0.06, E + 2.2, y0],
      ])
    for (const w of [E + 2.28, 1, 5, 9, back - 0.08])
      lath(kit, [
        [s0, w + 0.08, y0],
        [s1, w + 0.08, y1],
        [s1, w - 0.08, y1],
        [s0, w - 0.08, y0],
      ])
  }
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
      if (i < 10) rod(kit, spot(r, i), spot(r, i + 1), 0.16, 0.2, WHITE)
      if (r < 2) rod(kit, spot(r, i), spot(r + 1, i), 0.14, 0.18, WHITE)
    }
}
