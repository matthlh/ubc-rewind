// The Irving K. Barber Learning Centre: the grey stone library of 1925 in the middle, with a glass wing on each side and a
// tall glass box behind it on East Mall. The outline, with its bays, comes from the campus map, and the heights and the
// slopes of the roofs from the height scan, except on the north end. Where the windows and doors go is read off
// photographs (docs/BUILDING.md has the links), so how many there are is right or close and their exact places are not.
//
// along is metres south and across is metres west, from the middle of the stone library. Heights are the world's own.
import { shade as bakedShade } from './ikb-shade.js'
import * as patio from './ikb-terrace.js'
import { eastDoors, stairwell, awning, fins } from './ikb-glass.js'
import { greatWindow, gable, pinnacle } from './ikb-hall.js'
import { entrance, floor as doorFloor, rails, westName } from './ikb-entrance.js'
import {
  add,
  band,
  block,
  CAP,
  checks,
  CUT,
  dressed,
  foot,
  framed,
  lights,
  patch,
  pointed,
  shade,
  SLIM,
  stone,
  windowed,
} from './ikb-stone.js'
import { between, glazed, made, rect, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (s, w) => [-14 + 0.4808 * s - 0.8768 * w, -222 + 0.8768 * s + 0.4808 * w]

// The wings: the top of the ground floor, the flat roof and the wall that stands up round it.
const [GROUND, DECK, PARAPET] = [89.9, 101.9, 102.4]
// The stone library. MID is the line its front is the same on both sides of.
const [MID, HALF] = [-1.1, 15.8],
  [NORTH, SOUTH] = [MID - HALF, MID + HALF],
  // The hall: its west and east walls, and the ridge between them.
  [HALL, BACK, RIDGE] = [17, -1, 8.2],
  [EAVE, CROWN, PEAK, BACK_EAVE] = [106.6, 107, 110.2, 105.4],
  // The two blocks that stand forward of it, and the way in between them.
  [FRONT, BLOCK_TOP, GAP] = [31.2, 98.9, 5.3],
  [PORCH, PORCH_TOP] = [28.3, 92.9],
  // What ikb-entrance.js needs to know to build the way in.
  DOOR = { MID, GAP, PORCH, FRONT, PORCH_TOP, HALL }
// The glass box on East Mall, and the roof that climbs to its front.
const BOX = { north: -8.9, south: 6.7, front: -29.1, step: -27.7, under: 90.1, top: 110.6, low: 101.5 }
// Separate bronze doors and lettering replace the standard door mesh and name board at this entrance.
export function mainDoors(d, name) {
  const [s, w, y] = westName(DOOR),
    [x, z] = place(s, w),
    label = name.toUpperCase()
  return [
    {
      ...d,
      label: label.replace('K.', 'K'),
      width: 8.1,
      height: 0.44,
      y: d.y + 2.93,
      x: d.x + d.nx * 0.1,
      z: d.z + d.nz * 0.1,
    },
    { x, y, z, nx: -d.nx, nz: -d.nz, label, width: 2.65, height: 0.204 },
  ]
}
const boxRoof = w => BOX.low + ((BACK - w) * (BOX.top - BOX.low)) / (BACK - BOX.front)
// The block on the north end. Its roof climbs to the north, and how steeply is a guess.
const END = { north: -77.6, south: -70, east: -12.1, west: 6.5, from: -66 }
const endRoof = s => DECK + 0.1 + (END.from - s) * 0.36

export const base = [
  [-70.5, -26.2],
  [-70.5, -21.6],
  [-77.5, -21.6],
  [-77.5, -12.1],
  [-77.6, -12.1],
  [-77.6, 6.5],
  [-70, 6.5],
  [-70, 20.8],
  [-58.5, 20.8],
  [-58.5, 22.5],
  [-51.6, 22.5],
  [-51.6, 20.7],
  [-49.3, 20.7],
  [-49.3, 22.3],
  [-42.4, 22.3],
  [-42.4, 20.7],
  [-40, 20.7],
  [-40, 22],
  [-33.3, 22],
  [-33.3, 20.7],
  [-31.1, 20.7],
  [-31.1, 22.1],
  [-24.1, 22.1],
  [-24.1, 20.9],
  [-22.3, 20.9],
  [-22.3, 16],
  [NORTH, 16],
  [NORTH, FRONT],
  [-13.6, FRONT],
  [-13.6, 33.3],
  [-8.9, 33.3],
  [-8.9, FRONT],
  [MID - GAP, FRONT],
  [MID - GAP, PORCH],
  [MID + GAP, PORCH],
  [MID + GAP, FRONT],
  [6.5, FRONT],
  [6.5, 33.3],
  [11.4, 33.3],
  [11.4, FRONT],
  [SOUTH, FRONT],
  [SOUTH, 15.9],
  [19.3, 15.9],
  [19.3, 20.7],
  [21.4, 20.7],
  [21.4, 22.2],
  [40.4, 22.2],
  [40.4, 20.8],
  [53, 20.8],
  [53, 14.3],
  [54.1, 14.3],
  [54.1, -1.8],
  [52.8, -1.8],
  [52.8, -12],
  [54, -12],
  [54, -27],
  [45, -27],
  [45, -26.3],
  [40.4, -26.3],
  [40.4, -27.9],
  [26.6, -27.9],
  [26.6, -26.3],
  [13.8, -26.3],
  [13.8, -27.7],
  [6.7, -27.7],
  [-8.9, -27.7],
  [-16.1, -27.7],
  [-16.1, -26.2],
  [-24.1, -26.2],
  [-24.1, -27.6],
  [-30.3, -27.6],
  [-30.3, -26.1],
  [-33.3, -26.1],
  [-33.3, -27.6],
  [-39.6, -27.6],
  [-39.6, -26.1],
  [-42.2, -26.1],
  [-42.2, -27.6],
  [-48.6, -27.6],
  [-48.6, -26.1],
  [-51.5, -26.1],
  [-51.5, -27.6],
  [-57.7, -27.6],
  [-57.7, -26.2],
  [-60.5, -26.2],
  [-60.5, -27.6],
  [-66.8, -27.6],
  [-66.8, -26.2],
]

const PALE = [1.58, 1.56, 1.46]
// Shallow horizontal joints in the precast cladding.
const jointed = { seed: 0.6, accent: [0, 0, 0, 5] },
  precast = made(TEXTURE.panel, PALE, jointed),
  // One narrow window to each bay, as tall as the piece of wall it is on.
  slot = tall =>
    made(TEXTURE.panel, PALE, {
      win: [0.155, 0.81, 0.095, 0.3],
      ...{ kind: 0, bay: 3.9, storey: tall, frame: 0.3, glass: [0.18, 0.27, 0.36], ...jointed },
    }),
  shopfront = made(TEXTURE.panel, PALE, {
    win: [0.72, 0.34, 0.42, 0.2],
    ...{ kind: 0, bay: 3.4, storey: 4.5, frame: 0.3, glass: [0.5, 0.62, 0.7], ...jointed },
  }),
  SKY = [0.089, 0.187, 0.293],
  curtain = glazed({ tint: [0.9, 0.95, 1], kind: 6, bay: 1.72, storey: 1.98, frame: 0.3, glass: SKY }),
  // The south wing's wide bay has bigger panes.
  wide = glazed({ tint: [0.9, 0.95, 1], kind: 6, bay: 1.58, storey: 2.66, frame: 0.3, glass: SKY }),
  // The bays on East Mall have lower panes.
  lowPanes = glazed({ tint: [0.9, 0.95, 1], kind: 6, bay: 1.72, storey: 1.36, frame: 0.45, glass: SKY }),
  // The tall box on East Mall is smooth glass that mirrors the sky, ten panes across and fourteen up.
  mirror = glazed({
    kind: 6,
    bay: 1.56,
    win: [0.995, 0.995, 0.0025, 0.01],
    storey: 1.46,
    frame: 0.09,
    glass: [0.54, 0.69, 0.81],
    accent: [0, 0, 0, 10], // Silver glass over the entrance.
  }),
  doors = glazed({ kind: 6, bay: 1.95, storey: 1.6, frame: 0.13, glass: [0.09, 0.16, 0.19] }),
  panels = made(TEXTURE.panel, [0.5, 0.52, 0.56], { seed: 0.8 })
const CHARCOAL = [0.15, 0.17, 0.2],
  SILVER = [0.6, 0.62, 0.65],
  LID = [0.17, 0.19, 0.22],
  ROOF = [0.3, 0.3, 0.29],
  // The old library's slates.
  SLATE = [0.07, 0.075, 0.085],
  PLUM = [0.27, 0.24, 0.3]

const turn = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
const swap = y => (Array.isArray(y) ? [y[1], y[0]] : y)
// The ends and heights of a wall, put left to right for someone standing at from.
const seen = (a, b, from, y0, y1) => (turn(a, b, from) > 0 ? [a, b, y0, y1] : [b, a, swap(y0), swap(y1)])
// A wall between two points, whichever way round they are given.
const up = (kit, a, b, from, y0, y1, style) => kit.wall(...seen(a, b, from, y0, y1), style)
// The same, in one plain colour.
const plate = (kit, a, b, from, y0, y1, color) => kit.strip(...seen(a, b, from, y0, y1), color)
const middle = (a, b) => between(a, b, 0.5)
// Where one of the two front blocks starts and ends, from north to south. way is -1 for the north one.
const span = way => [MID + way * GAP, MID + way * HALF].sort((p, q) => p - q)

// The steps, the landing and the bridge outside the west door are things to stand on, and their glass stops you.
export const floor = (s, w) => doorFloor(s, w, DOOR) ?? patio.floor(s, w)
export const posts = [...rails(DOOR), ...patio.posts]
// The straight map link to this door crosses the glass. Approach along the terrace from the south steps.
export const approach = { door: place(28.8, 23.6), via: place(56.3, 23.6) }

export function build(kit) {
  const wall = kit.walls.aTint.length,
    roof = kit.roofs.color.length
  library(kit)
  const tints = kit.walls.aTint,
    colours = kit.roofs.color
  lightStone(tints.all ?? tints, wall, colours.all ?? colours, roof)
  hallRoof(kit)
  for (const face of FACES) run(kit, face)
  patio.terrace(kit)
  stairwell(kit)
  awning(kit)
  box(kit)
  northEnd(kit)
  roofs(kit)
}

/* ---------- The stone library ---------- */
// The mesh is appended to shared campus buffers. Only tint the section just added.
function lightStone(walls, startWall, trim, startTrim) {
  const bytes = atob(bakedShade)
  // Two vertices per byte. An odd vertex count leaves the last high nibble unused.
  const vertices = (walls.length - startWall + trim.length - startTrim) / 3
  if (Math.ceil(vertices / 2) !== bytes.length) return
  let v = 0
  for (const [colours, start] of [
    [walls, startWall],
    [trim, startTrim],
  ]) {
    for (let i = start; i < colours.length; i += 3, v++) {
      const shadow = (bytes.charCodeAt(v >> 1) >> ((v % 2) * 4)) & 15
      // Warm highlights give way to cooler shade in the deep openings.
      const light = 1.12 - 0.045 * shadow
      colours[i] *= light * 1.045
      colours[i + 1] *= light
      colours[i + 2] *= light * 0.95 + 0.003 * shadow
    }
  }
}

export function library(kit) {
  for (const way of [-1, 1]) frontBlock(kit, way)
  entrance(kit, DOOR)
  hallFront(kit)
  // The hall's two ends stand above the wings, with a stone post on the front corner of each.
  for (const [s, way, link] of [
    [NORTH, -1, 16],
    [SOUTH, 1, 15.9],
  ]) {
    const from = [s + way * 30, RIDGE]
    // The short piece of stone between the wing's glass and the block that stands forward.
    up(kit, [s, link], [s, HALL], from, foot(kit, [s, link], [s, HALL]), DECK, stone)
    up(kit, [s, BACK], [s, RIDGE], from, DECK, [BACK_EAVE + 0.6, PEAK + 0.6], stone)
    up(kit, [s, RIDGE], [s, HALL], from, DECK, [PEAK + 0.6, CROWN + 0.2], stone)
    const post = rect(s - 0.4, s + 0.4, HALL - 0.7, HALL + 0.1)
    block(kit, post, CROWN - 0.5, CROWN + 0.4, stone)
    pinnacle(kit, s, HALL - 0.3, CROWN + 0.4, 0.38)
  }
  // A band of glass under the back of the roof.
  up(kit, [NORTH, BACK], [SOUTH, BACK], [MID, BACK - 30], DECK, BACK_EAVE, curtain)
}

// One of the two blocks that stand forward, with its big window in a bay. way is -1 for the north one.
function frontBlock(kit, way) {
  const [s0, s1] = span(way),
    ring = rect(s0, s1, HALL, FRONT),
    row = (y0, y1) =>
      [-3.6, 0, 3.6].flatMap(d => framed(7.1 + d - 0.65, 7.1 + d + 0.65, y0, y1, lights(0.65, 1.3), SLIM)),
    // Two small windows look over the terrace from the side that faces the way in.
    small = [-2.6, 2.6].flatMap(d => framed(7.1 + d - 0.5, 7.1 + d + 0.5, 94, 95.6, lights(0.5, 1.6), SLIM)),
    holes = { [MID + way * HALF]: [...row(93.3, 95.9), ...row(88.7, 90.5)], [MID + way * GAP]: small }
  for (const [a, b] of sides(ring)) {
    if (a[1] === HALL && b[1] === HALL) continue
    // The side that faces away from the way in has two rows of three windows.
    windowed(kit, a, b, foot(kit, a, b), BLOCK_TOP, stone, (a[0] === b[0] && holes[a[0]]) || [])
  }
  kit.lid(ring, BLOCK_TOP - 0.5, LID)
  band(kit, s0, s1, FRONT, BLOCK_TOP - 0.3, BLOCK_TOP)
  // The low pointed roof light in the middle of its roof.
  const [cs, cw] = [(s0 + s1) / 2, (HALL + FRONT) / 2 + 1],
    light = rect(cs - 1.8, cs + 1.8, cw - 1.8, cw + 1.8)
  for (const [a, b] of sides(light))
    kit.face(
      [
        [...a, BLOCK_TOP - 0.5],
        [...b, BLOCK_TOP - 0.5],
        [cs, cw, BLOCK_TOP + 0.8],
      ],
      CHARCOAL,
    )
  // The bay: a window of six lights above and a low one below, under a stone hood. It is the same rough stone as the
  // walls, with smooth stone round the windows and in a course under the hood.
  const mid = MID + way * 10.1,
    bay = rect(mid - 2.4, mid + 2.4, FRONT, FRONT + 2.1),
    low = kit.ground(mid, FRONT + 2.5) - 0.5,
    glass = lights(0.65, 1.6),
    ahead = [...framed(0.32, 4.48, 92.65, 96.1, glass), ...framed(0.32, 4.48, 88.7, 90.55, glass)],
    beside = framed(0.45, 1.65, 92.9, 96.1, lights(0.6, 1.6), SLIM),
    course = { s0: 0, y0: 96.45, y1: 96.9, look: dressed }
  for (const [a, b] of sides(bay)) {
    if (a[1] === FRONT && b[1] === FRONT) continue
    const s1 = Math.hypot(b[0] - a[0], b[1] - a[1])
    windowed(kit, a, b, low, 96.9, stone, [...(a[1] === b[1] ? ahead : beside), { ...course, s1 }])
    // The hood shades the top of the bay.
    shade(kit, a, b, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), 95.8, 96.9, 'top', 1.45)
  }
  // The front wall is shaded each side of the bay, and under the course along its top.
  const [left, right] = [
    [s0, FRONT],
    [s1, FRONT],
  ]
  shade(kit, left, right, mid - 3.9 - s0, mid - 2.4 - s0, foot(kit, left, right), 96.9, 'right', 1.35)
  shade(kit, left, right, mid + 2.4 - s0, mid + 3.9 - s0, foot(kit, left, right), 96.9, 'left', 1.35)
  shade(kit, left, right, 0, s1 - s0, BLOCK_TOP - 0.8, BLOCK_TOP - 0.3, 'top', 1.15)
  // The side that faces the way in is drawn darker towards the corner it makes with the hall, and lower down towards
  // the corner it makes with the wall the doors are in.
  const [corner, front] = [
      [MID + way * GAP, HALL],
      [MID + way * GAP, FRONT],
    ],
    [a, b] = way < 0 ? [front, corner] : [corner, front],
    deep = FRONT - HALL,
    // The piece of this wall from d0 to d1 metres west of the hall. The wall runs the other way on the north block.
    piece = (d0, d1) => (way < 0 ? [deep - d1, deep - d0] : [d0, d1]),
    hallEnd = way < 0 ? 'right' : 'left'
  shade(kit, a, b, ...piece(0.5, deep), PORCH_TOP, BLOCK_TOP, hallEnd, 1.4)
  shade(kit, a, b, ...piece(PORCH - HALL, PORCH - HALL + 1.7), foot(kit, a, b), PORCH_TOP, hallEnd, 1.25)
  // A narrow granite parapet rises above the projecting hood.
  kit.slab(rect(mid - 2.7, mid + 2.7, FRONT, FRONT + 2.4), 96.9, 97.08, [0.16, 0.15, 0.13])
  block(kit, rect(mid - 2.4, mid + 2.4, FRONT, FRONT + 2.1), 97.08, 97.78, stone)
  kit.slab(rect(mid - 2.5, mid + 2.5, FRONT, FRONT + 2.2), 97.78, 97.88, CUT)
  kit.box(mid - 2.48, mid + 2.48, FRONT, FRONT + 2.19, 88.36, 88.55, CAP)
  for (const d of [-1.28, 0, 1.28]) patch(kit, mid + d - 0.45, mid + d + 0.45, FRONT + 2.117, 86.4, 87.22)
  shade(kit, [mid - 2.4, FRONT + 2.1], [mid + 2.4, FRONT + 2.1], 0, 4.8, 87.9, 88.36, 'top', 1.1)
  // One raised stone in the middle of the wall's top, over the bay.
  block(kit, rect(mid - 0.55, mid + 0.55, FRONT - 0.5, FRONT), BLOCK_TOP, BLOCK_TOP + 0.45, stone, CAP)
  // A pier stands a little forward on each front corner and stops short of the top, under a panel of stone squares.
  for (const at of [MID + way * GAP, MID + way * (HALF - 0.4)]) {
    block(kit, rect(at - 0.7, at + 0.7, FRONT - 1.2, FRONT + 0.3), null, BLOCK_TOP - 1, stone, CAP)
    checks(kit, at - 0.6, FRONT + 0.3, BLOCK_TOP - 1.9, 4, 0.3)
  }
}

