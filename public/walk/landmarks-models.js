// Sculptures, bells, gates and wartime concrete. Each function returns [colour, geometry, shiny?] pieces sitting on y = 0.
// These are simple stand-ins, not copies. Sizes marked "real" are published ones; the rest are judged by eye.
import * as THREE from 'three'
import { C, TAU, ball, bell, between, box, lathe, rand, slab, sweep, tube, twist } from './landmarks-kit.js'

const figure = (h, colour) => [
  [
    colour,
    lathe(
      [
        [0.0, 0],
        [0.34, 0],
        [0.3, 0.2],
        [0.22, 0.5],
        [0.2, 0.56],
        [0.25, 0.72],
        [0.2, 0.82],
        [0.07, 0.86],
        [0, 0.87],
      ].map(([r, y]) => [r * h * 0.55, y * h]),
      18,
    ),
  ],
  [colour, ball(h * 0.062, 0, h * 0.92, 0, 0.85, 1.12, 0.95)],
]
export const MODELS = {
  // Two free-standing twisting blades, 7 m tall (real).
  fork: () =>
    [-1, 1].map(s => [
      C.rust,
      twist(new THREE.BoxGeometry(0.62, 7, 0.3, 2, 24, 1).translate(0, 3.5, 0), s * 0.85, 7).translate(
        s * 0.62,
        0,
        s * 0.25,
      ),
    ]),
  // Three stacked, squared-off C shapes, 2.2 m (real).
  forms: () =>
    [
      [0, 0.72, 0],
      [0.74, 0.66, 1.3],
      [1.42, 0.74, 2.7],
    ].map(([y, h, turn]) => [
      C.old,
      slab(
        [
          [-0.5, 0],
          [0.5, 0],
          [0.5, h * 0.3],
          [-0.12, h * 0.32],
          [-0.12, h * 0.68],
          [0.42, h * 0.7],
          [0.42, h],
          [-0.5, h],
        ],
        0.74,
      )
        .rotateY(turn)
        .translate(0, y, 0),
    ]),
  // Four slim figures back to back with their arms raised, 3.5 m (real).
  risers: () =>
    [0, 1, 2, 3].flatMap(i => {
      const a = (i * Math.PI) / 2,
        x = Math.sin(a) * 0.3,
        z = Math.cos(a) * 0.3,
        o = Math.sin(a + 1.57) * 0.16,
        p = Math.cos(a + 1.57) * 0.16
      return [
        [
          C.bronze,
          lathe(
            [
              [0.03, 0],
              [0.12, 0.3],
              [0.1, 1.2],
              [0.17, 1.75],
              [0.12, 2.05],
              [0.2, 2.5],
              [0.05, 2.68],
              [0, 2.69],
            ],
            10,
          )
            .scale(1, 1, 0.8)
            .translate(x, 0, z),
          1,
        ],
        [C.bronze, ball(0.1, x, 2.82, z, 0.85, 1.25, 1), 1],
        [C.bronze, between([x + o, 2.42, z + p], [x + o * 1.7, 3.5, z + p * 1.7], 0.045, 0.02), 1],
        [C.bronze, between([x - o, 2.42, z - p], [x - o * 1.7, 3.35, z - p * 1.7], 0.045, 0.02), 1],
      ]
    }),
  // A pile of concrete "firewood", 214 pieces, 1.8 m high and 3.7 m long (real).
  woodpile: () => {
    const out = []
    let n = 0
    for (let row = 0; row < 11; row++)
      for (let i = 0; i < 20 && n < 214; i++, n++) {
        const r = 0.083 + rand(n) * 0.016,
          x = -1.78 + i * 0.186 + (row % 2) * 0.08 + (rand(n + 9) - 0.5) * 0.03
        out.push([
          C.old.map(v => v * (0.75 + rand(n + 50) * 0.5)),
          new THREE.CylinderGeometry(r, r, 0.46 + rand(n + 80) * 0.05, 5 + (n % 3))
            .rotateZ(rand(n) * 6)
            .rotateX(Math.PI / 2)
            .rotateZ(rand(n + 4) * 6)
            .translate(x, 0.1 + row * 0.165, (rand(n + 30) - 0.5) * 0.04),
        ])
      }
    return out
  },
  boat: () => [
    [
      C.marble,
      slab(
        [
          [-0.74, 0.25],
          [-0.5, 0],
          [0.5, 0],
          [0.8, 0.28],
          [0.2, 0.3],
        ],
        0.42,
      ).translate(0, 0.22, 0),
    ],
    [
      C.marble,
      slab(
        [
          [0, 0],
          [0.52, 0],
          [0, 0.92],
        ],
        0.09,
      ).translate(0.04, 0.55, 0),
    ],
    [
      C.marble,
      slab(
        [
          [0, 0],
          [-0.4, 0],
          [0, 0.7],
        ],
        0.09,
      ).translate(-0.04, 0.55, 0),
    ],
  ],
  // Two big leaning yellow slabs, about 9.7 by 4.4 m (real).
  plates: () => [
    [
      C.yellow,
      slab(
        [
          [-4.8, 0],
          [1.2, 0],
          [2.4, 2.9],
          [-3.6, 2.9],
        ],
        0.32,
      )
        .rotateX(-0.22)
        .rotateY(0.12),
    ],
    [
      C.yellow,
      slab(
        [
          [-1.2, 0.5],
          [4.8, 1.2],
          [4.8, 4.35],
          [-1.2, 3.4],
        ],
        0.32,
      )
        .rotateX(0.18)
        .rotateY(-0.3)
        .translate(0, 0, 0.9),
    ],
  ],
  // A smooth stone figure bent right over, just under a metre (real).
  planter: () => [
    [C.granite, ball(0.32, 0, 0.42, -0.12, 0.95, 1, 1.15)],
    [C.granite, ball(0.25, 0, 0.55, 0.16, 1, 0.8, 1.1)],
    [C.granite, ball(0.14, 0, 0.34, 0.36)],
    [C.granite, between([-0.17, 0.5, 0.2], [-0.12, 0.06, 0.38], 0.075, 0.06)],
    [C.granite, between([0.17, 0.5, 0.2], [0.12, 0.06, 0.38], 0.075, 0.06)],
    [C.granite, box(0.62, 0.12, 0.8)],
  ],
  mother: () => [
    [C.concrete, box(1, 0.7, 1)],
    [C.bronze, ball(0.3, 0, 1.02, 0, 1, 1.1, 0.9), 1],
    [C.bronze, ball(0.14, 0.02, 1.5, 0, 0.9, 1.2, 1), 1],
    [C.bronze, ball(0.15, 0.1, 1.14, 0.24, 1, 1.1, 0.8), 1],
    [C.bronze, ball(0.09, 0.12, 1.34, 0.27), 1],
    [
      C.bronze,
      sweep(
        [
          [-0.28, 1.25, 0],
          [-0.28, 1.02, 0.25],
          [0.05, 0.98, 0.36],
          [0.24, 1.1, 0.3],
        ],
        0.065,
        16,
      ),
      1,
    ],
  ],
  // A tapering heap of fieldstones with a flat cap.
  cairn: () => {
    const out = [
      [C.old, tube(0.62, 1.02, 2.5, 0, 0.1, 0, 8)],
      [C.concrete, tube(1.45, 1.5, 0.22)],
      [C.concrete, tube(0.5, 0.66, 0.3, 0, 2.55)],
      [C.bronze, box(0.62, 0.44, 0.05, 0, 1.15, 0.93).rotateY(Math.PI), 1],
    ]
    for (let i = 0; i < 230; i++) {
      const y = 0.3 + ((i % 13) / 13) * 2.3 + rand(i) * 0.05,
        a = (Math.floor(i / 13) / 18 + (i % 2) * 0.028 + rand(i + 5) * 0.02) * TAU,
        r = 0.98 - (y / 2.6) * 0.38,
        s = 0.18 + rand(i + 40) * 0.09
      out.push([
        C.granite.map(v => v * (0.5 + rand(i + 70) * 0.65)),
        new THREE.IcosahedronGeometry(s * 1.08)
          .rotateX(rand(i + 11) * 3)
          .rotateZ(rand(i + 23) * 3)
          .scale(1.15, 0.8, 0.7)
          .rotateY(a)
          .translate(Math.sin(a) * r, y, Math.cos(a) * r),
      ])
    }
    return out
  },
  // Open timber frame with a hipped roof over one large bronze bell.
  belltower: () => [
    ...[
      [-1.7, -1.7],
      [1.7, -1.7],
      [1.7, 1.7],
      [-1.7, 1.7],
    ].map(([x, z]) => [C.wood, box(0.3, 4.3, 0.3, x, 0.3, z)]),
    [C.concrete, box(5, 0.3, 5)],
    ...[-1.7, 1.7].flatMap(v => [
      [C.wood, box(4.4, 0.26, 0.22, 0, 4.2, v)],
      [C.wood, box(0.22, 0.26, 4.4, v, 3.95, 0)],
    ]),
    [C.wood, box(0.26, 0.3, 3.6, 0, 4.2, 0)],
    [C.shingle, new THREE.ConeGeometry(4.1, 1.9, 4, 1).rotateY(Math.PI / 4).translate(0, 5.45, 0)],
    [C.shingle, box(5.9, 0.12, 5.9, 0, 4.42, 0)],
    [C.green, bell(0.85, 2.35), 1],
    [C.wood, between([0, 1.9, -2.7], [0, 1.95, -0.98], 0.1)],
  ],
  bellframe: () => [
    [C.wood, box(0.2, 2.4, 0.2, -0.8)],
    [C.wood, box(0.2, 2.4, 0.2, 0.8)],
    [C.wood, box(2.2, 0.2, 0.24, 0, 2.4)],
    [C.green, bell(0.42, 1.45), 1],
    [C.concrete, box(2.2, 0.1, 1)],
  ],
  bust: () => [
    [C.granite, box(0.55, 1.35, 0.5)],
    [C.bronze, ball(0.3, 0, 1.5, 0, 1, 0.62, 0.6), 1],
    [C.bronze, tube(0.08, 0.1, 0.2, 0, 1.6), 1],
    [C.bronze, ball(0.15, 0, 1.92, 0.01, 0.85, 1.2, 1), 1],
  ],
  // A robed figure holding a torch up in both hands.
  goddess: () => [
    [C.concrete, box(1.3, 0.9, 1.3)],
    ...figure(2.5, C.white).map(([c, g]) => [c, g.translate(0, 0.9, 0)]),
    [C.white, between([-0.3, 2.82, 0.02], [0.02, 3.62, 0.2], 0.085, 0.06)],
    [C.white, between([0.3, 2.82, 0.02], [0.06, 3.62, 0.2], 0.085, 0.06)],
    [C.white, tube(0.1, 0.05, 0.5, 0.04, 3.5, 0.2)],
    [C.white, ball(0.13, 0.04, 4.08, 0.2, 0.8, 1.4, 0.8)],
  ],
  // Two carved gateposts under one long shingled roof, 6.5 m across (real).
  gate: () => [
    ...[-3, -1.15, 1.15, 3].flatMap(x => [
      [C.wood, box(0.34, 3.1, 0.34, x, 0, 0)],
      [C.wood, box(0.44, 0.16, 0.44, x, 1.5, 0)],
    ]),
    [C.wood, box(6.6, 0.3, 0.34, 0, 3.05)],
    [C.wood, box(1.7, 0.24, 0.3, -2.07, 2.2)],
    [C.wood, box(1.7, 0.24, 0.3, 2.07, 2.2)],
    [
      C.shingle,
      slab(
        [
          [-0.85, 0],
          [0.85, 0],
          [0, 0.8],
        ],
        7.2,
      )
        .rotateY(Math.PI / 2)
        .translate(0, 3.4, 0),
    ],
    ...Array.from({ length: 9 }, (_, i) => [
      C.wood,
      box(0.07, 0.75, 0.06, -2.75 + (i % 5) * 0.34 + (i > 4 ? 3.86 : 0), 0.2),
    ]),
  ],
  checkers: () => {
    const out = [],
      s = 0.95
    for (let i = 0; i < 64; i++) {
      const x = i % 8,
        z = i >> 3,
        dark = (x + z) % 2
      out.push([dark ? C.dark : C.white, box(s, 0.05, s, (x - 3.5) * s, 0.02, (z - 3.5) * s)])
      if (dark && (z < 3 || z > 4))
        out.push([
          z < 3 ? C.red : C.dark.map(v => v * 1.8),
          tube(0.34, 0.36, 0.13, (x - 3.5) * s, 0.07, (z - 3.5) * s, 20),
        ])
    }
    return out
  },
  anchor: () => [
    [C.concrete, tube(1.1, 1.2, 0.3)],
    [C.old, between([0, 0.3, 0], [0, 3, 0], 0.1)],
    [C.old, between([-0.75, 2.5, 0], [0.75, 2.5, 0], 0.07)],
    [C.old, new THREE.TorusGeometry(0.2, 0.05, 8, 20).translate(0, 3.2, 0)],
    [C.old, new THREE.TorusGeometry(1, 0.11, 8, 24, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 1.45, 0)],
  ],
  // Wartime concrete: a stubby three-storey tower with slot windows, painted all over by whoever got there last.
  searchlight: () => {
    const out = [
      [C.old, box(4.6, 9, 4.6)],
      [C.old, box(5.3, 0.35, 5.3, 0, 9)],
      [C.old, box(5, 0.25, 5, 0, 5.7)],
    ]
    for (const [x, z, w, d] of [
      [0, 2.31, 3, 0.06],
      [0, -2.31, 3, 0.06],
      [2.31, 0, 0.06, 3],
      [-2.31, 0, 0.06, 3],
    ])
      out.push([C.dark, box(w, 1.5, d, x, 6.6, z)], [C.dark, box(w * 0.3, 0.9, d, x, 3.5, z)])
    for (let i = 0; i < 260; i++) {
      const a = ((i % 4) * Math.PI) / 2,
        hue = new THREE.Color().setHSL(rand(i + 7), 0.7, 0.12 + rand(i + 3) * 0.3),
        r = 0.12 + rand(i + 20) * 0.3,
        g =
          i % 3
            ? new THREE.RingGeometry(r * 0.72, r, 14, 1, rand(i) * 6, 2 + rand(i + 1) * 4)
            : new THREE.PlaneGeometry(r * 3, r * 0.8),
        u = (rand(i + 11) - 0.5) * 3.4
      out.push([
        [hue.r, hue.g, hue.b],
        g
          .rotateZ((rand(i + 2) - 0.5) * 0.7)
          .translate(u, 0.5 + rand(i + 60) ** 1.4 * 2.7, 2.312 + i * 0.0002)
          .rotateY(a),
      ])
    }
    return out
  },
  battery: () => [
    [C.old, new THREE.RingGeometry(4.6, 6.6, 40).rotateX(-Math.PI / 2).translate(0, 0.32, 0)],
    [C.old, tube(6.6, 6.7, 0.5, 0, -0.18, 0, 40)],
    [C.concrete.map(v => v * 0.8), tube(4.55, 4.55, 0.1, 0, 0.22, 0, 40)],
    [C.old, tube(1.3, 1.4, 0.5, 0, 0.2)],
  ],
  // The carriage in its glass room. The room itself is drawn with the glass.
  carriage: () => [
    [C.concrete, box(11.6, 0.16, 7.2)],
    [
      C.dark,
      slab(
        [
          [-1, 0.75],
          [1.05, 0.75],
          [1.25, 1.35],
          [0.95, 1.5],
          [0.2, 1.45],
          [0.1, 2.2],
          [-1.15, 2.2],
          [-1.3, 1.35],
        ],
        1.15,
      ).translate(0, 0.1, 0),
    ],
    ...[
      [-1.05, 0.58, 0.75],
      [-1.05, 0.58, -0.75],
      [1.15, 0.46, 0.75],
      [1.15, 0.46, -0.75],
    ].flatMap(([x, r, z]) => [
      [C.dark, new THREE.TorusGeometry(r, 0.035, 6, 28).translate(x, r + 0.18, z)],
      ...Array.from({ length: 6 }, (_, i) => [
        C.dark,
        between([x, r + 0.18, z], [x + Math.cos(i * 1.047) * r, r + 0.18 + Math.sin(i * 1.047) * r, z], 0.018),
      ]),
    ]),
    [C.dark, between([1.2, 0.7, 0.3], [3, 0.62, 0.3], 0.035)],
    [C.dark, between([1.2, 0.7, -0.3], [3, 0.62, -0.3], 0.035)],
  ],
  tank: () => [
    [C.steel, tube(1.1, 1.1, 5.5, 0, 0.2, 0, 28), 1],
    [C.steel, ball(1.1, 0, 5.7, 0, 1, 0.35, 1), 1],
  ],
  chimney: () => [[C.steel, tube(0.66, 0.7, 24, 0, 0, 0, 24), 1]],
  plinth: () => [
    [C.granite, box(1, 1, 0.4)],
    [C.bronze, box(0.7, 0.5, 0.03, 0, 0.35, 0.2), 1],
  ],
}
