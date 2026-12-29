// The AMS Student Nest, built by hand. The sizes come from the building's own outline and height scan and from the
// architects' plans, and the look from photos of the finished building (docs/BUILDING.md has the links).
//
// Everything here is measured along the building (u, from the old SUB towards University Boulevard), across it (v, from
// the lane on the east to the plaza on the west) and up (metres above sea level, the same as the land). 87.5 is the ground
// floor, and the floors above it are at 93.6, 97.9 and 102.2.
import { between, glazed, made, rect, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

const CORNER = [192.5, -178.5]
export const place = (u, v) => [CORNER[0] + 0.475 * u - 0.88 * v, CORNER[1] + 0.88 * u + 0.475 * v]

// The ground floor is glass, set far back under the floors above. This is where you stop walking.
export const base = [
  [1.5, 48.6],
  [25, 48.6],
  [61.3, 48.6],
  [69.5, 48.6],
  // The round glass front of the pizza place.
  [73, 50.9],
  [77.2, 52],
  [81.5, 51.7],
  [85.4, 49.9],
  [88.4, 46.6],
  [90.2, 42.4],
  [91, 37.8],
  [91.2, 33.6],
  // The lift and stair tower.
  [94.6, 33.6],
  [94.6, 30.3],
  [91.5, 30.3],
  // The way in from University Boulevard.
  [91.5, 24.2],
  [94.8, 23],
  [96.2, 19.6],
  [95.2, 15.6],
  [91.6, 12.4],
  [86, 10.4],
  [79, 9.4],
  [55.6, 9],
  [55.6, 12.6],
  [51.2, 12.6],
  [51.2, 9],
  [19, 9],
  [12, 9.8],
  [6.6, 12],
  [2.9, 16],
  [1.5, 21],
]
// Round concrete columns that hold the upper floors up outside the glass: [u, v].
const COLUMNS = [
  [7, 6.2],
  [20.7, 6.2],
  [34.4, 6.2],
  [48, 6.2],
  [61.8, 6.2],
  [75.4, 6.2],
  [83, 1.4],
  [2.2, 51.6],
  [11.5, 51.6],
  [21, 51.6],
  [58, 51.6],
  [73.8, 53.9],
  [88.6, 52.6],
]
// The leg of the V and the leg under the bridge to the Great Hall.
const LEGS = [
  [115.4, 9.4, 0.95],
  [115.4, 11, 0.95],
  [115.4, 12.6, 0.95],
  [107, -2.2, 0.8],
  // The stairs down from it.
  ...[96, 97.6, 99.2, 100.8, 102.4].map(u => [u, -2.7, 1.1]),
]
export const posts = [...COLUMNS.map(([u, v]) => [u, v, 0.45]), ...LEGS]

/* ---- what it is made of ---- */
const panels = made(TEXTURE.panel, [0.47, 0.325, 0.265], { seed: 0.21 }),
  pale = made(TEXTURE.panel, [1.42, 1.42, 1.38], { seed: 0.52 }),
  concrete = made(TEXTURE.concrete, [1.25, 1.22, 1.16], { seed: 0.33 }),
  wood = made(TEXTURE.cedar, [1.75, 1.75, 1.6], { seed: 0.61 }),
  slit = glazed({ win: [0.99, 0.99, 0.004, 0.16], frame: 0.86, glass: [0.8, 0.98, 1.05], bay: 9, storey: 9 }),
  shop = glazed({ bay: 1.55, storey: 9, frame: 0.3, glass: [0.55, 0.62, 0.62] }),
  blue = glazed({ bay: 1.5, storey: 2.2, frame: 0.42, glass: [0.55, 0.95, 1.2] }),
  green = glazed({ bay: 1.3, storey: 4.3, frame: 0.6, glass: [0.8, 1.05, 1] })
const WHITE = [0.82, 0.82, 0.8],
  SOFFIT = [0.95, 0.95, 0.93],
  CREAM = [0.74, 0.73, 0.6],
  CAP = [0.022, 0.018, 0.018],
  FIN = [0.5, 0.52, 0.53],
  FASCIA = [0.86, 0.87, 0.88],
  STEEL = [0.05, 0.055, 0.06],
  GLULAM = [0.42, 0.155, 0.045],
  NAVY = [0.018, 0.035, 0.06],
  GRAVEL = [0.21, 0.2, 0.19]
const UNDER = 92.5,
  TOP = 102.75

// The rows of tall narrow windows. The real ones are not quite regular: here and there one runs through both floors.
function slits(run, { from, to, step = 1.43, tall = [], skip = () => false }) {
  const out = [],
    n = Math.round((run - from - to) / step)
  for (let i = 0; i <= n; i++) {
    const s = from + ((run - from - to) * i) / n,
      s0 = s - 0.31,
      s1 = s + 0.31
    if (tall.includes(i)) {
      if (!skip(s, 0) && !skip(s, 1)) out.push({ s0, s1, y0: 94.3, y1: 101, look: slit })
      continue
    }
    if (!skip(s, 0)) out.push({ s0, s1, y0: 94.3, y1: 97.2, look: slit })
    if (!skip(s, 1)) out.push({ s0, s1, y0: 98.2, y1: 101, look: slit })
  }
  return out
}

// A wall of brown panels with those windows in it, each in a thin white frame.
function panelled(kit, a, b, y0, y1, holes) {
  kit.facade(a, b, y0, y1, panels, holes)
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l],
    out = s => {
      const p = between(a, b, s / l)
      return [p[0] + n[0] * 0.035, p[1] + n[1] * 0.035]
    }
  for (const h of holes) {
    if (h.look !== slit) continue
    const w = 0.075
    kit.strip(out(h.s0 - w), out(h.s0), h.y0 - w, h.y1 + w, WHITE)
    kit.strip(out(h.s1), out(h.s1 + w), h.y0 - w, h.y1 + w, WHITE)
    kit.strip(out(h.s0), out(h.s1), h.y0 - w, h.y0, WHITE)
    kit.strip(out(h.s0), out(h.s1), h.y1, h.y1 + w, WHITE)
  }
}