// The hall's west wall, behind and above the two blocks: the big pointed window, a tall window each side of it, and the
// low gable over them.
function hallFront(kit) {
  const big = { s0: GAP - 2, s1: GAP + 2, y0: 96.9, y1: 103.6, spring: 102, tracery: true, look: lights(0.67, 2.2) },
    jamb = way => ({ s0: GAP + way * 2.15 - 0.15, s1: GAP + way * 2.15 + 0.15, y0: 96.9, y1: 102, look: dressed }),
    tall = d => framed(GAP + d - 0.72, GAP + d + 0.72, 96.9, 101.7, lights(0.72, 1.6), SLIM)
  const [a, b] = [
    [MID - GAP, HALL],
    [MID + GAP, HALL],
  ]
  windowed(kit, a, b, PORCH_TOP, CROWN, stone, [big, jamb(-1), jamb(1), ...tall(-3.9), ...tall(3.9)])
  // This wall stands back between the two blocks, so it is shaded up each side as high as they go, with the shade
  // thinning out above them, and along the terrace at its foot.
  shade(kit, a, b, 0.4, GAP * 2 - 0.4, PORCH_TOP, BLOCK_TOP, 'all', 1)
  shade(kit, a, b, 0.4, GAP * 2 - 0.4, BLOCK_TOP, BLOCK_TOP + 2.5, 'bottom', 1)
  for (const [s0, s1, edge, above] of [
    [0.4, 3.6, 'left', 'leftFoot'],
    [GAP * 2 - 3.6, GAP * 2 - 0.4, 'right', 'rightFoot'],
  ]) {
    shade(kit, a, b, s0, s1, PORCH_TOP, BLOCK_TOP, edge, 1.2)
    shade(kit, a, b, s0, s1, BLOCK_TOP, BLOCK_TOP + 2.5, above, 1.2)
  }
  shade(kit, a, b, 0.4, GAP * 2 - 0.4, PORCH_TOP, PORCH_TOP + 1, 'bottom', 1.1)
  pointed(kit, MID - 2, MID + 2, HALL + 0.01, big.spring, big.y1)
  greatWindow(kit, MID, HALL, big)
  kit.box(MID - GAP, MID + GAP, HALL, HALL + 0.44, 96.67, 96.9, CAP)
  // A buttress between the big window and the tall one each side of it. Its face is shaded like the wall behind it.
  for (const way of [-1, 1]) {
    const [s0, s1] = [MID + way * 2.65 - 0.3, MID + way * 2.65 + 0.3],
      [left, right] = [
        [s0, HALL + 0.45],
        [s1, HALL + 0.45],
      ]
    block(kit, rect(s0, s1, HALL, HALL + 0.45), 96.9, 100.2, stone, CAP)
    pinnacle(kit, (s0 + s1) / 2, HALL + 0.24, 100.2, 0.32)
    shade(kit, left, right, 0, 0.6, 96.9, BLOCK_TOP, 'all', 1)
    shade(kit, left, right, 0, 0.6, BLOCK_TOP, 101.3, 'bottom', 1)
  }
  // The coping up each side of the gable.
  band(kit, MID - GAP, MID, HALL, [CROWN - 0.3, PEAK], [CROWN, PEAK + 0.3])
  band(kit, MID, MID + GAP, HALL, [PEAK, CROWN - 0.3], [PEAK + 0.3, CROWN])
  // The low arched door onto the terrace.
  patch(kit, MID - 1.3, MID + 1.3, HALL + 0.04, PORCH_TOP, 94.6)
  pointed(kit, MID - 1.3, MID + 1.3, HALL + 0.05, 94.1, 94.6)
  kit.panel(
    [
      [MID - GAP, HALL, CROWN],
      [MID + GAP, HALL, CROWN],
      [MID, HALL, PEAK + 0.3],
    ],
    stone,
    [
      [60, 21],
      [60 + GAP * 2, 21],
      [60 + GAP, 24.5],
    ],
  )
  gable(kit, MID, HALL, GAP, CROWN, PEAK)
  // The piers that the middle stands forward on.
  // The half of each that shows is in the darkest corner, so its two faces there are shaded too.
  for (const way of [-1, 1]) {
    const [s, inner] = [MID + way * GAP, MID + way * (GAP - 0.4)],
      [back, face] = [
        [inner, HALL],
        [inner, HALL + 0.5],
      ],
      ahead = [
        [Math.min(s, inner), HALL + 0.5],
        [Math.max(s, inner), HALL + 0.5],
      ]
    block(kit, rect(s - 0.4, s + 0.4, HALL, HALL + 0.5), PORCH_TOP, 105.6, stone)
    shade(kit, ...ahead, 0, 0.4, PORCH_TOP, BLOCK_TOP, 'all', 1.2)
    shade(kit, ...(way < 0 ? [face, back] : [back, face]), 0, 0.5, PORCH_TOP, BLOCK_TOP, 'all', 1.2)
  }
  for (const way of [-1, 1]) {
    const [s0, s1] = span(way),
      at = (s0 + s1) / 2 - s0
    const [a, b] = [
      [s0, HALL],
      [s1, HALL],
    ]
    windowed(kit, a, b, BLOCK_TOP - 0.5, CROWN, stone, framed(at - 0.6, at + 0.6, 100.2, 101.9, lights(0.6, 1.7), SLIM))
    // Shade where this wall rises out of the block's roof, and under the course along its top.
    shade(kit, a, b, 0, s1 - s0, BLOCK_TOP - 0.5, BLOCK_TOP + 0.9, 'bottom', 1.2)
    shade(kit, a, b, 0, s1 - s0, CROWN - 0.8, CROWN - 0.25, 'top', 1.1)
    for (const [left, right] of [
      [s0, s0 + at - 0.9],
      [s0 + at + 0.9, s1],
    ]) {
      kit.box(left, right, HALL, HALL + 0.22, 103, 103.16, CAP)
      shade(kit, a, b, left - s0, right - s0, 102.6, 103, 'top', 1.3)
    }
    kit.box(s0 + at - 2.3, s0 + at + 2.3, HALL, HALL + 0.24, 105.32, 105.52, CAP)
    shade(kit, a, b, at - 2.3, at + 2.3, 104.6, 105.32, 'top', 1.35)
    band(kit, s0, s1, HALL, CROWN - 0.25, CROWN)
    // The band of stone squares under the top.
    checks(kit, s0 + at - 2, HALL, 105.6, 8, 0.5)
  }
}

