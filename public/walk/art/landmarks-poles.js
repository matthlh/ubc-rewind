// Poles, house posts and other works by Indigenous artists on campus.
//
// Rules for this file. Each work is one function. The height, the taper, the colours, and the figures from bottom to top
// come from the maker, the Nation, the museum or UBC (see landmarks-data.js for the pages). Shapes are simplified. Where a
// source does not show a detail, that part stays plain wood: nothing is made up to fill a gap. Haida, Kwakwaka'wakw and
// Musqueam works are carved in different ways, so they do not share figures here. No jokes and no game actions near them.
import * as THREE from 'three'
import { COLOURS, TAU, between, box, lathe, sweep, tube } from './landmarks-kit.js'
import {
  PAINT,
  arch,
  bill,
  both,
  cushion,
  cut,
  dome,
  drape,
  haidaHead,
  lens,
  limbs,
  oval,
  plainFace,
  round,
  shift,
  small,
  strip,
  standing,
  swell,
  trunk,
  watchman,
  wrap,
} from './landmarks-carve.js'

const disc = (r, deep, x, y, z, n = 18) =>
  new THREE.CylinderGeometry(r, r, deep, n).rotateX(Math.PI / 2).translate(x, y, z)
const fish = (long, colour) => [
  [
    colour,
    new THREE.SphereGeometry(0.5, 7, 5).scale(long * 0.26, long * 0.16, long * 0.82).translate(0, 0, long * 0.08),
  ],
  [
    colour,
    new THREE.ConeGeometry(long * 0.15, long * 0.24, 4)
      .scale(1, 1, 0.4)
      .rotateX(Math.PI / 2)
      .translate(0, 0, -long * 0.38),
  ],
]

/* ---- Haida ---- */

// Reconciliation Pole. Heights are read off the engineer's drawing in BC Studies, 0.0144 m to the pixel.
const CREAM = [0.55, 0.4, 0.24],
  LOW = 0.735,
  HIGH = 0.59
