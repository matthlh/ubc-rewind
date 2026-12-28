// Outdoor art by artists who are not Indigenous, plus a few campus oddities. One function per work, facing +z.
// These are plain stand-ins at the right size and place, not copies: the surface detail is left out on purpose. Sizes come
// from the pages in landmarks-data.js. Where a work hangs on a wall, y = 0 is still the ground below it.
import * as THREE from 'three'
import { COLOURS, TAU, ball, between, box, lathe, rand, sweep, tube } from './landmarks-kit.js'
import { PAINT, both, cut, dome } from './landmarks-carve.js'

const copper = [0.34, 0.14, 0.07],
  aluminium = [0.42, 0.43, 0.43],
  brass = [0.42, 0.3, 0.09],
  gold = [0.62, 0.4, 0.08]
const ring = (r, thick, y, n = 24) => new THREE.TorusGeometry(r, thick, 4, n).rotateX(Math.PI / 2).translate(0, y, 0)

// Three posts on a triangle that points north, tied together at each level.
function northTower() {
  const corners = [
      [0.03, -3.65],
      [-2.02, 1.82],
      [2, 1.82],
    ],
    out = corners.map(([x, z]) => [COLOURS.steel, tube(0.11, 0.13, 11.3, x, 0, z, 8), 1])
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 3]
    for (let y = 1.4; y < 11.4; y += 2.45) {
      out.push([COLOURS.steel, between([a[0], y, a[1]], [b[0], y, b[1]], 0.06, 0.06, 6), 1])
      if (y < 11) out.push([COLOURS.steel, between([a[0], y, a[1]], [b[0], y + 2.45, b[1]], 0.04, 0.04, 5), 1])
    }
  })
  return out
}

// Five women hold up the world. It is a cage, with a dove inside.
function womenRise() {
  const metal = [0.13, 0.1, 0.08],
    out = [[COLOURS.granite, tube(1.15, 1.2, 0.3, 0, 0, 0, 20)]]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU,
      one = [
        lathe(
          [
            [0.26, 0],
            [0.2, 0.5],
            [0.13, 0.95],
            [0.18, 1.3],
            [0.06, 1.42],
            [0, 1.42],
          ],
          9,
        ),
        new THREE.SphereGeometry(0.11, 8, 6).scale(0.9, 1.2, 1).translate(0, 1.55, 0),
        ...both(s => between([s * 0.16, 1.3, 0], [s * 0.26, 1.84, -0.1], 0.05, 0.035, 6)),
      ]
    for (const g of one) out.push([metal, g.translate(0, 0.3, 0.72).rotateY(a), 1])
  }
  for (let i = 0; i < 6; i++)
    out.push([metal, new THREE.TorusGeometry(0.68, 0.022, 4, 24).rotateY((i / 6) * Math.PI).translate(0, 2.44, 0), 1])
  for (const [y, r] of [
    [-0.4, 0.55],
    [0, 0.68],
    [0.4, 0.55],
  ])
    out.push([metal, ring(r, 0.022, 2.44 + y), 1])
  out.push(
    [PAINT.white, new THREE.SphereGeometry(0.5, 8, 6).scale(0.2, 0.2, 0.42).translate(0, 2.42, 0)],
    [PAINT.white, new THREE.SphereGeometry(0.08, 7, 5).translate(0, 2.52, 0.22)],
    ...both(s => [
      [
        PAINT.white,
        cut(
          [
            [0.04, 0],
            [0.4, 0.2],
            [0.34, 0.02],
            [0.05, -0.1],
          ].map(([x, y]) => [s * x, y]),
          0.03,
          0,
          2.46,
          -0.02,
        ),
      ],
    ]),
  )
  return out
}

// A mirror-bright cup, brim full of water.
const hypanthium = () => [
  [
    [0.62, 0.64, 0.66],
    lathe(
      [
        [0.42, 0],
        [0.3, 0.12],
        [0.27, 0.3],
        [0.38, 0.55],
        [0.66, 0.85],
        [0.88, 1.1],
        [0.95, 1.25],
        [0.9, 1.24],
      ],
      40,
    ),
    1,
  ],
  [[0.05, 0.08, 0.09], new THREE.CircleGeometry(0.91, 40).rotateX(-Math.PI / 2).translate(0, 1.235, 0), 1],
]