// The old library's roof: two long slopes, and the small gable roof that meets them over the big window.
function hallRoof(kit) {
  const west = (s, w) => EAVE + ((HALL - w) * (PEAK - EAVE)) / (HALL - RIDGE),
    east = (s, w) => BACK_EAVE + ((w - BACK) * (PEAK - BACK_EAVE)) / (RIDGE - BACK)
  kit.lid(rect(NORTH, SOUTH, RIDGE, HALL), west, SLATE, { kind: KIND.shingle })
  kit.lid(rect(NORTH, SOUTH, BACK, RIDGE), east, SLATE, { kind: KIND.shingle })
  // Each side of the gable roof is a triangle from the wall back to the ridge.
  const gable = (s, w) =>
    CROWN + (1 - Math.abs(s - MID) / GAP) * (PEAK + 0.3 - CROWN) - ((HALL - w) / (HALL - RIDGE)) * 0.25
  for (const way of [-1, 1])
    kit.lid(
      [
        [MID + way * GAP, HALL],
        [MID, HALL],
        [MID, RIDGE],
      ],
      gable,
      SLATE,
      { kind: KIND.shingle },
    )
}

/* ---------- The wings ---------- */
// Each face of the wings, walked from one end to the other. at(along, out) gives a point, out is the way the face looks,
// and each piece is [where it ends, how far out it stands, what it is]:
//   bay    a glass bay standing forward, with a sloping metal lid that reaches back over the roof
//   link   glass from the ground to the roof
//   pier   plain pale concrete
//   slots  pale concrete with narrow windows
//   corner the glass corner on East Mall with doors under it
//   box    the tall glass box, which box() draws
// A piece can name its own glass after that.
const WEST = {
  at: (t, d) => [t, d],
  out: [0, 1],
  ground: 88.5,
  lid: [104.8, 7.4],
  proud: 1.6,
  shades: true,
  plinth: precast,
}
const EAST = { at: (t, d) => [t, d], out: [0, -1], ground: GROUND, lid: [104.8, 8.2], proud: 1.5, glass: lowPanes }
const FACES = [
  {
    ...WEST,
    from: -70,
    pieces: [
      [-58.5, 20.8, 'slots'],
      [-51.6, 22.5, 'bay'],
      [-49.3, 20.7, 'pier'],
      [-42.4, 22.3, 'bay'],
      [-40, 20.7, 'pier'],
      [-33.3, 22, 'bay'],
      [-31.1, 20.7, 'pier'],
      [-24.1, 22.1, 'bay'],
      [-22.3, 20.9, 'pier'],
      [NORTH, 16, 'link'],
    ],
  },
  {
    ...WEST,
    from: SOUTH,
    // These doors open onto the raised terrace. Five rows of glass start above their transoms.
    ground: 92.35,
    lid: [104.9, 9.3],
    terrace: true,
    slotsFrom: 89.6,
    pieces: [
      [19.3, 15.9, 'link'],
      [21.4, 20.7, 'pier'],
      [40.4, 22.2, 'bay', wide],
      [53, 20.8, 'slots'],
    ],
  },
  {
    ...{
      at: (t, d) => [d, t],
      out: [1, 0],
      ground: GROUND,
      lid: [104.7, 9.5],
      proud: 1.2,
      shades: true,
      plinth: precast,
    },
    from: 20.8,
    pieces: [
      [14.3, 53, 'pier'],
      [-1.8, 54.1, 'bay'],
      [-12, 52.8, 'slots'],
      [-27, 54, 'corner'],
    ],
  },
  {
    ...EAST,
    from: 54,
    pieces: [
      [45, -27, 'corner'],
      [40.4, -26.3, 'pier'],
      [26.6, -27.9, 'bay'],
      [13.8, -26.3, 'slots'],
      [6.7, -27.7, 'bay'],
      [-8.9, -29.1, 'box'],
      [-16.1, -27.7, 'bay'],
      [-24.1, -26.2, 'slots'],
      [-30.3, -27.6, 'bay'],
      [-33.3, -26.1, 'link'],
      [-39.6, -27.6, 'bay'],
      [-42.2, -26.1, 'link'],
      [-48.6, -27.6, 'bay'],
      [-51.5, -26.1, 'link'],
      [-57.7, -27.6, 'bay'],
      [-60.5, -26.2, 'link'],
      [-66.8, -27.6, 'bay'],
      [-70.5, -26.2, 'pier'],
    ],
  },
  // The north wall of the north wing, either side of the block on its end.
  { at: (t, d) => [d, t], out: [-1, 0], ground: GROUND, from: 6.5, pieces: [[20.8, -70, 'slots']] },
  { at: (t, d) => [d, t], out: [-1, 0], ground: GROUND, from: -26.2, pieces: [[END.east, -70.5, 'pier']] },
]