function reconciliation() {
  const wood = PAINT.fresh,
    out = [
      trunk(
        wood,
        [
          [0, 0],
          [LOW, 0],
          [LOW - 0.02, 5.2],
          [0.62, 7.3],
          [HIGH, 10],
          [HIGH - 0.02, 12.8],
          [0, 12.8],
        ],
        14,
      ),
    ]
  // Before: the salmon house, the shaman between Bear Mother's legs, her twin cubs, Bear Mother, and Raven between her ears.
  out.push(
    ...wrap(
      [
        [wood, cushion(0.5, 0.42, 0.1, 0, 0.62)],
        [PAINT.black, arch(0.5, 0.2, 0.05, 0.04, 0, 0.74, 0.08)],
        ...both(s => [
          [wood, dome(0.4, 0.3, 0.14, s * 0.48, 0.62)],
          [PAINT.black, dome(0.1, 0.08, 0.03, s * 0.42, 0.68, 0.13, 5, 3)],
        ]),
        // Her legs stand on either side of him.
        ...both(s => [
          [wood, dome(0.5, 1.5, 0.2, s * 0.72, 1.45)],
          [wood, dome(0.34, 0.36, 0.26, s * 0.58, 2.05)],
          ...[-1, 0, 1].map(i => [PAINT.black, dome(0.06, 0.12, 0.05, s * 0.58 + i * 0.09, 1.9, 0.22, 4, 2)]),
        ]),
        ...both(s => shift(small(2.62, 0.5, 0.9, { wood }), s * 0.46, 0)),
        ...haidaHead(3.5, 1.72, 1.74, { wood, fine: 1 }),
      ],
      LOW - 0.01,
    ),
    // The shaman: a cedar crown, a rattle in one hand.
    ...shift(
      [
        [wood, cushion(0.46, 0.62, 0.16, 0, 1.56, 0, 6, 4)],
        ...both(s => [
          [wood, between([s * 0.11, 1.32, 0.05], [s * 0.12, 0.86, 0.08], 0.1, 0.075, 6)],
          [wood, between([s * 0.2, 1.76, 0.05], [s * 0.31, 1.52, 0.1], 0.07, 0.06, 6)],
          [wood, between([s * 0.31, 1.52, 0.1], [s * 0.31, 1.84, 0.18], 0.06, 0.045, 6)],
        ]),
        ...plainFace(1.82, 2.3, 0.34, 0.12, wood, { brow: PAINT.black, eye: PAINT.black, lip: PAINT.red }),
        ...[-2, -1, 0, 1, 2].map(i => [wood, box(0.05, 0.28 - Math.abs(i) * 0.03, 0.05, i * 0.065, 2.27, 0.12)]),
        [wood, new THREE.SphereGeometry(0.085, 7, 5).translate(-0.31, 1.95, 0.2)],
      ],
      0,
      0,
      LOW - 0.02,
    ),
    // Bear Mother's ears flare out to carry the school. Raven looks down between them.
    ...both(s => [
      [
        PAINT.black,
        cushion(0.66, 1, 0.3, 0, 0, 0, 6, 6, 0.6)
          .rotateY(s * 0.75)
          .translate(s * 0.62, 5.78, 0.3),
      ],
      ...[
        [CREAM, 0.36, 0.62, 0.312],
        [PAINT.black, 0.27, 0.5, 0.318],
        [CREAM, 0.15, 0.3, 0.324],
      ].map(([colour, w, h, z]) => [
        colour,
        oval(w, h, 0, 0, z, 9)
          .rotateY(s * 0.75)
          .translate(s * 0.62, 5.76, 0.3),
      ]),
    ]),
    ...shift(haidaHead(5.2, 0.86, 0.98, { wood, beak: 0.3, drop: 0.42, bill: PAINT.black }), 0, 0, 0.62),
  )
  // During: a residential school, wider than the pole; the children on its roof; four spirit figures above them.
  out.push(...school(6.2), ...children(7.35), ...spirits(8.45))
  // After: a family in their regalia, a canoe and a longboat side by side, four coppers, and Eagle about to fly.
  out.push(...family(9.95), ...boats(12.8), ...post(12.8), ...eagle(15))
  return out
}
function school(y) {
  const brick = [0.17, 0.068, 0.035],
    lit = [0.42, 0.2, 0.07],
    w = 1.94,
    out = [
      [brick, box(w, 0.8, w, 0, y)],
      [
        PAINT.brown,
        cut(
          [
            [-1.07, 0],
            [1.07, 0],
            [0.62, 0.35],
            [-0.62, 0.35],
          ],
          1.2,
          0,
          y + 0.8,
          -0.6,
        ),
      ],
      [
        PAINT.brown,
        cut(
          [
            [-1.07, 0],
            [1.07, 0],
            [0.62, 0.35],
            [-0.62, 0.35],
          ],
          1.2,
          0,
          0,
          -0.6,
        )
          .rotateY(Math.PI / 2)
          .translate(0, y + 0.8, 0),
      ],
    ]
  for (let side = 0; side < 4; side++) {
    const wall = []
    for (let row = 0; row < 3; row++)
      for (const x of [-0.82, -0.64, -0.46, 0, 0.46, 0.64, 0.82])
        wall.push([lit, new THREE.PlaneGeometry(0.11, 0.15).translate(x, y + 0.17 + row * 0.25, w / 2 + 0.006)])
    wall.push([
      brick,
      cut(
        [
          [-0.24, 0],
          [0.24, 0],
          [0, 0.26],
        ],
        0.1,
        0,
        y + 0.8,
        w / 2 - 0.09,
      ),
    ])
    out.push(...shift(wall, 0, 0, 0, (side * Math.PI) / 2))
  }
  return out
}
// The children stand together on the roof. Their faces and clothes are left plain here.
function children(y) {
  const coats = [PAINT.white, PAINT.blue, PAINT.red, PAINT.white, PAINT.brown, PAINT.white, PAINT.black, PAINT.red],
    out = []
  coats.forEach((coat, i) => {
    const tall = 0.86 + (i % 3) * 0.08,
      child = [
        [PAINT.black, box(0.2, tall * 0.4, 0.09, 0, 0)],
        [
          coat,
          new THREE.CylinderGeometry(0.11, 0.15, tall * 0.44, 6, 1, true)
            .scale(1, 1, 0.75)
            .translate(0, tall * 0.58, 0),
        ],
        ...both(s => [
          [
            coat,
            new THREE.CylinderGeometry(0.045, 0.04, tall * 0.42, 4, 1, true)
              .rotateZ(s * 0.28)
              .translate(s * 0.175, tall * 0.58, 0.02),
          ],
        ]),
        [PAINT.fresh, new THREE.SphereGeometry(0.1, 6, 4).scale(1, 1.2, 0.95).translate(0, tall * 0.88, 0)],
        [
          PAINT.black,
          new THREE.SphereGeometry(0.112, 6, 2, 0, TAU, 0, 1.25).scale(1, 1.2, 1).translate(0, tall * 0.89, -0.02),
        ],
      ]
    out.push(...shift(shift(child, 0, y, HIGH + 0.1), 0, 0, 0, (i / 8) * TAU))
  })
  return out
}
// Killer whale, bear, eagle and Thunderbird look out in four directions. Only the front one is clear in our sources, so the
// order of the others round the pole is an estimate.
function spirits(y) {
  const looks = [
      { beak: 0.3, drop: 0.32 },
      { teeth: 1 },
      { beak: 0.24, drop: 0.2, bill: PAINT.fresh },
      { beak: 0.36, drop: 0.34 },
    ],
    out = []
  looks.forEach((o, i) =>
    out.push(
      ...shift(
        wrap(
          [
            ...both(s => [
              [PAINT.black, dome(0.3, 0.72, 0.09, s * 0.22, y + 0.3, 0, 5, 3)],
              [CREAM, oval(0.16, 0.42, s * 0.22, y + 0.3, 0.095, 9)],
              [PAINT.black, oval(0.08, 0.24, s * 0.22, y + 0.3, 0.105, 8)],
            ]),
            ...haidaHead(y + 0.62, 0.88, 0.86, { wood: PAINT.fresh, ...o }),
          ],
          HIGH,
        ),
        0,
        0,
        0,
        (i * Math.PI) / 2,
      ),
    ),
  )
  return out
}
// A flat patch that can bend round the pole.
const patch = (w, h, x, y, z) => new THREE.PlaneGeometry(w, h, 3, 1).translate(x, y + h / 2, z)
function family(y) {
  const wood = PAINT.fresh,
    robe = [0.075, 0.072, 0.045],
    paint = { brow: PAINT.black, eye: PAINT.black, lip: PAINT.red },
    r = HIGH - 0.01
  // The woman in front. Her robe hangs open, with a yellow border and plain panels where the woven pattern goes.
  const front = wrap(
    both(s => [
      [robe, cushion(0.76, 1.5, 0.07, s * 0.47, y + 0.82)],
      [PAINT.gold, box(0.07, 1.4, 0.04, s * 0.12, y + 0.12, 0.04)],
      [
        PAINT.gold,
        strip(
          [
            [0.16, 0.2, 0.1],
            [0.5, 0.2, 0.1],
            [0.82, 0.2, 0.1],
          ].map(([u, t, b]) => [s * u, t, b]),
          0.09,
          0,
          y,
        ),
      ],
      [CREAM, patch(0.28, 0.3, s * 0.5, y + 0.44, 0.09)],
      [PAINT.black, patch(0.15, 0.17, s * 0.5, y + 0.505, 0.105)],
      [CREAM, patch(0.28, 0.3, s * 0.5, y + 0.94, 0.09)],
      [PAINT.gold, patch(0.15, 0.17, s * 0.5, y + 1.005, 0.105)],
    ]),
    r,
  )
  front.push(
    ...plainFace(y + 1.42, y + 2.38, 0.84, 0.44, wood, paint),
    // Her hat is woven, with a wide brim. The boats rest on its crown.
    [
      wood,
      lathe(
        [
          [0.78, 0],
          [0.76, 0.04],
          [0.62, 0.3],
          [0.6, 0.36],
        ],
        18,
      ).translate(0, y + 2.34, 0),
    ],
  )
  // Three more of the family round the pole.
  const others = [1.57, 3.14, 4.71].flatMap(a =>
    shift(
      [
        [robe, dome(0.66, 1.5, 0.12, 0, y + 0.72, r - 0.02)],
        [PAINT.gold, box(0.44, 0.07, 0.05, 0, y + 0.36, r + 0.05)],
        ...plainFace(y + 1.42, y + 2.1, 0.5, r - 0.06, wood, paint),
      ],
      0,
      0,
      0,
      a,
    ),
  )
  return front.concat(others)
}
// A Haida canoe on one side and a European longboat on the other, bows forward.
function boats(y) {
  const hull = (colour, rise, stem) => {
    const long = 1.3,
      ribs = 8,
      at = [],
      face = []
    for (let i = 0; i <= ribs; i++) {
      const t = (i / ribs) * 2 - 1,
        w = 0.36 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.4)),
        top = 0.5 + rise * Math.abs(t) ** 3,
        keel = 0.02 + stem * Math.abs(t) ** 4
      at.push(
        [-w, top, t * long],
        [-w * 0.72, keel + (top - keel) * 0.4, t * long],
        [0, keel, t * long],
        [w * 0.72, keel + (top - keel) * 0.4, t * long],
        [w, top, t * long],
      )
    }
    for (let i = 0; i < ribs; i++)
      for (let k = 0; k < 4; k++) {
        const a = i * 5 + k,
          b = a + 5
        face.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b)
      }
    const deck = at.length
    for (let i = 0; i <= ribs; i++)
      at.push(
        [at[i * 5][0], at[i * 5][1] - 0.12, at[i * 5][2]],
        [at[i * 5 + 4][0], at[i * 5 + 4][1] - 0.12, at[i * 5 + 4][2]],
      )
    for (let i = 0; i < ribs; i++) {
      const a = deck + i * 2
      face.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
    const m = new THREE.BufferGeometry()
    m.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3))
    m.setIndex(face)
    m.computeVertexNormals()
    return [colour, m]
  }
  const paddle = (x, z) => [
    [PAINT.fresh, box(0.04, 1.1, 0.04, x, y + 0.4, z)],
    [PAINT.fresh, new THREE.SphereGeometry(0.5, 4, 4).scale(0.14, 0.62, 0.05).translate(x, y + 1.3, z)],
  ]
  return [
    ...shift([hull(PAINT.black, 0.42, 0.5)], -0.39, y),
    ...shift([hull(PAINT.grey, 0.16, 0.34), [PAINT.white, box(0.74, 0.05, 1.2, 0, 0.36)]], 0.39, y),
    ...[-0.75, 0.75].flatMap(z => [...paddle(-0.62, z), ...paddle(0.62, z)]),
  ]
}
function post(y) {
  const out = [
    trunk(
      PAINT.fresh,
      [
        [0, 0],
        [0.38, 0],
        [0.38, 2.2],
        [0, 2.2],
      ],
      12,
    ),
  ]
  out[0][1].translate(0, y, 0)
  // A copper: a flared shield with a raised T.
  for (let i = 0; i < 4; i++) {
    const colour = i % 2 ? PAINT.black : PAINT.brown
    out.push(
      ...shift(
        [
          [
            colour,
            cut(
              [
                [-0.22, 0],
                [0.22, 0],
                [0.19, 0.42],
                [0.3, 0.85],
                [-0.3, 0.85],
                [-0.19, 0.42],
              ],
              0.05,
              0,
              0.98,
              0.35,
            ),
            1,
          ],
          [PAINT.copper, box(0.42, 0.03, 0.02, 0, 1.4, 0.4), 1],
          [PAINT.copper, box(0.03, 0.4, 0.02, 0, 1, 0.4), 1],
        ],
        0,
        y,
        0,
        (i * Math.PI) / 2,
      ),
    )
  }
  return out
}
function eagle(y) {
  const wing = [
    [0.5, 1.17],
    [0.62, 1.27],
    [0.88, 1.35],
    [1.14, 1.24],
    [1.38, 0.76],
    [1.55, -0.24],
    [1.36, -0.12],
    [1.24, -0.24],
    [1.02, -0.18],
    [0.92, 0.1],
    [0.8, 0.42],
    [0.55, 0.52],
    [0.36, 0.3],
  ]
  return [
    [PAINT.black, new THREE.SphereGeometry(0.5, 12, 8).scale(0.84, 1.36, 0.8).translate(0, y + 0.62, 0.02)],
    [PAINT.white, new THREE.SphereGeometry(0.5, 10, 7).scale(0.5, 0.62, 0.62).translate(0, y + 1.45, 0.12)],
    bill(y + 1.42, 0.22, 0.22, 0.3, 0.22, PAINT.gold, 0.36),
    ...both(s => [
      [
        PAINT.black,
        dome(0.09, 0.07, 0.02, 0, 0, 0, 6, 2)
          .rotateY(s * 0.75)
          .translate(s * 0.165, y + 1.5, 0.35),
      ],
      [
        PAINT.black,
        cut(
          wing.map(([a, b]) => [s * a, b]),
          0.12,
          0,
          y,
          -0.12,
        ),
      ],
      [PAINT.gold, dome(0.2, 0.42, 0.2, s * 0.21, y + 0.02, 0.28)],
    ]),
    [
      PAINT.white,
      cut(
        [
          [-0.26, 0],
          [0.26, 0],
          [0.2, -0.82],
          [-0.2, -0.82],
        ],
        0.08,
        0,
        y + 0.02,
        0.36,
      ),
    ],
  ]
}

