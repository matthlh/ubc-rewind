// The Totem Park house c̓əsnaʔəm leləm̓, built by hand: a six-storey brick tower with two bends in it, and the low building
// in front that you go in through. The outline and heights come from the campus map and the height scan, and the places of
// the windows from the architects' drawings (docs/BUILDING.md has the links). Its scanned roof had plant rooms and trees
// mixed into it, which came out as torn grey slabs.
// The name was given by the Musqueam people. The sign outside has artwork on it, which is left out here.
//
// Everything here is in the world's own metres (x, z), with heights above the ground floor.
import { between, glazed, made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (x, z) => [x, z]
const FLOOR = 78.35,
  PARAPET = 18.9

// The tower's corners, clockwise on the map from the north-west.
const T = [
  [3.7, 946.8],
  [44, 948.1],
  [43.9, 950.2],
  [76.1, 978.6],
  [103.4, 964.2],
  [108.7, 974.4],
  [73.7, 993],
  [72.8, 991.2],
  [37.1, 959.5],
  [3.3, 958.5],
]
// The low building's walls, from where they leave the tower to where they meet it again. Its roof reaches out past them.
const [W0, W1, W2, W3, G1, F1, F2, F3, D1, D2, S1, S2, S3, S4] = [
  [59.3, 963.8],
  [65, 955.9],
  [73.1, 935],
  [72.7, 921.2],
  // The tall brick corner on the east.
  [84.85, 942.9],
  [85.65, 942.45],
  [87.55, 946.3],
  [87.5, 947.3],
  // The way in, set back under the roof.
  [82.05, 946.6],
  [79.5, 952.9],
  [84, 954.6],
  [79.2, 966.7],
  [75.1, 965.2],
  [68.6, 972],
]
export const base = [...T.slice(0, 3), ...[W0, W1, W2, W3, G1, F1, F2, F3, D1, D2, S1, S2, S3, S4], ...T.slice(3)]

const brick = made(TEXTURE.brick, [2.9, 3.35, 6], { seed: 0.4 }),
  plinth = made(TEXTURE.concrete, [0.8, 0.8, 0.78], { seed: 0.2 }),
  strip = made(TEXTURE.panel, [0.17, 0.175, 0.18], {
    win: [0.94, 0.95, 0.02, 0.1],
    ...{ kind: 1, bay: 1.3, storey: 3.1, frame: 0.12, glass: [0.95, 1, 1.02] },
  }),
  lounge = glazed({ bay: 1.5, storey: 3.1, frame: 0.12, glass: [1.35, 0.85, 0.6] })
const DARK = [0.045, 0.048, 0.05],
  RIBS = [0.075, 0.08, 0.085],
  ROOF = [0.13, 0.138, 0.14],
  WHITE = [0.85, 0.85, 0.83],
  ORANGE = [0.6, 0.17, 0.05]

// Each side of the tower: its two ends from left to right as you face it, how long it is on the drawing, and the strips of
// window on it, as [from, to] on the drawing. A strip can be wider on some floors: [from, to, first floor, last floor].
const FACES = [
  [T[0], T[9], 152, [[68, 84]]],
  [
    ...[T[9], T[8], 434],
    [
      ...[
        [7, 21],
        [53, 69],
        [96, 129],
        [168, 201],
        [158, 168, 5, 6],
        [225, 241],
        [272, 287],
      ],
      ...[
        [311, 345],
        [345, 355, 1, 2],
        [384, 417],
      ],
    ],
  ],
  [
    ...[T[8], T[7], 643],
    [
      ...[
        [8, 23],
        [58, 91],
        [120, 135],
        [156, 171],
        [203, 236],
        [192, 203, 6, 6],
        [263, 301, 1, 6, true],
      ],
      ...[
        [328, 361],
        [361, 372, 5, 6],
        [400, 433],
        [460, 475],
        [497, 512],
        [544, 578],
        [578, 588, 1, 1],
      ],
    ],
  ],
  [
    ...[T[6], T[5], 500],
    [
      ...[
        [3, 18],
        [85, 118],
        [74, 85, 5, 6],
        [149, 165],
        [186, 201],
        [229, 262],
        [300, 334],
        [334, 344, 1, 2],
      ],
      ...[
        [366, 381],
        [397, 411],
        [433, 448],
        [478, 493],
      ],
    ],
  ],
  [T[5], T[4], 150, [[68, 84]]],
  [
    ...[T[4], T[3], 394],
    [
      ...[
        [7, 22],
        [32, 48, 4, 6],
        [73, 106],
        [145, 178],
        [178, 188, 1, 2],
        [207, 222],
        [246, 261],
      ],
      ...[
        [289, 322],
        [322, 332, 5, 6],
        [348, 364],
      ],
    ],
  ],
  [
    ...[T[3], T[2], 594],
    [
      ...[
        [1, 34],
        [34, 44, 1, 1],
        [96, 111],
        [163, 178],
        [226, 289, 3, 6, true],
        [337, 352],
        [403, 418],
      ],
      ...[
        [452, 467],
        [504, 538],
        [538, 548, 6, 6],
      ],
    ],
  ],
  [
    ...[T[1], T[0], 484],
    [
      ...[
        [2, 17],
        [33, 48],
        [85, 118],
        [118, 129, 1, 1],
        [157, 191],
        [224, 240],
        [257, 272],
        [301, 335],
      ],
      ...[
        [373, 407],
        [363, 373, 5, 6],
        [459, 475],
      ],
    ],
  ],
]

// The low roof is two flat planes that meet along a line from its west corner to its high east corner.
const ROOFLINE = {
  north: [
    [72, 934],
    [70.2, 913.3],
    [88.3, 946.7],
  ],
  south: [
    [57.8, 962.3],
    [63.7, 955],
    [72, 934],
    [88.3, 946.7],
    [79.8, 968],
    [74.9, 966.1],
    [69, 972.4],
  ],
}
const over = (x, z) => FLOOR + Math.max(0.214 * x - 0.009 * z - 2.68, 0.151 * x + 0.066 * z - 68.2)

export function build(kit) {
  tower(kit)
  frontHouse(kit)
}

function tower(kit) {
  const top = FLOOR + PARAPET,
    storey = 3.11,
    foot = FLOOR - 0.05
  const below = (a, b) => kit.wall(a, b, Math.min(kit.ground(...a), kit.ground(...b)) - 0.6, foot, plinth)
  for (const [a, b, drawn, strips] of FACES) {
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = [-(b[1] - a[1]) / run, (b[0] - a[0]) / run],
      out = (s, d) => {
        const p = between(a, b, s / run)
        return [p[0] + n[0] * d, p[1] + n[1] * d]
      }
    const holes = strips.map(([p, q, first = 1, last = 6, wide = false]) => ({
      ...{ s0: (p / drawn) * run, s1: (q / drawn) * run },
      ...{ y0: foot + (first - 1) * storey, y1: foot + last * storey, look: wide ? lounge : strip },
    }))
    below(a, b)
    kit.facade(a, b, foot, top, brick, holes)
    // Dark metal down each side of a strip and along its foot, a little proud of the brick.
    for (const h of holes)
      for (const s of [h.s0, h.s1]) {
        const [p, q] = [out(s - 0.05, 0.07), out(s + 0.05, 0.07)]
        kit.strip(p, q, h.y0, h.y1, DARK)
        kit.strip(out(s - 0.05, 0), p, h.y0, h.y1, DARK)
        kit.strip(q, out(s + 0.05, 0), h.y0, h.y1, DARK)
      }
  }
  for (const [a, b] of [
    [T[2], T[1]],
    [T[7], T[6]],
  ]) {
    below(a, b)
    kit.wall(a, b, foot, top, brick)
  }
  kit.lid(T, top - 0.45, ROOF, { kind: KIND.membrane })
  kit.cap(T, top, DARK)
  // The plant room stands on the middle of the tower, behind dark ribbed metal that rises a little to the east.
  const at = (s, t) => between(between(T[2], T[3], s), between(T[8], T[7], s), t),
    room = [at(0.05, 0.2), at(0.93, 0.2), at(0.93, 0.8), at(0.05, 0.8)],
    tall = p => top + 1.6 + ((p[0] - room[0][0]) / (room[2][0] - room[0][0])) * 0.9
  for (const [a, b] of sides(room)) ribbed(kit, a, b, top - 0.5, [tall(a), tall(b)])
  kit.lid(room, (x, z) => tall([x, z]) - 0.05, ROOF, { kind: KIND.membrane })
}

// Dark metal with upright seams.
function ribbed(kit, a, b, y0, y1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    [p, q] = Array.isArray(y1) ? y1 : [y1, y1]
  const at = [
    [0, y0],
    [l, y0],
    [l, q],
    [0, p],
  ]
  kit.strip(a, b, y0, [p, q], RIBS, { kind: KIND.metal, at })
}

function frontHouse(kit) {
  const floor = FLOOR + 0.55,
    under = (x, z) => over(x, z) - 0.42
  for (const ring of [ROOFLINE.north, ROOFLINE.south]) {
    kit.lid(ring, over, [0.06, 0.063, 0.066], { kind: KIND.metal })
    kit.lid(ring, under, WHITE, { down: true })
  }
  // The thin dark edge, on every side but the one against the tower.
  const rim = [...ROOFLINE.south.slice(0, 3), ROOFLINE.north[1], ...ROOFLINE.south.slice(3)]
  for (const [a, b] of sides(rim)) {
    if ([a, b].every(p => p === rim[0] || p === rim.at(-1))) continue
    kit.strip(a, b, [under(...a), under(...b)], [over(...a), over(...b)], DARK)
  }

  const foot = (a, b) => Math.min(kit.ground(...a), kit.ground(...b)) - 0.5,
    head = (a, b) => [under(...a) + 0.02, under(...b) + 0.02]
  const glass = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.max(1, Math.round(l / 1.5))
    kit.wall(a, b, foot(a, b), floor, plinth)
    kit.clear(a, b, floor, head(a, b))
    for (let i = 0; i <= n; i++) {
      const p = between(a, b, i / n)
      kit.bar([...p, floor - 0.1], [...p, under(...p) + 0.05], 0.07, 0.14, DARK)
    }
    for (const y of [floor + 0.05, floor + 2.55]) kit.bar([...a, y], [...b, y], 0.12, 0.07, DARK)
  }
  const solid = (a, b, style) => kit.wall(a, b, foot(a, b), head(a, b), style)
  // sides() is not needed here: these run round the building the way they are listed, so each is seen from its right.
  for (const [a, b] of [
    [W0, W1],
    [W1, W2],
    [W2, W3],
    [W3, G1],
  ])
    glass(b, a)
  solid(F1, G1, brick)
  solid(F2, F1, brick)
  solid(F3, F2, brick)
  // Orange-red inside the porch, with the doors in the back of it.
  const orange = made(TEXTURE.panel, [1.05, 0.33, 0.13], { seed: 0.8 })
  solid(D1, F3, orange)
  solid(D2, D1, orange)
  solid(S1, D2, orange)
  // The road side: brick with strips of dark ribbed metal.
  const road = [0, 0.2, 0.3, 0.62, 0.72, 1]
  for (let i = 0; i + 1 < road.length; i++) {
    const [a, b] = [between(S2, S1, road[i]), between(S2, S1, road[i + 1])]
    if (i % 2) ribbed(kit, a, b, foot(a, b), head(a, b))
    else solid(a, b, brick)
  }
  solid(S3, S2, brick)
  solid(S4, S3, brick)

  // Inside, seen through the glass: a pale floor and orange walls round the middle.
  kit.lid([W0, W1, W2, W3, G1, D1, D2, S3, S4], floor, [0.34, 0.31, 0.27])
  for (const [a, b] of sides([
    [67.2, 963.6],
    [75.6, 939.6],
    [80.2, 945.4],
    [78.2, 952.6],
    [73.6, 963.6],
  ]))
    kit.strip(a, b, floor, head(a, b), ORANGE)
}