// How high the underside of a bay's lid is, so many metres behind the bay's glass.
const underLid = (face, behind) =>
  DECK + 0.1 + ((face.lid[0] - DECK - 0.1) * (face.lid[1] - behind)) / (face.lid[1] + 0.6) - 0.18

function run(kit, face) {
  let t0 = face.from
  face.pieces.forEach(([t1, d, kind, glass], i) => {
    const [a, b] = [face.at(t0, d), face.at(t1, d)]
    skin(kit, face, a, b, add(middle(a, b), face.out, 40), kind, glass ?? face.glass)
    if (kind === 'bay') lid(kit, face, a, b, glass ?? face.glass ?? curtain)
    const next = face.pieces[i + 1]
    if (next && next[1] !== d) {
      // The short wall where one piece stands further out than the next. It looks like whichever stands out.
      const c = face.at(t1, next[1]),
        proud = (d - next[1]) * (face.out[0] + face.out[1]) > 0,
        beside = face.at(t1 + (proud ? 1 : -1) * Math.sign(t1 - t0) * 8, (d + next[1]) / 2),
        [like, its] = proud ? [kind, glass] : [next[2], next[3]],
        gap = Math.abs(d - next[1])
      skin(kit, face, b, c, beside, like === 'slots' ? 'pier' : like, its ?? face.glass, proud ? [0, gap] : [gap, 0])
    }
    t0 = t1
  })
}
// behind is how far each end of the wall is behind the glass of its bay, for the side of a bay.
function skin(kit, face, a, b, from, kind, glass = curtain, behind = [0, 0]) {
  const low = foot(kit, a, b),
    wall = (y0, y1, style) => up(kit, a, b, from, y0, y1, style),
    plinth = face.plinth ?? shopfront
  if (kind === 'pier') wall(low, PARAPET, precast)
  else if (kind === 'link') wall(low, PARAPET, glass)
  else if (kind === 'slots') {
    // Each of the three tiers has its own tall slots.
    const bottom = face.slotsFrom ?? face.ground,
      split = bottom + 4
    wall(low, bottom, plinth)
    wall(bottom, split, slot(4))
    const half = (PARAPET - split) / 2
    wall(split, split + half, slot(half))
    wall(split + half, PARAPET, slot(half))
  } else if (kind === 'bay') {
    // Ribbon windows in the precast band below the East Mall bays.
    if (face.out[1] === -1) {
      wall(low, face.ground - 1.06, precast)
      wall(face.ground - 1.06, face.ground - 0.26, doors)
      wall(face.ground - 0.26, face.ground, precast)
    } else if (face.terrace && a[1] === b[1]) patio.terraceFront(kit, face.ground)
    else wall(low, face.ground, face.terrace ? doors : plinth)
    wall(
      face.ground,
      behind.map(d => underLid(face, d)),
      glass,
    )
  } else if (kind === 'corner') {
    wall(low, GROUND, doors)
    // The two long faces are clear, with a real stair inside. Close only the short returns here.
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 2) wall(GROUND, 101.6, precast)
    wall(101.6, PARAPET + 0.6, precast)
  }
}
// The lid of a bay: thin metal that climbs towards the front and sticks out past the glass, with a silver side each end.
function lid(kit, face, a, b, panes) {
  const [high, deep] = face.lid,
    out = face.out,
    ring = [add(a, out, 0.6), add(b, out, 0.6), add(b, out, -deep), add(a, out, -deep)],
    back = add(a, out, -deep),
    // How far towards the front a point is, from 0 at the back of the lid to 1 at its front edge.
    along = p => ((p[0] - back[0]) * out[0] + (p[1] - back[1]) * out[1]) / (deep + 0.6),
    height = p => DECK + 0.1 + (high - DECK - 0.1) * along(p)
  kit.lid(ring, (s, w) => height([s, w]), LID, { kind: KIND.metal })
  kit.lid(ring, (s, w) => height([s, w]) - 0.18, SILVER, { down: true })
  plate(kit, ring[0], ring[1], add(middle(a, b), out, 40), high - 0.2, high + 0.02, SILVER)
  for (const [end, other] of [
    [a, b],
    [b, a],
  ]) {
    // The glass box covers the end of a bay that stands against it.
    if (face.out[1] === -1 && (end[0] === BOX.north || end[0] === BOX.south)) continue
    const l = Math.hypot(end[0] - other[0], end[1] - other[1]),
      away = [(end[0] - other[0]) / l, (end[1] - other[1]) / l],
      [p, q] = [add(end, out, -face.proud), add(end, out, -deep)]
    plate(kit, p, q, add(middle(p, q), away, 20), DECK - 0.1, [height(p) - 0.18, height(q) - 0.18], SILVER)
    // The thin edge of the lid along this side.
    plate(
      kit,
      add(end, out, 0.6),
      q,
      add(middle(p, q), away, 20),
      [high - 0.2, height(q) - 0.2],
      [high + 0.02, height(q) + 0.02],
      SILVER,
    )
  }
  fins(kit, a, b, out, face.ground, underLid(face, 0), face.shades, panes)
}