// θəʔit, "truth": a bronze ring in four parts round the foot of the pole, one salmon in each.
const truth = () => [
  [COLOURS.bronze, new THREE.RingGeometry(0.78, 2.3, 40, 1).rotateX(-Math.PI / 2).translate(0, 0.1, 0), 1],
  [COLOURS.bronze, new THREE.CylinderGeometry(2.3, 2.34, 0.16, 40, 1, true).translate(0, 0.02, 0), 1],
  ...[0, 1, 2, 3].flatMap(i => [
    ...shift(
      shift(
        fish(1.7, [0.26, 0.17, 0.08]).map(([c, g]) => [c, g, 1]),
        1.55,
        0.1,
        0,
      ),
      0,
      0,
      0,
      (i * Math.PI) / 2,
    ),
    [
      PAINT.black,
      new THREE.PlaneGeometry(0.03, 1.5)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.106, 1.54)
        .rotateY((i + 0.5) * (Math.PI / 2)),
    ],
  ]),
]

// A weathered Haida pole outside the museum. `figures` run from the ground up, already in metres.
const haidaPole = (h, low, high, figures) => () => {
  const r = y => low + ((high - low) * y) / h
  return [
    trunk(PAINT.grey, [
      [0, 0],
      [low, 0],
      [r(h * 0.97), h * 0.97],
      [r(h) * 0.7, h],
      [0, h],
    ]),
    ...figures.flatMap(([y, make, ...a]) => {
      const at = r(y)
      return wrap(make(y, at * 2.35, ...a), at - 0.01)
    }),
  ]
}
const head = (y, w, h, o) => haidaHead(y, w, h, o)
const legs = (y, w, h) =>
  limbs(
    y,
    w,
    h,
    PAINT.grey,
    PAINT.grey.map(v => v * 1.4),
  )
const cub = (y, w, h, o) => small(y, w * 0.42, h, o)
// Watchmen sit side by side and look three ways.
const threeWatchmen = (y, r, h) =>
  [-0.95, 0, 0.95].flatMap(a =>
    shift(shift(watchman(0, r * 0.85, a ? h * 0.86 : h, PAINT.grey), 0, y, r * 0.75), 0, 0, 0, a),
  )