// Curved benches round a small pedestal. Speak at the middle and the sound comes back to you.
function echoChamber() {
  const out = [[COLOURS.concrete, tube(0.42, 0.5, 0.75, 0, 0, 0, 20)]]
  for (let i = 0; i < 6; i++) {
    const shape = new THREE.Shape(),
      a = (i / 6) * TAU + 0.12,
      b = a + TAU / 6 - 0.24
    shape.absarc(0, 0, 3.1, a, b, false)
    shape.absarc(0, 0, 2.6, b, a, true)
    out.push([
      COLOURS.concrete,
      new THREE.ExtrudeGeometry(shape, { depth: 0.46, bevelEnabled: false, curveSegments: 7 }).rotateX(-Math.PI / 2),
    ])
  }
  return out
}

// Seven circuits on an eight-sided concrete floor, 9.75 m across. The way in is on the south side.
function labyrinth() {
  const line = [0.11, 0.105, 0.095],
    R = 4.875 / Math.cos(Math.PI / 8), // 9.75 m from flat side to flat side
    eight = (r, n = 8) => new THREE.CylinderGeometry(r, r, 1.6, n).rotateY(Math.PI / 8),
    out = [[COLOURS.concrete, eight(R).translate(0, -0.72, 0)]]
  for (let i = 0; i < 8; i++) {
    const r = R - 0.08 - i * 0.5
    out.push([
      line,
      new THREE.RingGeometry(r - 0.09, r, 8, 1, Math.PI / 8).rotateX(-Math.PI / 2).translate(0, 0.088, 0),
    ])
  }
  // The turns, where one circuit meets the next.
  for (const [a, from, to] of [
    [0.06, 0, 5],
    [-0.06, 1, 6],
    [Math.PI / 2, 1, 3],
    [Math.PI / 2, 4, 6],
    [-Math.PI / 2, 2, 4],
    [Math.PI, 0, 2],
    [Math.PI, 3, 5],
  ])
    out.push([
      line,
      new THREE.PlaneGeometry(0.09, (to - from) * 0.46)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.09, 4.76 - ((from + to) / 2) * 0.46)
        .rotateY(a),
    ])
  return out
}

// A bronze portrait bust on a block of white granite.
const mackenzie = () => [
  [COLOURS.marble, box(0.8, 1.2, 0.5)],
  [COLOURS.bronze, box(0.4, 0.26, 0.02, 0, 0.68, 0.25), 1],
  // Shoulders in a jacket.
  [
    COLOURS.bronze,
    lathe(
      [
        [0.24, 0],
        [0.3, 0.05],
        [0.37, 0.2],
        [0.387, 0.27],
        [0.34, 0.34],
        [0.2, 0.39],
        [0.09, 0.42],
        [0.085, 0.5],
      ],
      16,
    )
      .scale(1, 1, 0.5)
      .translate(0, 1.2, 0),
    1,
  ],
  ...both(s => [
    [
      COLOURS.bronze,
      cut(
        [
          [0.01, 0.06],
          [s * 0.13, 0.3],
          [s * 0.07, 0.4],
        ],
        0.03,
        0,
        1.2,
        0.16,
      ),
      1,
    ],
  ]),
  // Neck, head, jaw, nose, brow, ears and hair.
  [COLOURS.bronze, tube(0.075, 0.09, 0.16, 0, 1.56, 0, 10), 1],
  [COLOURS.bronze, ball(0.125, 0, 1.75, 0.01, 0.86, 1.04, 1), 1],
  [COLOURS.bronze, ball(0.082, 0, 1.675, 0.028, 0.98, 0.72, 1), 1],
  [COLOURS.bronze, between([0, 1.775, 0.128], [0, 1.72, 0.155], 0.012, 0.02, 6), 1],
  [COLOURS.bronze, box(0.14, 0.018, 0.03, 0, 1.775, 0.105), 1],
  ...both(s => [[COLOURS.bronze, ball(0.026, s * 0.108, 1.735, 0.005, 0.5, 1.3, 0.9), 1]]),
  [COLOURS.bronze.map(v => v * 0.7), ball(0.128, 0, 1.768, -0.018, 0.9, 0.88, 0.98), 1],
]