/* ---------- The glass box on East Mall ---------- */
function box(kit) {
  const { north, south, front, step, under } = BOX,
    eave = front - 0.7
  // The roof, climbing to the front.
  const ring = rect(north - 0.3, south + 0.3, eave, BACK)
  kit.lid(ring, (s, w) => boxRoof(w), LID, { kind: KIND.metal })
  kit.lid(ring, (s, w) => boxRoof(w) - 0.2, SILVER, { down: true })
  plate(kit, [south + 0.3, eave], [north - 0.3, eave], [MID, front - 40], boxRoof(eave) - 0.25, boxRoof(eave), SILVER)
  // The glass front hangs over the way in, which is dark glass set back under it.
  eastDoors(kit, BOX)
  up(kit, [south, front], [north, front], [MID, front - 40], under, BOX.top - 0.2, mirror)
  kit.lid(rect(north, south, front, step), under, [0.045, 0.06, 0.07], { down: true })
  // Its two sides: glass where it hangs over, and grey panels above the roofs of the bays beside it.
  for (const [s, way] of [
    [north, -1],
    [south, 1],
  ]) {
    const from = [s + way * 30, -15]
    up(kit, [s, front], [s, step], from, under, [BOX.top - 0.2, boxRoof(step) - 0.2], mirror)
    up(kit, [s, step], [s, BACK], from, DECK, [boxRoof(step) - 0.2, boxRoof(BACK) - 0.2], panels)
  }
}