export function build(kit) {
  const cap = (ring, y) => kit.cap(ring, y, CAP)
  const floorOf = (a, b) => Math.min(kit.ground(...a), kit.ground(...b)) - 0.4

  /* ---- the ground floor ---- */
  for (const [a, b] of sides(base)) {
    const mid = between(a, b, 0.5)
    // Clear glass on the plaza side of the big hall. It is drawn with the hall below.
    if (mid[1] > 48.5 && mid[1] < 48.7 && mid[0] > 25) continue
    const top = mid[1] < 14 && mid[0] < 78.5 ? 91.5 : UNDER + 0.05,
      tower = mid[0] > 91.3 && mid[1] > 30.2 && mid[1] < 33.7
    kit.wall(a, b, floorOf(a, b), top, tower ? { ...concrete, tint: [0.62, 0.62, 0.62] } : shop)
  }
  for (const [u, v] of COLUMNS)
    kit.tube(
      [
        [u, v, kit.ground(u, v) - 0.3, 0.45],
        [u, v, v < 8 && u < 78 ? 91.6 : UNDER, 0.45],
      ],
      concrete,
    )

  /* ---- the brown box beside the old SUB ---- */
  const north = rect(0, 25, 0, 55.3)
  panelled(kit, [25, 0], [0, 0], UNDER, TOP, [
    ...slits(25, { from: 2.1, to: 1.5, tall: [3, 7, 10], skip: (s, up) => !up && s > 21.4 }),
    { s0: 21.9, s1: 24.95, y0: 94.2, y1: 97.3, look: blue },
  ])
  panelled(kit, [0, 55.3], [25, 55.3], UNDER, TOP, [
    ...slits(25, { from: 1.4, to: 1.6, tall: [4, 6, 11, 14], skip: (s, up) => !up && s < 3.3 }),
    { s0: 0.05, s1: 3.1, y0: 94.2, y1: 97.3, look: blue },
  ])
  // Facing the old SUB, the climbing wall has its own tall window.
  panelled(kit, [0, 0], [0, 55.3], UNDER, TOP, [
    { s0: 0.05, s1: 3, y0: 94.2, y1: 97.3, look: blue },
    ...slits(14, { from: 4.4, to: 1 }),
    { s0: 16.5, s1: 41.5, y0: 93.4, y1: 101.9, look: { ...blue, bay: 2.4, storey: 4.2 } },
    ...slits(10, { from: 1.3, to: 1.5 }).map(h => ({ ...h, s0: h.s0 + 42.4, s1: h.s1 + 42.4 })),
    { s0: 52.3, s1: 55.25, y0: 94.2, y1: 97.3, look: blue },
  ])
  kit.wall([25, 55.3], [25, 48.6], UNDER, TOP, green)
  kit.wall([25, 3.4], [25, 0], UNDER, TOP, panels)
  kit.lid(north, UNDER, SOFFIT, { down: true })
  kit.lid(rect(0, 25, 0, 55.3), 102.2, GRAVEL, { kind: KIND.gravel })
  cap(north, TOP)

  /* ---- the glass floor on top of it, with a deep thin roof ---- */
  kit.wall([20.6, 1.9], [4.5, 1.9], 102.2, 105.6, blue)
  kit.wall([4.5, 1.9], [4.5, 5], 102.2, 105.6, blue)
  kit.wall([20.6, 5], [20.6, 1.9], 102.2, 105.6, blue)
  kit.wall([1.8, 8], [1.8, 47], 102.2, 106.2, blue)
  kit.wall([1.8, 47], [25, 47], 102.2, 107.6, blue)
  kit.wall([25, 47], [25, 26], 102.2, 107.6, blue)
  kit.slab(rect(4, 21, 0.6, 6), 105.5, 106.9, [0.3, 0.33, 0.28], { top: GRAVEL, under: SOFFIT })
  kit.slab(rect(0.4, 11.4, 9, 49.6), 106.2, 106.8, [0.5, 0.52, 0.5], { top: GRAVEL, under: SOFFIT })
  // The scan has this box level at 109.5 as far as v = 23.4, then sloping down towards the plaza at 0.49 to the
  // roof at 106.7. What the slope is made of is guessed.
  kit.box(1.8, 12.4, 6, 22.3, 106.8, 109.6, CREAM, { top: GRAVEL })
  kit.face(
    [
      [1.8, 22.3, 109.6],
      [1.8, 28, 106.8],
      [12.4, 28, 106.8],
      [12.4, 22.3, 109.6],
    ],
    CREAM,
    { kind: KIND.metal },
  )
  kit.face(
    [
      [1.8, 22.3, 106.8],
      [1.8, 28, 106.8],
      [1.8, 22.3, 109.6],
    ],
    CREAM,
  )
  kit.face(
    [
      [12.4, 22.3, 106.8],
      [12.4, 22.3, 109.6],
      [12.4, 28, 106.8],
    ],
    CREAM,
  )

  /* ---- the cream metal shell along the lane ---- */
  // Its outline from the ground up: it leans out, then curls back over the roof.
  const shell = [
    [3.7, 91.4],
    [3.2, 94.5],
    [2.6, 98.4],
    [2.3, 100.9],
    [2.3, 103.4],
    [2.45, 105.8],
    [2.85, 107.4],
    [3.6, 108.6],
    [4.7, 109.3],
    [6.2, 109.7],
    [8.2, 110],
  ]
  const slope = i => {
    const [p, q] = [shell[Math.max(0, i - 1)], shell[Math.min(shell.length - 1, i + 1)]],
      l = Math.hypot(q[0] - p[0], q[1] - p[1])
    // Up and out from the line from p to q.
    return [0, -(q[1] - p[1]) / l, (q[0] - p[0]) / l]
  }
  const skin = (u0, u1, first = 0) => {
    let m = 0
    for (let i = 0; i + 1 < shell.length; i++) {
      const [v0, y0] = shell[i],
        [v1, y1] = shell[i + 1],
        l = Math.hypot(v1 - v0, y1 - y0)
      if (i >= first)
        kit.face(
          [
            [u1, v0, y0],
            [u0, v0, y0],
            [u0, v1, y1],
            [u1, v1, y1],
          ],
          CREAM,
          {
            kind: KIND.metal,
            at: [
              [u1 * 0.7, m],
              [u0 * 0.7, m],
              [u0 * 0.7, m + l],
              [u1 * 0.7, m + l],
            ],
            normals: [slope(i), slope(i), slope(i + 1), slope(i + 1)],
          },
        )
      m += l
    }
  }
  skin(25, 78.5)
  skin(2, 25, 4)
  skin(78.5, 86.8, 4)
  // Its two ends, flat across.
  for (const [u, first, way] of [
    [2, 4, -1],
    [86.8, 4, 1],
    [25, 0, -1],
    [78.5, 0, 1],
  ]) {
    const rim = [[8.2, shell[first][1]], ...shell.slice(first)]
    for (let i = 1; i + 1 < rim.length; i++) {
      const t = [rim[0], rim[i], rim[i + 1]].map(([v, y]) => [u, v, y])
      if (u === 2 || u === 86.8 || i < 4) kit.face(way > 0 ? t.reverse() : t, CREAM)
    }
  }
  kit.lid(rect(25, 78.5, 3.7, 9.2), 91.4, SOFFIT, { down: true })
  kit.strip([86.8, 8.2], [86.8, 4], 102.8, 109.4, CREAM)
  // Windows stand a little proud of the metal in white frames.
  const window = (u, y, wide, tall) => {
    const at = h => {
      const i = Math.max(
          1,
          shell.findIndex(p => p[1] >= h),
        ),
        [p, q] = [shell[i - 1], shell[i]]
      return p[0] + ((q[0] - p[0]) * (h - p[1])) / (q[1] - p[1])
    }
    const v = Math.min(at(y), at(y + tall)) - 0.13,
      f = 0.09
    kit.box(u - wide / 2 - f, u + wide / 2 + f, v, v + 0.7, y - f, y + tall + f, WHITE, { top: WHITE })
    kit.wall([u + wide / 2, v - 0.02], [u - wide / 2, v - 0.02], y, y + tall, slit)
  }
  for (let i = 0; i < 21; i++) window(27.2 + i * 2.5, 104.9, 1, 0.46)
  for (let i = 0; i < 9; i++) if (i % 4 !== 1) window(30 + i * 5.4, 101, 1.4, 0.6)
  for (const [u, y, w, t] of [
    [27.6, 101, 1.6, 1.6],
    [27.6, 96.4, 1.5, 1.7],
    [35.6, 98.2, 1.4, 0.6],
    [41, 96, 1.5, 1.7],
    [46.4, 98.4, 1.4, 0.6],
    [51.6, 95.4, 1.4, 1.6],
    [57.4, 97.6, 1.4, 0.6],
    [62.4, 95.6, 1.5, 1.7],
    [68.2, 98.2, 1.4, 0.6],
    [73.6, 96.2, 1.5, 1.7],
  ])
    window(u, y, w, t)

  /* ---- the long plant room on the roof ---- */
  const slats = (a, b, y0, y1, color) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    kit.strip(a, b, y0, y1, color, {
      kind: KIND.metal,
      at: [
        [y0, 0],
        [y0, l],
        [y1, l],
        [y1, 0],
      ],
    })
  }
  const roomTop = 113
  for (const [a, b] of sides(rect(12.4, 78, 8, 25.6))) {
    const p = between(a, b, 0.3),
      q = between(a, b, 0.62)
    slats(a, p, 101, roomTop, [0.7, 0.7, 0.67])
    slats(p, q, 101, roomTop, [0.4, 0.4, 0.39])
    slats(q, b, 101, roomTop, [0.7, 0.7, 0.67])
  }
  kit.lid(rect(12.4, 78, 8, 25.6), roomTop, GRAVEL, { kind: KIND.membrane })
  kit.box(78, 86.8, 8, 22.6, 102.7, 109.4, CREAM, { top: GRAVEL })
  // The top floor between the plant room and the roof garden.
  kit.wall([62.3, 29.6], [86, 29.6], 102.2, 106.9, green)
  kit.wall([86, 29.6], [86, 22.6], 102.2, 106.9, green)
  kit.slab(rect(62, 86.6, 22.6, 30.4), 106.9, 107.3, WHITE, { top: GRAVEL, under: SOFFIT })

  /* ---- the Great Hall, up on its V ---- */
  const hall = rect(78.5, 120.4, 0, 22.6),
    hallTop = 102.95
  const sill = 94.25,
    head = 101.9
  const view = glazed({ bay: 1.72, storey: 1.92, frame: 0.12, glass: [0.8, 1, 1.12] }),
    spandrel = { ...made(TEXTURE.panel, [0.21, 0.36, 0.5]), seed: 0.7 }
  const glassSide = (a, b, s0, s1) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [p, q] = [between(a, b, s0 / l), between(a, b, s1 / l)],
      n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l],
      out = (s, d) => {
        const at = between(p, q, s)
        return [at[0] + n[0] * d, at[1] + n[1] * d]
      }
    kit.facade(a, b, UNDER, hallTop, panels, [
      { s0, s1, y0: UNDER, y1: sill, look: spandrel },
      { s0, s1, y0: sill, y1: head, look: view },
      { s0, s1, y0: head, y1: hallTop, look: spandrel },
    ])
    // The panels under the glass have thin dark joints that line up with the panes.
    const panes = Math.round((s1 - s0) / 1.72)
    for (let i = 0; i <= panes; i++)
      kit.strip(out(i / panes - 0.0012, 0.02), out(i / panes + 0.0012, 0.02), UNDER, sill, STEEL)
    kit.strip(out(0, 0.03), out(1, 0.03), sill - 0.05, sill + 0.05, STEEL)
    return out
  }
  const south = glassSide([120.4, 22.6], [120.4, 0], 2.6, 22.55),
    east = glassSide([120.4, 0], [78.5, 0], 0.05, 15.6)
  // Long level blades that shade the glass, each row broken in its own places.
  const blade = (out, s0, s1, y, deep = 0.55) => {
    const [a, b, c, d] = [out(s0, deep), out(s1, deep), out(s1, 0.05), out(s0, 0.05)]
    kit.slab([a, b, c, d], y, y + 0.09, [0.62, 0.65, 0.66])
  }
  for (const [y, ...runs] of [
    [101.3, 0, 1],
    [100.5, 0.03, 0.42, 0.5, 1],
    [99.7, 0, 0.3, 0.38, 1],
    [98.9, 0.05, 0.7, 0.76, 1],
    [98.2, 0, 0.36, 0.55, 1],
    [97.5, 0.1, 0.5],
  ])
    for (let i = 0; i < runs.length; i += 2) blade(south, runs[i], runs[i + 1], y)
  for (const [y, s0, s1] of [
    [101.3, 0, 1],
    [100.5, 0, 0.7],
    [99.7, 0, 0.88],
    [98.9, 0, 0.6],
    [98.2, 0, 0.78],
  ])
    blade(east, s0, s1, y)
  kit.facade([78.5, 22.6], [120.4, 22.6], UNDER, hallTop, panels)
  kit.wall([78.5, 0], [78.5, 3.6], UNDER, hallTop, panels)
  for (const s of [1, 4.4, 17, 18.7]) kit.wall([104.2 - s, -0.03], [103.5 - s, -0.03], 94.6, 97.8, slit)
  kit.lid(hall, hallTop - 0.4, GRAVEL, { kind: KIND.membrane })
  cap(hall, hallTop)
  // Underneath: white panels inside a dark border, with rings of light.
  kit.lid(hall, UNDER, CAP, { down: true })
  kit.lid(rect(79, 119.4, 1, 22.6), UNDER - 0.04, SOFFIT, { down: true })
  const ring = (u, v, ru, rv, wide) => {
    const n = 40,
      on = (i, o) => [u + Math.cos((i / n) * 2 * Math.PI) * (ru + o), v + Math.sin((i / n) * 2 * Math.PI) * (rv + o)]
    for (let i = 0; i < n; i++)
      kit.face(
        [on(i, 0), on(i + 1, 0), on(i + 1, wide), on(i, wide)].map(p => [...p, UNDER - 0.07]).reverse(),
        [2.6, 2.55, 2.4],
      )
  }
  ring(114.5, 11, 4.4, 4.4, 0.4)
  ring(101.5, 10.5, 6, 5, 0.4)
  // Two leaning concrete legs that meet at the ground.
  const foot = kit.ground(115.4, 11)
  for (const way of [-1, 1])
    kit.tube(
      [
        [115.4, 11 + way * 0.5, foot - 0.4, 1],
        [115.4, 11 + way * 4.55, UNDER + 1, 0.72],
      ],
      concrete,
      18,
    )
  // The bridge out of the hall's east side, on one white leg, and its stairs down to the lane.
  kit.box(104, 110.6, -4.4, 0, 92.7, 93.5, WHITE)
  const g = kit.ground(107, -2.2)
  for (const [a, b] of sides(rect(-1, 1, -1, 1))) {
    const low = ([p, q]) => [107 + p * 0.75, -2.2 + q * 0.6, g - 0.3],
      high = ([p, q]) => [107.3 + p * 2.7, -2.2 + q * 1.7, 92.7]
    kit.face([low(a), low(b), high(b), high(a)], WHITE)
  }
  const down = 95.2,
    lane = kit.ground(down, -2.6)
  for (const v of [-3.9, -1.5]) kit.bar([104, v, 93.1], [down, v, lane + 0.1], 0.14, 0.42, WHITE)
  for (let i = 0; i < 18; i++) {
    const t = (i + 0.5) / 18,
      u = 104 + (down - 104) * t,
      y = 93.4 + (lane - 93.4) * t
    kit.box(u - 0.27, u + 0.27, -3.84, -1.56, y - 0.12, y, WHITE)
  }
  for (const v of [-3.95, -1.45]) {
    kit.pane([
      [104, v, 93.4],
      [down, v, lane + 0.3],
      [down, v, lane + 1.3],
      [104, v, 94.5],
    ])
    kit.bar([104, v, 94.5], [down, v, lane + 1.35], 0.05, 0.05, STEEL)
  }
  kit.clear([110.6, 0], [110.6, -4.4], 93.5, 94.6)
  kit.clear([110.6, -4.4], [104, -4.4], 93.5, 94.6)

  /* ---- the slanted lounge between the hall and the tower ---- */
  const lounge = [
    [94.6, 30.2],
    [118.4, 24],
    [118.4, 22.6],
    [94.6, 22.6],
  ]
  kit.wall([94.6, 30.2], [118.4, 24], 93.2, 100.9, glazed({ bay: 1.5, storey: 3.9, frame: 0.3 }))
  kit.strip([94.6, 30.2], [118.4, 24], UNDER, 93.2, WHITE)
  // Its roof is at 101.1 in the scan.
  kit.strip([94.6, 30.2], [118.4, 24], 100.9, 101.3, WHITE)
  kit.wall([118.4, 24], [118.4, 22.6], UNDER, 101.3, green)
  kit.lid(lounge, UNDER, SOFFIT, { down: true })
  kit.lid(lounge, 101.05, GRAVEL, { kind: KIND.membrane })
  for (let i = 0; i < 24; i++) {
    const p = between(lounge[0], lounge[1], (i + 0.5) / 24),
      h = (i * 7) % 5
    kit.box(p[0] - 0.05, p[0] + 0.05, p[1], p[1] + 0.5, 93.4 + (h % 3) * 0.5, 97 + h * 0.75, [0.5, 0.36, 0.2])
  }

  /* ---- the brown box over the pizza place ---- */
  const step = 96.9
  panelled(kit, [56, 55.4], [92.3, 55.4], step, TOP, [
    ...slits(36.3, { from: 2, to: 4.6, tall: [], skip: (s, up) => !up }),
    { s0: 32.7, s1: 36.25, y0: 98.3, y1: 101, look: blue },
  ])
  panelled(kit, [64, 55.4], [92.3, 55.4], UNDER, step, [
    ...slits(28.3, { from: 1.7, to: 4.6, skip: (s, up) => up || (s > 3 && s < 7.4) }),
    { s0: 3.4, s1: 7, y0: 94.2, y1: 97 - 0.1, look: { ...shop, bay: 1.2 } },
    { s0: 24.7, s1: 28.25, y0: 94.2, y1: step - 0.05, look: blue },
  ])
  panelled(kit, [92.3, 55.4], [92.3, 33.6], UNDER, TOP, [
    ...slits(21.8, { from: 4.4, to: 1.6 }),
    { s0: 0.05, s1: 3.2, y0: 94.2, y1: 97.1, look: blue },
    { s0: 0.05, s1: 3.2, y0: 98.3, y1: 101, look: blue },
  ])
  kit.wall([56, 48.6], [56, 55.4], step + 0.9, TOP - 0.5, green)
  kit.strip([56, 48.6], [56, 55.4], step, step + 0.9, [0.06, 0.12, 0.11])
  kit.strip([56, 48.6], [56, 55.4], TOP - 0.5, TOP, CAP)
  kit.wall([64, 48.6], [64, 55.4], UNDER + 0.9, step, green)
  kit.strip([64, 48.6], [64, 55.4], UNDER, UNDER + 0.9, [0.06, 0.12, 0.11])
  kit.lid(rect(56, 64, 48.6, 55.4), step, SOFFIT, { down: true })
  kit.lid(
    [
      [64, 48.6],
      [64, 55.4],
      [92.3, 55.4],
      [92.3, 33.6],
      [64, 33.6],
    ],
    UNDER,
    SOFFIT,
    { down: true },
  )
  const garden = [
    [56, 55.4],
    [92.3, 55.4],
    [92.3, 33.6],
    [86, 33.6],
    [86, 30],
    [62.3, 30],
    [62.3, 48.6],
    [56, 48.6],
  ]
  kit.lid(garden, 102.2, GRAVEL, { kind: KIND.membrane })
  kit.box(65.5, 86, 36, 46.5, 102.2, 102.75, [0.3, 0.28, 0.24], { top: [0.05, 0.085, 0.022], kind: KIND.planted })
  cap(garden, TOP)
  // The lift and stair tower, with a tall strip of glass.
  const tower = rect(85.8, 94.6, 30.3, 33.6),
    // From the scan.
    towerTop = 108.1
  for (const [a, b] of sides(tower)) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      out = a[0] > 94 && b[0] > 94
    kit.facade(
      a,
      b,
      UNDER,
      towerTop,
      panels,
      out ? [{ s0: 0.5, s1: l - 0.5, y0: 93, y1: 107, look: { ...blue, bay: 1.2 } }] : [],
    )
  }
  kit.lid(tower, towerTop - 0.2, GRAVEL)
  cap(tower, towerTop)

  hallOfGlass(kit)
}