// James Hart's pole from Old Massett. Heights come from a straight-on photo and the museum's 11 m.
function massett() {
  const pole = haidaPole(9.9, 0.5, 0.42, [
    [0, legs, 2],
    [0.3, cub, 1.2],
    [2.04, head, 1.5, {}],
    [3.55, cub, 0.8],
    [3.5, legs, 1],
    [4.46, head, 1.2, {}],
    [5.98, cub, 0.95],
    [6.75, cub, 1.05, { flip: 1 }],
    [7.2, legs, 1],
    [8.25, head, 1.22, { teeth: 1, tongue: 0.62 }],
    [9.45, cub, 0.55],
  ])()
  const pale = [0.46, 0.42, 0.35]
  // Raven sits on top with its bill lifted.
  return pole.concat([
    [pale, new THREE.SphereGeometry(0.5, 10, 7).scale(0.6, 1, 0.66).translate(0, 10.15, 0)],
    ...both(s => [
      [
        PAINT.grey,
        dome(0.2, 0.95, 0.1, 0, 0, 0)
          .rotateY(s * 1.4)
          .translate(s * 0.26, 10.05, 0),
      ],
    ]),
    [pale, new THREE.SphereGeometry(0.5, 8, 6).scale(0.34, 0.36, 0.42).translate(0, 10.72, 0.12)],
    [pale, new THREE.ConeGeometry(0.1, 0.56, 6).rotateX(1.15).translate(0, 10.84, 0.52)],
  ])
}
const respect = () => [
  ...haidaPole(12.2, 0.7, 0.5, [
    [0, legs, 2.5],
    [2.3, head, 2, {}],
    [4.5, cub, 1.7],
    [5.9, head, 1.6, { beak: 0.55, drop: 0.35, bill: [0.2, 0.05, 0.036] }],
    [7.8, cub, 1.6],
    [9.4, head, 1.6, { beak: 0.6, drop: 0.55 }],
  ])(),
  ...threeWatchmen(11.8, 0.5, 3.1),
]
const mortuaryHouse = () => [
  ...haidaPole(6.4, 0.42, 0.34, [
    [0, legs, 1.1],
    [0.1, cub, 0.85],
    [1.05, head, 1.1, {}],
    [2.15, cub, 0.6],
    [2.75, cub, 0.75],
    [3.45, head, 1, {}],
    [4.45, cub, 0.65],
    [5.1, head, 0.95, { beak: 0.3, drop: 0.2 }],
  ])(),
  ...threeWatchmen(6.05, 0.34, 1.55),
]
// Beaver at the foot with a bear cub between the ears, then the tall ringed hat of a chief.
const memorial = () => {
  const rings = []
  for (let i = 1; i <= 9; i++) {
    const y = 4.6 + i * 1.06
    rings.push([
      PAINT.grey.map(v => v * 0.6),
      tube(0.55 - y * 0.0115 + 0.012, 0.55 - y * 0.0115 + 0.012, 0.05, 0, y, 0, 14),
    ])
  }
  return [
    ...haidaPole(15.3, 0.55, 0.37, [
      [0, legs, 2.3],
      [0.35, cub, 1.3],
      [2.3, head, 1.5, { teeth: 1 }],
      [3.8, cub, 0.8],
    ])(),
    ...rings,
  ]
}
// A painted board across the top. The paint has worn away to a few marks, so only the red mouth is shown.
const panel = (w, h, y, red) => [
  [PAINT.grey, box(w, h, 0.16, 0, y)],
  [PAINT.grey.map(v => v * 0.6), box(w + 0.08, 0.07, 0.2, 0, y + h - 0.05)],
  [PAINT.grey.map(v => v * 0.6), box(w + 0.08, 0.07, 0.2, 0, y)],
  [red, dome(w * 0.17, h * 0.17, 0.16, 0, y + h * 0.36, 0.07, 9, 4)],
]
const mortuary = () => [
  ...haidaPole(6.65, 0.56, 0.5, [
    [0, legs, 2.1],
    [0.75, cub, 1.15],
    [2.2, head, 1.45, {}],
    [4.3, cub, 0.95],
    [5.3, head, 1.05, {}],
  ])(),
  ...shift(
    [...panel(2.9, 1.25, 6.65, [0.24, 0.04, 0.034]), bill(7.3, 0.3, 0.3, 0.3, 0.2, PAINT.grey, 0.1)],
    0,
    0,
    0.35,
  ),
]
const doubleMortuary = () => [
  ...both(s => [[PAINT.grey, tube(0.38, 0.44, 3.6, s * 1.12, 0, 0, 12)]]),
  ...shift(panel(3.5, 1.95, 3.45, [0.24, 0.04, 0.034]), 0, 0, 0.3),
]

/* ---- Kwakwaka'wakw ---- */

// Ellen Neel's pole is painted all over. Heights are read off a straight-on photo, 4.7 mm to the pixel.
function victory() {
  const r = 0.27,
    eye = (y, w, h, x, lid = PAINT.green) =>
      both(s => [
        [lid, lens(w * 2.1, h * 1.7, 0.012, s * x, y)],
        [PAINT.white, oval(w, h * 0.9, s * x, y, 0.018)],
        [PAINT.black, oval(w * 0.5, h * 0.55, s * x, y, 0.024, 8)],
      ])
  const flat = [
    // The man, holding the frog head-down against his chest.
    ...both(s => [
      [PAINT.brown, dome(0.24, 0.62, 0.13, s * 0.25, 0.86)],
      [PAINT.brown, dome(0.24, 0.56, 0.12, s * 0.25, 1.26)],
      [PAINT.white, dome(0.26, 0.2, 0.17, s * 0.17, 0.54)],
      ...[-1, 0, 1].map(i => [PAINT.black, dome(0.035, 0.07, 0.02, s * 0.17 + i * 0.06, 0.48, 0.15, 4, 2)]),
    ]),
    [PAINT.teal, dome(0.4, 0.5, 0.16, 0, 1.24)],
    [PAINT.teal, dome(0.4, 0.4, 0.17, 0, 0.84)],
    [PAINT.black, box(0.07, 0.46, 0.02, 0, 1, 0.155)],
    ...both(s => [
      [PAINT.white, dome(0.16, 0.19, 0.06, s * 0.12, 1.05, 0.12)],
      [PAINT.white, dome(0.09, 0.15, 0.03, s * 0.09, 0.78, 0.13)],
      [PAINT.black, dome(0.045, 0.08, 0.02, s * 0.09, 0.78, 0.155, 5, 3)],
    ]),
    // His face.
    [PAINT.white, cushion(0.62, 0.58, 0.1, 0, 1.77)],
    ...drape(
      [
        [PAINT.green, box(0.5, 0.14, 0.012, 0, 1.8)],
        ...eye(1.87, 0.1, 0.09, 0.13),
        ...both(s => [[PAINT.black, arch(0.26, 0.09, 0.055, 0.025, s * 0.14, 1.93, 0)]]),
        [PAINT.white, dome(0.13, 0.17, 0.08, 0, 1.79)],
        ...both(s => [[PAINT.red, oval(0.045, 0.045, s * 0.032, 1.745, 0.07, 8)]]),
        [PAINT.red, cushion(0.34, 0.14, 0.05, 0, 1.61, 0, 6, 2)],
        [PAINT.white, box(0.22, 0.035, 0.02, 0, 1.6, 0.045)],
      ],
      swell(0.62, 0.58, 0.1),
      0,
      1.77,
    ),
    // A wide-mouthed face above him.
    [PAINT.white, cushion(0.62, 0.46, 0.12, 0, 2.28)],
    ...drape(
      [
        ...eye(2.33, 0.1, 0.1, 0.17),
        ...both(s => [
          [PAINT.black, arch(0.3, 0.13, 0.05, 0.025, s * 0.17, 2.38, 0)],
          [PAINT.black, dome(0.14, 0.12, 0.035, s * 0.08, 2.21)],
          [PAINT.red, oval(0.09, 0.075, s * 0.08, 2.21, 0.04, 9)],
        ]),
        [PAINT.black, cushion(0.56, 0.1, 0.03, 0, 2.13, 0, 6, 1)],
        [PAINT.white, cushion(0.5, 0.055, 0.03, 0, 2.13, 0.02, 6, 1)],
      ],
      swell(0.62, 0.46, 0.12),
      0,
      2.28,
    ),
    // The brown bear holds a black fish with white spots, head up, its fin standing out.
    ...both(s => [
      [PAINT.brown, dome(0.22, 0.98, 0.13, s * 0.28, 3.12)],
      [PAINT.white, dome(0.13, 0.14, 0.08, s * 0.29, 2.64)],
      ...[0, 1, 2].map(i => [PAINT.white, oval(0.075, 0.085, s * 0.14, 2.66 + i * 0.165, 0.125)]),
      [PAINT.white, oval(0.17, 0.12, s * 0.115, 3.42, 0.128)],
      [PAINT.black, oval(0.1, 0.06, s * 0.115, 3.42, 0.134)],
      [PAINT.white, oval(0.05, 0.025, s * 0.115, 3.42, 0.138, 8)],
      [PAINT.red, oval(0.14, 0.045, s * 0.12, 3.29, 0.128)],
    ]),
    [PAINT.black, cushion(0.46, 1.1, 0.12, 0, 3.05)],
    [PAINT.black, box(0.05, 0.26, 0.09, 0, 2.86, 0.11)],
    [PAINT.white, box(0.02, 0.2, 0.004, -0.045, 2.9, 0.125)],
    // The bear's face.
    [PAINT.white, cushion(0.62, 0.6, 0.13, 0, 3.93)],
    ...drape(
      [
        [PAINT.green, box(0.56, 0.15, 0.01, 0, 3.96)],
        ...eye(4.03, 0.1, 0.09, 0.17),
        ...both(s => [
          [PAINT.black, arch(0.32, 0.14, 0.06, 0.03, s * 0.16, 4.1, 0)],
          [PAINT.black, dome(0.16, 0.14, 0.035, s * 0.09, 3.82)],
          [PAINT.red, oval(0.105, 0.085, s * 0.09, 3.82, 0.04, 9)],
        ]),
        [PAINT.black, cushion(0.56, 0.12, 0.03, 0, 3.7, 0, 6, 1)],
        [PAINT.white, cushion(0.48, 0.06, 0.03, 0, 3.7, 0.02, 6, 1)],
      ],
      swell(0.62, 0.6, 0.13),
      0,
      3.93,
    ),
    // Thunderbird's chest and feet.
    [PAINT.white, cushion(0.58, 0.46, 0.09, 0, 4.47)],
    ...both(s => [
      [PAINT.gold, dome(0.15, 0.2, 0.13, s * 0.085, 4.44)],
      [PAINT.white, dome(0.14, 0.12, 0.13, s * 0.085, 4.31, 0.02)],
      [PAINT.black, arch(0.24, 0.08, 0.04, 0.03, s * 0.15, 4.58, 0.07)],
    ]),
    [PAINT.black, cushion(0.62, 0.1, 0.08, 0, 4.22, 0, 8, 1)],
  ]
  const out = [
    trunk(
      PAINT.black,
      [
        [0, 0],
        [0.31, 0],
        [0.31, 0.45],
        [0.26, 0.46],
        [r, 1],
        [r, 4.7],
        [0.21, 4.75],
        [0.2, 5.02],
        [0, 5.06],
      ],
      14,
    ),
    ...wrap(flat, r),
    [PAINT.white, tube(0.2, 0.22, 0.14, 0, 4.68, 0, 12)],
    [PAINT.green, dome(0.4, 0.3, 0.08, 0, 4.9, 0.14)],
    ...shift(eye(4.92, 0.08, 0.08, 0.11, PAINT.green), 0, 0, 0.21),
    ...both(s => [
      [PAINT.black, arch(0.18, 0.07, 0.04, 0.03, s * 0.1, 4.98, 0.18)],
      [PAINT.red, dome(0.1, 0.05, 0.03, s * 0.12, 4.78, 0.19, 5, 3)],
      [PAINT.black, box(0.05, 0.14, 0.05, s * 0.12, 5.01, 0.06)],
    ]),
    bill(4.86, 0.15, 0.17, 0.26, 0.16, PAINT.gold, 0.17),
  ]
  // The wings: white, edged in black, with a red band and long feathers.
  for (const s of [-1, 1]) {
    const at = [
      [0.22, 4.68],
      [0.5, 4.75],
      [0.72, 4.8],
      [1.015, 4.87],
      [1.0, 4.68],
      [0.86, 4.5],
      [0.62, 4.42],
      [0.4, 4.36],
      [0.22, 4.32],
    ].map(([x, y]) => [s * x, y])
    out.push(
      [PAINT.black, cut(at, 0.05, 0, 0, -0.05)],
      [
        PAINT.white,
        cut(
          at.map(([x, y]) => [x * 0.985, 4.6 + (y - 4.6) * 0.86]),
          0.03,
          0,
          0,
          -0.012,
        ),
      ],
      [PAINT.black, dome(0.13, 0.11, 0.02, s * 0.68, 4.68, 0.016)],
      [PAINT.white, dome(0.07, 0.06, 0.02, s * 0.68, 4.68, 0.026, 5, 3)],
      ...[0, 1, 2, 3, 4].flatMap(i => [
        [PAINT.black, box(0.012, 0.17, 0.006, s * (0.34 + i * 0.13), 4.4 + i * 0.022, 0.018)],
        [PAINT.red, box(0.09, 0.022, 0.006, s * (0.3 + i * 0.09), 4.58 + i * 0.012, 0.018)],
      ]),
    )
  }
  return out
}