/* ---------- The block on the north end ---------- */
function northEnd(kit) {
  const { north, south, east, west } = END,
    top = s => endRoof(s) + 0.3,
    stoneTop = 89.6
  // Stone at the bottom and grey panels above, on the three sides you can see.
  const walls = [
    [
      [south, west],
      [north, west],
      [-74, west + 30],
    ],
    [
      [north, west],
      [north, 4.8],
      [north - 30, 5.6],
    ],
    [
      [north, -10.5],
      [north, east],
      [north - 30, -11.3],
    ],
    [
      [north, east],
      [south - 0.5, east],
      [-74, east - 30],
    ],
  ]
  for (const [a, b, from] of walls) {
    up(kit, a, b, from, foot(kit, a, b), stoneTop, stone)
    up(kit, a, b, from, stoneTop, [top(a[0]), top(b[0])], panels)
  }
  // The big window on the north wall: a glass bay that stands out above the stone.
  const [w0, w1, out] = [-10.5, 4.8, -79],
    sill = 92.4
  up(kit, [north, w0], [north, w1], [north - 30, -3], foot(kit, [north, w0], [north, w1]), sill, stone)
  up(kit, [out, w0], [out, w1], [out - 30, -3], sill, top(out), curtain)
  up(kit, [out, w1], [north, w1], [-78.3, w1 + 30], sill, [top(out), top(north)], curtain)
  up(kit, [out, w0], [north, w0], [-78.3, w0 - 30], sill, [top(out), top(north)], curtain)
  kit.lid(rect(out, north, w0, w1), sill, SILVER, { down: true })
  // The roof, and the two sides of it that stand above the wing's roof.
  kit.lid(rect(out - 0.4, END.from, east - 0.3, west + 0.3), top, LID, { kind: KIND.metal })
  plate(kit, [south, west], [END.from, west], [-68, west + 30], DECK, [top(south), top(END.from)], SILVER)
  plate(kit, [south, east], [END.from, east], [-68, east - 30], DECK, [top(south), top(END.from)], SILVER)
  // The low loading bay beside it. Its other two sides are the walls it stands against.
  const bay = rect(-77.5, -70.5, -21.6, east)
  for (const [a, b] of sides(bay))
    if ((a[1] !== east || b[1] !== east) && (a[0] !== -70.5 || b[0] !== -70.5))
      kit.wall(a, b, foot(kit, a, b), 88.7, precast)
  kit.lid(bay, 88.7, ROOF)
}