/* ---- the big glass hall that faces the plaza, under its folded wooden roof ---- */
function hallOfGlass(kit) {
  const v0 = 48.6,
    fold = 4.55,
    // Where the first fold starts. The columns stand under the bottom of each fold.
    first = 11.2,
    // The scan has the top of this roof at about 108.1 in each valley and 109.5 on each ridge. Its long sides slope at
    // 0.48 to 0.54 and its short sides at 0.62 to 0.75. These three numbers, with the thickness, give all four.
    LOW = 107.6,
    HIGH = 109,
    rise = 1.9,
    edge = 51.6,
    back = 25.6,
    thick = 0.42
  const deck = made(TEXTURE.cedar, [2.1, 2, 1.7], { seed: 0.61 })
  const line = [] // The underside of the roof, seen from the plaza: down, up, down, up.
  for (let i = 0; i <= 10; i++) line.push([first + i * fold, LOW], [first + i * fold + rise, HIGH])
  line.push([first + 11 * fold, LOW])
  for (let i = 0; i + 1 < line.length; i++) {
    const [u0, y0] = line[i],
      [u1, y1] = line[i + 1],
      steep = y1 > y0,
      len = Math.hypot(u1 - u0, y1 - y0),
      under = (p, q) =>
        kit.panel(
          [
            [u0, p, y0],
            [u0, q, y0],
            [u1, q, y1],
            [u1, p, y1],
          ].reverse(),
          deck,
          [
            [60 + p, 30 + len],
            [60 + q, 30 + len],
            [60 + q, 30],
            [60 + p, 30],
          ],
        )
    // The steep side is a skylight inside, and boards where the roof sticks out past the glass.
    if (steep) {
      kit.face(
        [
          [u0, back, y0],
          [u0, v0, y0],
          [u1, v0, y1],
          [u1, back, y1],
        ].reverse(),
        [1.5, 1.75, 1.95],
      )
      under(v0, edge)
    } else under(back, edge)
    const top = steep ? [0.1, 0.13, 0.15] : [0.25, 0.25, 0.25]
    kit.face(
      [
        [u0, edge, y0 + thick],
        [u1, edge, y1 + thick],
        [u1, back, y1 + thick],
        [u0, back, y0 + thick],
      ],
      top,
      {
        kind: KIND.metal,
        at: [
          [edge, u0],
          [edge, u1],
          [back, u1],
          [back, u0],
        ],
      },
    )
    kit.strip([u0, edge], [u1, edge], [y0, y1], [y0 + thick, y1 + thick], FASCIA)
    if (steep) {
      // The long slope runs on a little past the ridge.
      const [t0, t1, y] = [u1 - 0.55, u1, y1 + thick]
      const lip = (p, q, l0, l1, h0, h1) =>
        kit.face(
          [
            [...p, l0],
            [...q, l1],
            [...q, h1],
            [...p, h0],
          ],
          FASCIA,
        )
      lip([t0, edge], [t1, edge], y + 0.02, y - 0.25, y + 0.3, y + 0.03)
      lip([t0, back], [t0, edge], y + 0.02, y + 0.02, y + 0.3, y + 0.3)
      kit.face(
        [
          [t0, edge, y + 0.3],
          [t1, edge, y + 0.03],
          [t1, back, y + 0.03],
          [t0, back, y + 0.3],
        ],
        FASCIA,
      )
      kit.face(
        [
          [t0, back, y + 0.02],
          [t1, back, y - 0.25],
          [t1, edge, y - 0.25],
          [t0, edge, y + 0.02],
        ],
        FASCIA,
      )
    }
  }
  const end = line.at(-1)
  kit.strip([end[0], edge], [end[0], back], LOW - 0.35, LOW + thick, FASCIA)
  kit.strip([first, back], [first, edge], LOW - 0.35, LOW + thick, FASCIA)
  // The height of the roof over any spot, for the glass that follows it.
  const over = u => {
    const i = line.findIndex((p, j) => j + 1 < line.length && u >= p[0] - 1e-6 && u <= line[j + 1][0] + 1e-6),
      [p, q] = [line[i], line[i + 1]]
    return p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0])
  }
  const u0 = 25,
    u1 = 56,
    right = 69.5,
    foot = u => kit.ground(u, v0) - 0.35,
    pane = fold / 4

  /* ---- the glass, its bars and its fins ---- */
  // Uprights every quarter fold, and one more under each ridge so the glass follows the roof.
  const at = new Set([u0, u1, right])
  for (let u = first; u < right; u += pane) if (u > u0 + 0.2) at.add(+u.toFixed(3))
  for (const [u] of line) if (u > u0 && u < right) at.add(+u.toFixed(3))
  const uprights = [...at].sort((p, q) => p - q),
    ceiling = u => (u > u1 + 0.01 ? 96.9 : over(u))
  uprights.forEach((u, i) => {
    const next = uprights[i + 1]
    if (next) kit.clear([u, v0], [next, v0], [foot(u), foot(next)], u >= u1 ? 96.9 : [over(u), over(next)])
    kit.box(u - 0.035, u + 0.035, v0 - 0.1, v0 + 0.05, foot(u), ceiling(u), [0.36, 0.37, 0.38], {
      top: null,
      under: null,
    })
    // Tall pale fins, each at its own height.
    const h = (Math.sin(i * 12.9898) * 43758.5453) % 1,
      r = Math.abs(h)
    if (u > u0 && u < u1 && i % 5 !== 2)
      kit.box(u - 0.05, u + 0.05, v0 + 0.05, v0 + 0.5, 97.4 + (r > 0.5 ? 0 : 1.2), 101 + r * 4, FIN)
    if (u > u0 && u < right - 1 && i % 3 !== 1)
      kit.box(u - 0.05, u + 0.05, v0 + 0.05, v0 + 0.5, 90.2 + r * 0.5, u < u1 ? 94.2 + r * 2 : 93.8, FIN)
  })
  for (const y of [90.4, 95, 99.4, 101.2, 103, 105.4])
    kit.box(u0, y < 96.9 ? right : u1, v0 - 0.06, v0 + 0.04, y - 0.035, y + 0.035, [0.36, 0.37, 0.38])
  // Dark glass where each floor meets the front.
  for (const [y, to] of [
    [92.75, right],
    [97.15, u1],
  ])
    kit.box(u0, to, v0 - 0.12, v0 + 0.055, y, y + 1.1, NAVY)
  // The last of the front, beside the pizza place, meets the box above it.
  kit.strip([u1, v0], [right, v0], 96.2, 96.95, NAVY)

  /* ---- inside ---- */
  // Pairs of timber columns, one pair under each fold.
  for (let i = 3; i <= 12; i++) {
    const u = first + i * fold,
      y = i <= 9 ? LOW + 0.1 : 96.9
    for (const d of [-0.3, 0.3])
      kit.box(u + d - 0.17, u + d + 0.17, 47.2, 48.1, kit.ground(u, 47.5) - 0.3, y, GLULAM, { top: null, under: null })
  }
  // Two walkways along the glass, boarded underneath.
  for (const y of [93.6, 97.9]) {
    kit.box(u0, 62, 44.9, 48.4, y - 0.62, y, STEEL, { under: null, top: [0.55, 0.54, 0.5] })
    kit.boards(rect(u0, 62, 44.9, 48.4), y - 0.64, wood)
    kit.clear([u0, 44.9], [62, 44.9], y, y + 1.1)
  }
  // The far side: open floors with pale edges.
  const open = made(TEXTURE.panel, [1.3, 1.28, 1.2], { win: [0.985, 0.74, 0.02, 0.5], kind: 2, bay: 4.55, storey: 4.3 })
  kit.wall([u0, 27.8], [62.3, 27.8], 84.9, 106.4, open)
  kit.wall([62.3, 27.8], [70, 27.8], 84.9, 97.2, open)
  kit.wall([u0, 48.6], [u0, 27.8], 85, LOW, pale)
  kit.wall([62.3, 27.8], [62.3, 48.6], 97.9, LOW, pale)
  kit.wall([70, 27.8], [70, 48.6], 85, 97, pale)
  kit.lid(rect(56, 70, 27.8, 48.6), 97, SOFFIT, { down: true })
  kit.box(u0, 62.3, 25.6, 28.4, 106.4, 107.8, SOFFIT)
  // Wooden trusses across the hall under the folds. They stand under the bottom of each fold, so they stop below it.
  const chord = LOW - 0.3,
    tie = chord - 1.2
  for (let i = 3; i <= 10; i++) {
    const u = first + i * fold
    kit.bar([u, 28, tie], [u, 47.4, tie], 0.3, 0.45, GLULAM)
    kit.bar([u, 28, chord], [u, 47.4, chord], 0.24, 0.3, GLULAM)
    for (let j = 0; j < 8; j++) {
      const a = 28 + j * 2.42
      kit.bar([u, a, tie + 0.1], [u, a + 1.21, chord], 0.18, 0.18, GLULAM)
      kit.bar([u, a + 1.21, chord], [u, a + 2.42, tie + 0.1], 0.18, 0.18, GLULAM)
    }
  }
  // A pale floor that follows the land, which falls away towards the pizza place.
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 10; j++) {
      const [p, q] = [u0 + i * 2.25, 27.8 + j * 2.08]
      kit.lid(rect(p, p + 2.25, q, q + 2.08), (u, v) => kit.ground(u, v) + 0.14, [0.23, 0.21, 0.185])
    }
  theNest(kit, 38.6, 37)
}