// Two cast slabs, each built up from stacked blocks and hollows.
const stelas = () =>
  both(s => {
    const out = [[aluminium, box(0.44, 1.83, 0.16, s * 0.75, 0, 0), 1]]
    for (let i = 0; i < 7; i++) {
      const w = 0.24 + rand(i + s * 5) * 0.27,
        h = 0.13 + rand(i * 3 + s) * 0.1
      out.push([aluminium, box(w, h, 0.26, s * 0.75 + (0.51 - w) * (rand(i + 20 + s) - 0.5), 0.06 + i * 0.25, 0), 1])
    }
    return out
  })

// Two tall panels of fitted tiles, silver-grey, with soft raised shapes.
function ceramic() {
  const glaze = [0.27, 0.265, 0.25],
    warm = [0.24, 0.2, 0.165],
    out = []
  for (const s of [-1, 1]) {
    out.push([glaze, box(2.3, 3.23, 0.06, s * 1.2, 0.6, 0.03)])
    for (let i = 0; i < 11; i++)
      out.push([
        i % 3 ? glaze : warm,
        dome(
          0.35 + rand(i + s * 9) * 0.6,
          0.4 + rand(i * 5 + s) * 0.7,
          0.02 + rand(i + 3) * 0.025,
          s * 1.2 + (rand(i * 7 + s) - 0.5) * 1.5,
          1.15 + (i / 11) * 2.2,
          0.058,
          12,
          6,
        ),
      ])
  }
  return out
}

// A freestanding brick wall with six-sided shapes pressed out of it.
function brickWall() {
  const brick = COLOURS.brick.map(v => v * 0.6),
    out = [[brick, box(15.72, 4.22, 0.5)]],
    paler = brick.map(v => v * 1.2),
    deeper = brick.map(v => v * 0.72)
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 9; i++) {
      const x = -7.1 + i * 1.72 + (row % 2) * 0.86,
        y = 0.75 + row * 1.36,
        r = 0.5 + rand(i + row * 11) * 0.3
      if (Math.abs(x) > 7.1) continue
      out.push([
        rand(i * 3 + row) > 0.5 ? paler : deeper,
        new THREE.CylinderGeometry(r * 0.72, r, 0.5 + 0.14 + rand(i + row) * 0.12, 6)
          .rotateX(Math.PI / 2)
          .translate(x, y, 0.05),
      ])
    }
  return out
}

// Three leaf shapes, one each in copper, aluminium and brass.
const leaf = [
  [0, -1.36],
  [0.42, -0.95],
  [0.72, -0.35],
  [0.74, 0.2],
  [0.5, 0.8],
  [0, 1.36],
]
const leaves = () =>
  [
    [copper, -1.38, 3.6, 0.3, 0.02],
    [aluminium, 0.02, 3.72, -0.08, 0.1],
    [brass, 1.4, 3.56, -0.32, 0.02],
  ].flatMap(([colour, x, y, turn, z]) => {
    const vein = colour.map(v => v * 0.45),
      m = [
        [
          colour,
          cut(
            leaf.concat(
              leaf
                .slice(1, -1)
                .reverse()
                .map(([a, b]) => [-a, b]),
            ),
            0.06,
          ),
          1,
        ],
        [vein, box(0.05, 2, 0.05, 0, -1, 0.06), 1],
        ...[-0.7, -0.3, 0.1].flatMap(v =>
          both(s => [[vein, between([0, v, 0.075], [s * 0.42, v + 0.32, 0.075], 0.02, 0.012, 4), 1]]),
        ),
      ]
    for (const [, g] of m) g.rotateZ(turn).translate(x, y, z)
    return m
  })

// Copper sheets, cut and soldered in upright layers.
const concerto = () =>
  Array.from({ length: 9 }, (_, i) => {
    const w = 0.24 + rand(i) * 0.24,
      h = 1 + rand(i + 4) * 1.13
    return [
      copper.map(v => v * (0.75 + rand(i + 9) * 0.6)),
      box(w, h, 0.03 + rand(i + 2) * 0.12, -0.8 + i * 0.2, 2.2 + (2.13 - h) * rand(i + 6), 0.02),
      1,
    ]
  })