/* ---------- The flat roofs ---------- */
function roofs(kit) {
  const flat = ring => kit.lid(ring, DECK, ROOF, { kind: KIND.gravel })
  flat([
    [-70.5, -26.2],
    [-70.5, END.east],
    [-70, END.east],
    [-70, 20.8],
    [-22.3, 20.8],
    [-22.3, 16],
    [NORTH, 16],
    [NORTH, -26.2],
  ])
  flat([
    [NORTH, -26.2],
    [NORTH, BACK],
    [BOX.north, BACK],
    [BOX.north, -27.7],
    [-16.1, -27.7],
    [-16.1, -26.2],
  ])
  flat([
    [BOX.south, -27.7],
    [BOX.south, BACK],
    [SOUTH, BACK],
    [SOUTH, -26.3],
    [13.8, -26.3],
    [13.8, -27.7],
  ])
  flat([
    [SOUTH, -26.3],
    [SOUTH, 15.9],
    [19.3, 15.9],
    [19.3, 20.8],
    [53, 20.8],
    [53, 14.3],
    [54.1, 14.3],
    [54.1, -1.8],
    [52.8, -1.8],
    [52.8, -12],
    [54, -12],
    [54, -27],
    [45, -27],
    [45, -26.3],
  ])
  // The plant rooms on top.
  kit.box(-30.2, -15, -21.8, -9.8, DECK, 106.3, PLUM, { kind: KIND.metal })
  kit.box(8.6, 29.4, -21.5, -8.3, DECK, 106.3, PLUM, { kind: KIND.metal })
}