// The theatre that gives the building its name: a round room of upright wooden slats in a smooth wooden bowl, on thin legs.
function theNest(kit, u, v) {
  const n = 40,
    // A rounded square, as wide as the plans show it.
    on = (t, grow) => {
      const [c, s] = [Math.cos(t), Math.sin(t)],
        r = 1 / (Math.abs(c) ** 3 + Math.abs(s) ** 3) ** (1 / 3)
      return [u + c * r * 8.2 * grow, v + s * r * 6 * grow]
    },
    bowl = [
      [0, 91.6],
      [0.5, 91.75],
      [0.76, 92.3],
      [0.92, 93.2],
      [1, 94.6],
    ],
    pine = [0.72, 0.42, 0.17],
    slat = [0.36, 0.17, 0.07]
  for (let i = 0; i < n; i++) {
    const [a, b] = [((i + 1) / n) * 2 * Math.PI, (i / n) * 2 * Math.PI]
    for (let j = 0; j + 1 < bowl.length; j++) {
      const [g0, y0] = bowl[j],
        [g1, y1] = bowl[j + 1]
      kit.face(
        j
          ? [
              [...on(a, g0), y0],
              [...on(b, g0), y0],
              [...on(b, g1), y1],
              [...on(a, g1), y1],
            ]
          : [
              [...on(a, g0), y0],
              [...on(b, g1), y1],
              [...on(a, g1), y1],
            ],
        pine,
      )
    }
    kit.strip(on(a, 0.95), on(b, 0.95), 94.6, 101.6, [0.02, 0.016, 0.014])
  }
  for (let i = 0; i < n * 2; i++) {
    const t = (i / (n * 2)) * 2 * Math.PI,
      p = on(t, 0.955),
      q = on(t, 1.01),
      d = 0.05
    const [c, s] = [Math.cos(t), Math.sin(t)]
    kit.strip([q[0] - s * d, q[1] + c * d], [q[0] + s * d, q[1] - c * d], 94.6, 101.9, slat)
    kit.strip(p, q, 94.6, 101.9, slat)
    kit.strip(q, p, 94.6, 101.9, slat)
  }
  for (const [x, z] of [
    [-3.4, -2.2],
    [3.4, -2.2],
    [-3.4, 2.6],
    [3.4, 2.6],
  ])
    kit.tube(
      [
        [u + x, v + z, 84, 0.2],
        [u + x, v + z, 92, 0.2],
      ],
      { ...made(TEXTURE.panel, [0.4, 0.42, 0.42]) },
      8,
    )
}