// A glass mosaic of 54 blocks. Each one stands for a faculty or department. The signs on them are not drawn here.
function mosaic() {
  const tones = [
      [0.5, 0.36, 0.1],
      [0.08, 0.16, 0.3],
      [0.36, 0.07, 0.05],
      [0.55, 0.54, 0.48],
      [0.06, 0.2, 0.17],
      [0.09, 0.09, 0.1],
      [0.42, 0.2, 0.06],
    ],
    out = [[COLOURS.dark, box(8.7, 6.1, 0.12, 0, 1, 0.06)]]
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 9; i++) {
      const n = i + row * 9,
        t = tones[Math.floor(rand(n) * 7)],
        x = -3.866 + i * 0.9665,
        y = 1.06 + row * 1.0166
      out.push(
        [t, box(0.9, 0.95, 0.04, x, y, 0.12)],
        [
          tones[Math.floor(rand(n + 60) * 7)],
          new THREE.PlaneGeometry(0.35 + rand(n + 7) * 0.4, 0.35 + rand(n + 5) * 0.4).translate(x, y + 0.47, 0.145),
        ],
      )
    }
  return out
}

// The winged lion with Saint Mark, in flat bronze outlines that catch the sun.
function lionAndMark() {
  const plate = (points, colour, z = 0, deep = 0.12) => [colour, cut(points, deep, 0, 2.2, z), 1]
  return [
    plate(
      [
        [-1.75, 0.95],
        [-0.2, 0.85],
        [0.35, 1.1],
        [0.5, 1.75],
        [0.1, 2.15],
        [-1.35, 1.9],
        [-1.8, 1.55],
      ],
      gold,
    ),
    ...[-1.6, -1.05, -0.25, 0.15].map((x, i) =>
      plate(
        [
          [x, 0],
          [x + 0.32, 0],
          [x + 0.3, 1.05],
          [x - 0.02 + (i % 2) * 0.05, 1.05],
        ],
        gold,
      ),
    ),
    [
      COLOURS.bronze,
      tube(0.6, 0.6, 0.14, 0, 0, 0, 14)
        .rotateX(Math.PI / 2)
        .translate(0.62, 4.15, 0),
      1,
    ],
    [
      gold,
      tube(0.36, 0.36, 0.2, 0, 0, 0, 12)
        .rotateX(Math.PI / 2)
        .translate(0.66, 4.12, 0),
      1,
    ],
    [gold, dome(0.3, 0.26, 0.1, 0.68, 4, 0.18, 8, 4), 1],
    [COLOURS.bronze, box(0.32, 0.05, 0.04, 0.67, 4.24, 0.19), 1],
    // The wing, in overlapping plates.
    ...[0, 1, 2, 3, 4].map(i => [
      i % 2 ? COLOURS.bronze : gold,
      cut(
        [
          [-0.16, 0],
          [0.16, 0],
          [0.2, 1.1],
          [0.06, 2.25 - i * 0.3],
          [-0.14, 1.8 - i * 0.3],
        ],
        0.03,
      )
        .rotateZ(0.35 + i * 0.2)
        .translate(-0.15 - i * 0.2, 3.95 - i * 0.03, 0.12 + (4 - i) * 0.02),
      1,
    ]),
    [
      gold,
      sweep(
        [
          [-1.75, 3.9, 0.05],
          [-1.8, 4.5, 0.05],
          [-1.62, 4.8, 0.05],
          [-1.74, 5.1, 0.05],
        ],
        0.05,
        10,
        5,
      ),
      1,
    ],
    // Mark stands beside it, robed, with a scroll in one hand and a quill in the other.
    plate(
      [
        [0.95, 0],
        [1.8, 0],
        [1.72, 1.6],
        [1.82, 2.6],
        [1.4, 2.95],
        [1.02, 2.6],
        [1.12, 1.6],
      ],
      COLOURS.bronze,
      0.03,
    ),
    [
      gold,
      tube(0.34, 0.34, 0.06, 0, 0, 0, 18)
        .rotateX(Math.PI / 2)
        .translate(1.4, 5.3, 0.03),
      1,
    ],
    [COLOURS.bronze, dome(0.32, 0.46, 0.12, 1.4, 5.24, 0.1), 1],
    [gold, tube(0.09, 0.09, 0.62, 1.12, 3.75, 0.17, 10), 1],
    [gold, between([1.6, 3.95, 0.17], [1.76, 4.65, 0.17], 0.015, 0.06, 5), 1],
  ]
}