/* ---- Musqueam ---- */

// The double-headed serpent post at the top of the water steps. Heights are read off a photo and UBC's 34 feet.
function serpentPost() {
  const wood = PAINT.warm,
    scale = [0.05, 0.062, 0.075],
    out = [
      trunk(PAINT.black, [
        [0, 0],
        [0.5, 0],
        [0.49, 1.27],
        [0, 1.27],
      ]),
      trunk(wood, [
        [0.45, 1.27],
        [0.46, 4.9],
        [0.46, 7.3],
        [0.46, 7.9],
      ]),
      ...standing({
        foot: 7.1,
        crotch: 7.3,
        shoulder: 8.87,
        chin: 8.86,
        crown: 9.7,
        w: 0.98,
        wood,
        arms: '',
        feet: false,
      }),
      ...plainFace(8.86, 9.7, 0.62, 0.29, wood),
      [
        wood.map(v => v * 0.8),
        lathe(
          [
            [0.43, 0],
            [0.42, 0.03],
            [0.28, 0.78],
            [0, 0.79],
          ],
          16,
        ).translate(0, 9.57, 0),
      ],
      // His hands meet on his chest, holding the serpent's tail.
      ...both(s => [
        round([s * 0.44, 8.7, 0], 0.135, wood),
        [wood, between([s * 0.44, 8.7, 0], [s * 0.5, 7.98, 0.12], 0.13, 0.11, 8)],
        [wood, between([s * 0.5, 7.98, 0.12], [s * 0.06, 8.22 + s * 0.08, 0.5], 0.11, 0.08, 8)],
        [wood, dome(0.2, 0.18, 0.12, s * 0.05, 8.24 + s * 0.09, 0.46)],
      ]),
      [
        scale,
        sweep(
          [
            [0.02, 8.62, 0.5],
            [0.02, 8.2, 0.52],
            [-0.1, 7.7, 0.52],
            [-0.42, 7.35, 0.34],
          ],
          0.1,
          10,
          7,
        ),
      ],
    ]
  // Five coils, each a little tilted.
  for (let i = 0; i < 5; i++) {
    const y = 5.2 + i * 0.47
    out.push([scale, new THREE.TorusGeometry(0.4, 0.245, 7, 18).rotateX(Math.PI / 2 - 0.05).translate(0, y, 0)])
    for (let k = -3; k <= 3; k++)
      out.push([
        PAINT.grey,
        arch(0.13, 0.11, 0.035, 0.03, 0, 0, 0, 4)
          .rotateZ(-Math.PI / 2)
          .translate(0, y, 0.64)
          .rotateY(k * 0.38),
      ])
  }
  // It splits in two and a head hangs down on either side.
  for (const s of [-1, 1]) {
    const line = [
      [0, 5, 0.46],
      [s * 0.1, 4.5, 0.48],
      [s * 0.2, 3.6, 0.46],
      [s * 0.3, 2.7, 0.42],
      [s * 0.36, 2.1, 0.36],
    ]
    out.push(
      [scale, sweep(line, 0.115, 12, 7)],
      [scale, dome(0.24, 0.62, 0.17, s * 0.37, 1.98, 0.3)],
      ...[0, 1, 2, 3, 4].map(i => [
        PAINT.grey,
        arch(0.12, 0.08, 0.03, 0.03, s * (0.08 + i * 0.055), 4.5 - i * 0.42, 0.565 - i * 0.012, 4),
      ]),
    )
  }
  return out
}
// A man on a steel base with a glass spindle whorl. Plain, unpainted cedar.
const lawSchoolPost = () => {
  const wood = PAINT.grey,
    steel = [0.06, 0.022, 0.03]
  return [
    [steel, box(0.74, 2.16, 0.7), 1],
    [PAINT.white, disc(0.34, 0.06, 0, 1.07, 0.36, 24)],
    [[0.08, 0.2, 0.19], disc(0.29, 0.08, 0, 1.07, 0.37, 24), 1],
    ...standing({ foot: 2.16, crotch: 3.32, shoulder: 4.82, chin: 4.84, crown: 5.48, w: 0.68, wood }),
    ...plainFace(4.86, 5.44, 0.44, 0.2, wood),
    [wood, tube(0.36, 0.34, 0.24, 0, 5.46, 0, 12)],
    [wood, box(0.62, 0.66, 0.4, 0, 5.7)],
    [wood.map(v => v * 0.7), dome(0.36, 0.5, 0.02, 0, 6, 0.2)],
    ...both(s => [[wood, box(0.2, 0.46, 0.4, s * 0.21, 6.34)]]),
  ]
}
// A weathered board on a round foot: a bear looking out of its den, and the man who meets it.
const bearBoard = () => {
  const wood = PAINT.grey.map(v => v * 0.72),
    pale = PAINT.grey.map(v => v * 0.95)
  return [
    [COLOURS.old, box(0.84, 0.4, 0.6)],
    [PAINT.brown, box(0.72, 0.3, 0.04, 0, 0.05, 0.3), 1],
    [[0.17, 0.19, 0.14], tube(0.34, 0.36, 0.4, 0, 0.38, 0, 14)],
    [wood, box(0.64, 2.84, 0.17, 0, 0.76)],
    [pale, arch(0.64, 0.24, 0.07, 0.07, 0, 2.94, 0.08)],
    [pale, dome(0.2, 0.44, 0.13, 0, 2.9, 0.08)],
    [pale, dome(0.12, 0.16, 0.12, 0, 2.72, 0.14)],
    ...both(s => [
      [pale, between([s * 0.1, 3.02, 0.09], [s * 0.2, 2.72, 0.12], 0.05, 0.05, 6)],
      [pale, dome(0.12, 0.13, 0.08, s * 0.2, 2.68, 0.1)],
      [pale, between([s * 0.07, 1.72, 0.09], [s * 0.08, 1.04, 0.09], 0.07, 0.045, 6)],
      [pale, between([s * 0.15, 2.16, 0.09], [s * 0.24, 1.94, 0.1], 0.045, 0.04, 6)],
      [pale, between([s * 0.24, 1.94, 0.1], [s * 0.2, 2.1, 0.14], 0.04, 0.035, 6)],
    ]),
    [pale, dome(0.3, 0.66, 0.12, 0, 1.92, 0.08)],
    [pale, dome(0.2, 0.24, 0.11, 0, 2.32, 0.08)],
  ]
}
// Susan Point's welcome figure. The base wears a pale owl-like face on red.
function welcome() {
  const wood = PAINT.warm.map(v => v * 1.15),
    face = [0.48, 0.47, 0.38]
  const drum = wrap(
    [
      [PAINT.red, cushion(1.3, 1.32, 0.012, 0, 1.12, 0, 10, 6)],
      [face, disc(0.42, 0.05, 0, 1.15, 0.03, 20)],
      [PAINT.black, box(0.05, 0.34, 0.02, 0, 1.16, 0.055)],
      [
        PAINT.black,
        cut(
          [
            [-0.24, -0.12],
            [0, 0.08],
            [0.24, -0.12],
            [0, -0.02],
          ],
          0.02,
          0,
          0.98,
          0.055,
        ),
      ],
      [PAINT.red, arch(0.42, 0.13, 0.045, 0.02, 0, 1.04, 0.055)],
      ...both(s => [
        [PAINT.red, dome(0.13, 0.09, 0.02, s * 0.16, 1.32, 0.055)],
        [PAINT.black, arch(0.3, 0.12, 0.04, 0.02, s * 0.2, 1.38, 0.055)],
      ]),
    ],
    0.5,
  )
  return [
    trunk(PAINT.grey, [
      [0, 0],
      [0.5, 0],
      [0.5, 0.33],
    ]),
    trunk(PAINT.brown, [
      [0.495, 0.33],
      [0.49, 1.93],
      [0, 1.93],
    ]),
    ...drum,
    ...standing({ foot: 1.93, crotch: 4.2, shoulder: 5.5, chin: 5.5, crown: 6.3, w: 0.96, wood, arms: '' }),
    ...plainFace(5.5, 6.28, 0.6, 0.31, wood, { brow: PAINT.black, eye: PAINT.black, lip: PAINT.red }),
    [wood, box(0.2, 0.32, 0.1, 0, 4, 0.3)],
    // Both arms hold a fisher against the chest.
    ...both(s => [
      round([s * 0.42, 5.34, 0], 0.15, wood),
      [wood, between([s * 0.42, 5.34, 0], [s * 0.48, 4.75, 0.14], 0.145, 0.11, 8)],
      [wood, between([s * 0.48, 4.75, 0.14], [s * 0.05, 4.82 + s * 0.12, 0.48], 0.1, 0.08, 8)],
      [wood, dome(0.2, 0.17, 0.1, s * 0.05, 4.84 + s * 0.13, 0.5)],
    ]),
    [PAINT.black, between([-0.12, 4.72, 0.42], [0.12, 5.16, 0.42], 0.13, 0.1, 8)],
    [PAINT.black, between([-0.24, 4.4, 0.4], [-0.12, 4.74, 0.42], 0.05, 0.09, 7)],
    [PAINT.black, new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.1, 1.1).translate(0.15, 5.24, 0.44)],
    [PAINT.black, between([0.15, 5.23, 0.5], [0.17, 5.22, 0.62], 0.06, 0.035, 6)],
    ...both(s => [[PAINT.black, dome(0.06, 0.08, 0.03, 0.15 + s * 0.07, 5.34, 0.42, 5, 3)]]),
    [PAINT.black, tube(0.54, 0.52, 0.38, 0, 6.26, 0, 20)],
    ...both(s => [[PAINT.black, box(0.34, 1.16, 0.42, s * 0.33, 6.64, -0.06)]]),
    [PAINT.black, box(0.34, 0.5, 0.36, 0, 6.64, -0.06)],
    [[0.55, 0.45, 0.36], disc(0.38, 0.08, 0, 7, 0.2, 24)],
    [PAINT.red, disc(0.26, 0.1, 0, 7, 0.2, 20)],
    [[0.55, 0.45, 0.36], disc(0.17, 0.12, 0, 7, 0.2, 18)],
    [PAINT.copper, dome(0.2, 0.2, 0.08, 0, 7, 0.25), 1],
  ]
}
// The pair on the path: two carved boards holding up roof beams, as posts do inside a longhouse.
function pathPosts() {
  const board = [0.13, 0.115, 0.095],
    ray = [0.62, 0.52, 0.2]
  const plank = side => [
    [board, box(1, 4.3, 0.4, 0, 0, -0.2)],
    ...both(s => [[PAINT.black, box(0.012, 4.2, 0.38, s * 0.503, 0.05, -0.2)]]),
    // Water runs along the foot under the sun's rays, one post the mirror of the other.
    [
      PAINT.black,
      cut(
        [
          [-0.5, 0.52],
          [0.5, 0.14],
          [0.5, 0.28],
          [-0.5, 0.66],
        ].map(([x, y]) => [x * side, y]),
        0.05,
      ),
    ],
    ...[
      [-0.22, 1],
      [0.12, 1.05],
      [0.42, 1.2],
    ].map(([x, y], i) => [
      ray,
      cut(
        [
          [x - 0.02, y],
          [x + 0.2 - i * 0.06, 0.4 - i * 0.1],
          [x + 0.02, 0.5 - i * 0.1],
        ].map(([a, b]) => [a * side, b]),
        0.05,
      ),
    ]),
    [
      ray,
      cut(
        [
          [-0.12, 0.5],
          [0.5, 0.26],
          [0.5, 0.5],
          [0.1, 0.5],
        ].map(([x, y]) => [x * side, y]),
        0.045,
      ),
    ],
    ...both(s => [[PAINT.black, disc(0.08, 0.06, s * 0.36, 4.12, 0.02, 12)]]),
  ]
  // Left: a red being with yellow ridges over the brow, above a two-headed serpent, a copper disc and three pale circles.
  const red = [
    [PAINT.black, box(0.96, 0.9, 0.04, 0, 2.95)],
    ...both(s => [
      [
        PAINT.red,
        cut(
          [
            [0.1, 2],
            [0.5, 2.05],
            [0.5, 2.95],
            [0.12, 3.12],
          ].map(([x, y]) => [s * x, y]),
          0.06,
        ),
      ],
      [
        PAINT.black,
        cut(
          [
            [0.12, 2.42],
            [0.5, 2.28],
            [0.5, 2.34],
            [0.12, 2.5],
          ].map(([x, y]) => [s * x, y]),
          0.08,
        ),
      ],
      [PAINT.red, between([s * 0.1, 2.35, 0.1], [s * 0.1, 1.98, 0.1], 0.09, 0.08, 7)],
      [PAINT.red, dome(0.15, 0.15, 0.16, s * 0.1, 1.94, 0.04)],
    ]),
    [PAINT.red, dome(0.42, 1.12, 0.2, 0, 2.72, 0.02, 8, 5)],
    ...plainFace(3.2, 3.62, 0.3, 0.06, PAINT.red, {
      skin: PAINT.red,
      brow: PAINT.black,
      eye: PAINT.white,
      lip: PAINT.brown,
    }),
    ...[0, 1, 2, 3].map(i => [ray, dome(0.27 - i * 0.05, 0.1, 0.13, 0, 3.62 + i * 0.075, 0.03, 6, 3)]),
    [
      PAINT.black,
      sweep(
        [
          [-0.42, 1.5, 0.05],
          [-0.34, 1.78, 0.1],
          [0, 1.88, 0.12],
          [0.34, 1.78, 0.1],
          [0.42, 1.5, 0.05],
        ],
        0.09,
        12,
        7,
      ),
    ],
    ...both(s => [[PAINT.black, dome(0.17, 0.32, 0.14, s * 0.41, 1.48, 0.02)]]),
    [PAINT.copper, disc(0.2, 0.08, 0, 1.42, 0.03), 1],
    ...[
      [-0.27, 1.16],
      [0, 1.04],
      [0.27, 1.16],
    ].map(([x, y]) => [[0.2, 0.23, 0.26], disc(0.075, 0.08, x, y, 0.03, 12)]),
  ]
  // Right: a person holding two bird-like creatures by the neck, under a pale circle with a red figure in it.
  const person = [
    [PAINT.black, disc(0.48, 0.05, 0, 3.32, 0, 22)],
    [[0.36, 0.38, 0.24], disc(0.31, 0.1, 0, 3.4, 0, 20)],
    [PAINT.red, dome(0.5, 0.26, 0.05, 0, 3.32, 0.05)],
    [PAINT.red, dome(0.17, 0.17, 0.08, 0, 3.52, 0.05)],
    ...[-1, 0, 1].map(i => [PAINT.copper, disc(0.065, 0.12, i * 0.17, 3.74 - Math.abs(i) * 0.03, 0.03, 12), 1]),
    [PAINT.warm, dome(0.74, 0.5, 0.14, 0, 2.62, 0.01)],
    [PAINT.warm, dome(0.36, 0.9, 0.12, 0, 2.3, 0.02)],
    ...plainFace(2.86, 3.28, 0.34, 0.06, PAINT.warm),
    ...both(s => [
      [PAINT.warm, between([s * 0.38, 2.6, 0.06], [s * 0.42, 2.05, 0.06], 0.08, 0.06, 7)],
      [
        PAINT.black,
        sweep(
          [
            [s * 0.06, 2.52, 0.16],
            [s * 0.22, 2.62, 0.16],
            [s * 0.2, 2.2, 0.15],
            [s * 0.12, 1.7, 0.13],
            [s * 0.13, 1.35, 0.08],
          ],
          0.075,
          14,
          7,
        ),
      ],
      [
        PAINT.black,
        cut(
          [
            [0.16, 1.9],
            [0.48, 1.98],
            [0.5, 1.1],
            [0.24, 1.1],
            [0.1, 1.4],
          ].map(([x, y]) => [s * x, y]),
          0.04,
        ),
      ],
      ...[0, 1, 2, 3].map(i => [
        ray,
        cut(
          [
            [0.3, 1.8],
            [0.42, 1.9],
            [0.33, 1.83],
          ].map(([x, y]) => [s * x, y - i * 0.2]),
          0.06,
        ),
      ]),
    ]),
  ]
  return [
    ...shift([...plank(1), ...red], -1.33, 0),
    ...shift([...plank(-1), ...person], 1.33, 0),
    ...both(s => [
      [PAINT.brown.map(v => v * 0.8), box(0.34, 0.42, 4.6, s * 1.33, 3.95, 1.9)],
      [board, tube(0.12, 0.13, 3.95, s * 1.33, 0, 4, 9)],
    ]),
  ]
}
// Thunder: a sun face over two Thunderbirds that make a U, on a board with three salmon and their eggs. Read off a photo
// and the 5 m the artist's page gives.
function thunder() {
  const slate = [0.085, 0.075, 0.09],
    out = [
      [COLOURS.granite.map(v => v * 0.8), box(1.36, 0.3, 0.7)],
      [
        slate,
        cut(
          [
            [-0.56, 0],
            [0.56, 0],
            [0.58, 1.27],
            [0.46, 1.23],
            [0, 1.12],
            [-0.46, 1.23],
            [-0.58, 1.27],
          ],
          0.16,
          0,
          0.32,
          -0.08,
        ),
      ],
    ]
  for (const x of [-0.37, 0, 0.37])
    out.push(
      [[0.3, 0.42, 0.5], dome(0.2, 0.52, 0.06, x, 1, 0.08)],
      [PAINT.white, dome(0.12, 0.12, 0.03, x, 0.9, 0.12, 5, 3)],
      [PAINT.black, dome(0.09, 0.07, 0.03, x, 1.14, 0.12, 5, 3)],
      [
        [0.3, 0.42, 0.5],
        cut(
          [
            [-0.09, 0],
            [0.09, 0],
            [0, 0.14],
          ],
          0.05,
          x,
          0.65,
          0.08,
        ),
      ],
      [PAINT.red, dome(0.18, 0.18, 0.09, x, 0.52, 0.08)],
      [PAINT.black, dome(0.05, 0.05, 0.03, x, 0.52, 0.16, 5, 3)],
      ...both(s => [[PAINT.gold, arch(0.1, 0.05, 0.02, 0.02, x + s * 0.06, 1.3, 0.08, 4)]]),
    )
  out.push(
    ...both(s => [
      [
        slate,
        cut(
          [
            [0, 1.36],
            [0.4, 1.4],
            [0.58, 1.95],
            [0.6, 2.35],
            [0.4, 2.86],
            [0.3, 2.86],
            [0.22, 2.5],
            [0.2, 2.16],
            [0, 1.98],
          ].map(([x, y]) => [s * x, y]),
          0.18,
          0,
          0,
          -0.09,
        ),
      ],
      [PAINT.white, dome(0.2, 0.52, 0.03, s * 0.36, 2.24, 0.09)],
      [[0.03, 0.12, 0.2], dome(0.12, 0.32, 0.04, s * 0.36, 2.24, 0.1)],
    ]),
    [PAINT.grey.map(v => v * 0.9), arch(0.62, -0.24, 0.12, 0.03, 0, 1.76, 0.09)],
  )
  // Eight rays: three slate above, two at the sides, three blue with lightning below.
  const ray = (turn, long, w, colour) => {
    const m = [
      [
        colour,
        cut(
          [
            [-w * 0.42, 0.3],
            [w * 0.42, 0.3],
            [w * 0.5, long * 0.72],
            [w * 0.42, long * 0.9],
            [w * 0.18, long],
            [-w * 0.18, long],
            [-w * 0.42, long * 0.9],
            [-w * 0.5, long * 0.72],
          ],
          0.12,
          0,
          0,
          -0.1,
        ),
      ],
    ]
    if (colour === PAINT.blue)
      m.push([
        PAINT.white,
        cut(
          [
            [-0.05, 0.62],
            [0.08, 0.66],
            [0.02, 0.84],
            [0.12, 0.88],
            [-0.02, long * 0.86],
            [0, 0.98],
            [-0.09, 0.93],
          ],
          0.03,
          0,
          0,
          0.02,
        ),
      ])
    else
      m.push(
        [PAINT.white, arch(w * 0.8, 0.16, 0.1, 0.03, 0, long * 0.62, 0.02, 4)],
        [PAINT.black, arch(w * 0.8, 0.14, 0.08, 0.03, 0, long * 0.72, 0.02, 4)],
      )
    for (const [, g] of m) g.rotateZ(turn).translate(0, 3.55, -0.04)
    return m
  }
  for (const t of [-0.86, 0, 0.86]) out.push(...ray(t, t ? 1.6 : 1.45, 0.52, slate))
  for (const t of [-1.6, 1.6]) out.push(...ray(t, 1.52, 0.52, slate))
  for (const t of [-2.3, Math.PI, 2.3]) out.push(...ray(t, 1.42, 0.56, PAINT.blue))
  out.push(
    [
      PAINT.brown.map(v => v * 1.6),
      new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI).scale(1.28, 1.08, 0.7).translate(0, 3.5, 0),
    ],
    ...both(s => [
      [PAINT.black, arch(0.6, 0.2, 0.13, 0.1, s * 0.27, 3.6, 0.22)],
      [PAINT.white, dome(0.34, 0.17, 0.06, s * 0.29, 3.53, 0.26)],
      [PAINT.brown, dome(0.22, 0.14, 0.05, s * 0.29, 3.53, 0.29)],
      [PAINT.blue, dome(0.3, 0.3, 0.05, s * 0.34, 3.32, 0.22)],
    ]),
    [PAINT.black, dome(0.15, 0.42, 0.14, 0, 3.5, 0.31)],
    [PAINT.red.map(v => v * 0.55), dome(0.5, 0.24, 0.1, 0, 3.24, 0.27, 8, 4)],
    [PAINT.black, dome(0.32, 0.09, 0.03, 0, 3.24, 0.355)],
  )
  return out
}
// Take Off: car panels made into a mallard on three bending pipes. The painted figure on it is left off.
const takeOff = () => {
  const path = x => [
      [x, 0, 0],
      [x * 0.9, 2.6, 0.25],
      [x * 0.6, 4.8, 1.2],
      [x * 0.3, 6.1, 2.6],
    ],
    feather = (s, i) =>
      cut(
        [
          [0, 0],
          [1.9 - i * 0.25, 0.7 + i * 0.2],
          [1.5 - i * 0.2, 0.95 + i * 0.22],
          [0, 0.45],
        ].map(([x, y]) => [s * x, y]),
        0.05,
      )
        .rotateX(-0.5 - i * 0.25)
        .translate(s * 0.35, 6.5, 2.4 - i * 0.35)
  return [
    ...[-0.7, 0, 0.7].map(x => [COLOURS.steel, sweep(path(x), 0.09, 16, 8), 1]),
    [PAINT.black, new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.9, 2.5).rotateX(-0.6).translate(0, 6.6, 2.6), 1],
    [PAINT.copper, new THREE.SphereGeometry(0.5, 10, 7).scale(0.86, 0.7, 1.2).rotateX(-0.6).translate(0, 6.8, 3.25), 1],
    [PAINT.black, between([0, 7, 3.4], [0, 7.6, 4.1], 0.24, 0.17, 9), 1],
    [PAINT.gold, new THREE.SphereGeometry(0.28, 10, 7).translate(0, 7.7, 4.2), 1],
    [PAINT.gold, box(0.2, 0.07, 0.42, 0, 7.62, 4.55), 1],
    ...both(s => [0, 1, 2].map(i => [[PAINT.black, PAINT.copper, PAINT.black][i], feather(s, i), 1])),
  ]
}
// ʔəlqsən (Point Grey): one of ten tall bronze panels on concrete pillars. The carving is not shown here.
const pointGrey = () => [
  [COLOURS.concrete, box(0.7, 3, 0.4)],
  [COLOURS.bronze, box(0.5, 1.22, 0.05, 0, 0.95, 0.22), 1],
  [[0.24, 0.16, 0.08], cushion(0.42, 1.12, 0.05, 0, 1.56, 0.245, 4, 6), 1],
]

// Native Hosts: one road sign on two posts. The name of British Columbia is printed backwards, so it reads from behind.
const nativeHosts = () => [
  ...both(s => [[COLOURS.steel, box(0.05, 2, 0.05, s * 0.3, 0, -0.04), 1]]),
  [PAINT.white, box(0.91, 0.46, 0.012, 0, 1.5)],
  ...[
    [0.74, 0.07, 1.83],
    [0.62, 0.05, 1.71],
    [0.56, 0.09, 1.55],
  ].map(([w, h, y]) => [PAINT.red, box(w, h, 0.004, 0, y, 0.008)]),
]

export const POLES = {
  reconciliation,
  truth,
  respect,
  mortuaryHouse,
  memorial,
  doubleMortuary,
  mortuary,
  massett,
  victory,
  serpentPost,
  lawSchoolPost,
  bearBoard,
  welcome,
  pathPosts,
  thunder,
  takeOff,
  pointGrey,
  nativeHosts,
}