// Two small carvings, a monkey and a bearded man, one on each side above the door.
const monkeyAndMan = () =>
  both(s => {
    const x = s * 1.75,
      y = 4.4
    return [
      [COLOURS.old, box(0.305, 0.305, 0.08, x, y, 0.02)],
      [COLOURS.old, dome(0.24, 0.2, 0.13, x, y + 0.1, 0.06, 8, 4)],
      [COLOURS.old, dome(0.13, 0.13, 0.15, x, y + 0.225, 0.06, 8, 4)],
      [COLOURS.marble.map(v => v * 0.7), box(0.15, 0.08, 0.03, x, y + 0.05, 0.18)],
      s < 0
        ? [COLOURS.old, dome(0.07, 0.05, 0.05, x, y + 0.205, 0.19, 5, 3)]
        : [COLOURS.old, dome(0.09, 0.09, 0.05, x, y + 0.17, 0.17, 5, 3)],
    ]
  })

// The bird from the side: a rounded breast, an open hooked beak, a crest that sweeps back, notches for feathers behind.
const BIRD = [
  [-0.2, 0],
  [0.2, 0],
  [0.38, 0.3],
  [0.2, 0.55],
  [0.56, 0.58],
  [0.6, 0.72],
  [0.34, 0.82],
  [0.62, 0.84],
  [0.5, 1.08],
  [0.22, 1.14],
  [0.24, 1.42],
  [0.02, 1.72],
  [-0.4, 1.8],
  [-0.3, 1.68],
  [-0.46, 1.56],
  [-0.32, 1.46],
  [-0.44, 1.28],
  [-0.38, 0.66],
  [-0.2, 0.62],
  [-0.38, 0.5],
  [-0.24, 0.42],
  [-0.38, 0.3],
  [-0.24, 0.2],
]
// Twelve leaning concrete masts hold up the stadium roof. A Thunderbird, 1.8 m each way, sits on every one.
// The model's origin is on the path outside, so the arc is given relative to that spot.
export const STADIUM = { x: 600.5, z: 1184 }
function stadiumBirds() {
  const arc = [
      [548.94, 1150.23],
      [558.26, 1160.37],
      [566.94, 1170.64],
      [572.63, 1178.29],
      [579.42, 1191.08],
      [583.86, 1201.15],
      [588.03, 1214.42],
      [590.58, 1227.67],
    ].map(([x, z]) => new THREE.Vector3(x - STADIUM.x, 0, z - STADIUM.z)),
    curve = new THREE.CatmullRomCurve3(arc),
    lean = 0.2,
    tall = 24.4,
    grey = COLOURS.old,
    out = []
  for (let i = 0; i < 12; i++) {
    const u = 0.03 + (i / 11) * 0.94,
      at = curve.getPointAt(u),
      along = curve.getTangentAt(u),
      // Out of the ground, tipped away from the field.
      m = new THREE.Matrix4()
        .makeRotationY(Math.atan2(along.z, -along.x) + Math.PI)
        .multiply(new THREE.Matrix4().makeRotationX(lean))
        .setPosition(at.x, 0, at.z)
    const bird = [
      box(0.72, tall - 1.8, 0.9, 0, 0, 0),
      box(0.95, 0.25, 1.1, 0, tall - 2.05, 0),
      cut(BIRD, 0.8)
        .translate(0, 0, -0.4)
        .rotateY(-Math.PI / 2)
        .translate(0, tall - 1.8, 0),
      box(1.8, 0.5, 0.3, 0, tall - 1.08, -0.28),
    ]
    for (const g of bird) out.push([grey, g.applyMatrix4(m)])
  }
  return out
}

export const ART = {
  northTower,
  womenRise,
  hypanthium,
  echoChamber,
  labyrinth,
  mackenzie,
  stelas,
  ceramic,
  brickWall,
  leaves,
  concerto,
  mosaic,
  lionAndMark,
  monkeyAndMan,
  stadiumBirds,
}
