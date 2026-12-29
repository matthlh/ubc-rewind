// Sculptures, bells, gates and wartime concrete. Each function returns [colour, geometry, shiny?] pieces sitting on y = 0.
// These are simple stand-ins, not copies. Sizes marked "real" are published ones; the rest are judged by eye.
import * as THREE from 'three'
import { COLOURS, TAU, ball, bell, between, box, lathe, rand, slab, sweep, tube, twist } from './landmarks-kit.js'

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
      COLOURS.rust,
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
      COLOURS.old,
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
          COLOURS.bronze,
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
        [COLOURS.bronze, ball(0.1, x, 2.82, z, 0.85, 1.25, 1), 1],
        [COLOURS.bronze, between([x + o, 2.42, z + p], [x + o * 1.7, 3.5, z + p * 1.7], 0.045, 0.02), 1],
        [COLOURS.bronze, between([x - o, 2.42, z - p], [x - o * 1.7, 3.35, z - p * 1.7], 0.045, 0.02), 1],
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
          COLOURS.old.map(v => v * (0.75 + rand(n + 50) * 0.5)),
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
      COLOURS.marble,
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
      COLOURS.marble,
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
      COLOURS.marble,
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
      COLOURS.yellow,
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
      COLOURS.yellow,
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
    [COLOURS.granite, ball(0.32, 0, 0.42, -0.12, 0.95, 1, 1.15)],
    [COLOURS.granite, ball(0.25, 0, 0.55, 0.16, 1, 0.8, 1.1)],
    [COLOURS.granite, ball(0.14, 0, 0.34, 0.36)],
    [COLOURS.granite, between([-0.17, 0.5, 0.2], [-0.12, 0.06, 0.38], 0.075, 0.06)],
    [COLOURS.granite, between([0.17, 0.5, 0.2], [0.12, 0.06, 0.38], 0.075, 0.06)],
    [COLOURS.granite, box(0.62, 0.12, 0.8)],
  ],
  mother: () => [
    [COLOURS.concrete, box(1, 0.7, 1)],
    [COLOURS.bronze, ball(0.3, 0, 1.02, 0, 1, 1.1, 0.9), 1],
    [COLOURS.bronze, ball(0.14, 0.02, 1.5, 0, 0.9, 1.2, 1), 1],
    [COLOURS.bronze, ball(0.15, 0.1, 1.14, 0.24, 1, 1.1, 0.8), 1],
    [COLOURS.bronze, ball(0.09, 0.12, 1.34, 0.27), 1],
    [
      COLOURS.bronze,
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
      [COLOURS.old, tube(0.62, 1.02, 2.5, 0, 0.1, 0, 8)],
      [COLOURS.concrete, tube(1.45, 1.5, 0.22)],
      [COLOURS.concrete, tube(0.5, 0.66, 0.3, 0, 2.55)],
      [COLOURS.bronze, box(0.62, 0.44, 0.05, 0, 1.15, 0.93).rotateY(Math.PI), 1],
    ]
    for (let i = 0; i < 230; i++) {
      const y = 0.3 + ((i % 13) / 13) * 2.3 + rand(i) * 0.05,
        a = (Math.floor(i / 13) / 18 + (i % 2) * 0.028 + rand(i + 5) * 0.02) * TAU,
        r = 0.98 - (y / 2.6) * 0.38,
        s = 0.18 + rand(i + 40) * 0.09
      out.push([
        COLOURS.granite.map(v => v * (0.5 + rand(i + 70) * 0.65)),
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
    ].map(([x, z]) => [COLOURS.wood, box(0.3, 4.3, 0.3, x, 0.3, z)]),
    [COLOURS.concrete, box(5, 0.3, 5)],
    ...[-1.7, 1.7].flatMap(v => [
      [COLOURS.wood, box(4.4, 0.26, 0.22, 0, 4.2, v)],
      [COLOURS.wood, box(0.22, 0.26, 4.4, v, 3.95, 0)],
    ]),
    [COLOURS.wood, box(0.26, 0.3, 3.6, 0, 4.2, 0)],
    [COLOURS.shingle, new THREE.ConeGeometry(4.1, 1.9, 4, 1).rotateY(Math.PI / 4).translate(0, 5.45, 0)],
    [COLOURS.shingle, box(5.9, 0.12, 5.9, 0, 4.42, 0)],
    [COLOURS.green, bell(0.85, 2.35), 1],
    [COLOURS.wood, between([0, 1.9, -2.7], [0, 1.95, -0.98], 0.1)],
  ],
  bellframe: () => [
    [COLOURS.wood, box(0.2, 2.4, 0.2, -0.8)],
    [COLOURS.wood, box(0.2, 2.4, 0.2, 0.8)],
    [COLOURS.wood, box(2.2, 0.2, 0.24, 0, 2.4)],
    [COLOURS.green, bell(0.42, 1.45), 1],
    [COLOURS.concrete, box(2.2, 0.1, 1)],
  ],
  bust: () => [
    [COLOURS.granite, box(0.55, 1.35, 0.5)],
    [COLOURS.bronze, ball(0.3, 0, 1.5, 0, 1, 0.62, 0.6), 1],
    [COLOURS.bronze, tube(0.08, 0.1, 0.2, 0, 1.6), 1],
    [COLOURS.bronze, ball(0.15, 0, 1.92, 0.01, 0.85, 1.2, 1), 1],
  ],
  // A robed figure holding a torch up in both hands.
  goddess: () => [
    [COLOURS.concrete, box(1.3, 0.9, 1.3)],
    ...figure(2.5, COLOURS.white).map(([c, g]) => [c, g.translate(0, 0.9, 0)]),
    [COLOURS.white, between([-0.3, 2.82, 0.02], [0.02, 3.62, 0.2], 0.085, 0.06)],
    [COLOURS.white, between([0.3, 2.82, 0.02], [0.06, 3.62, 0.2], 0.085, 0.06)],
    [COLOURS.white, tube(0.1, 0.05, 0.5, 0.04, 3.5, 0.2)],
    [COLOURS.white, ball(0.13, 0.04, 4.08, 0.2, 0.8, 1.4, 0.8)],
  ],
  // Two carved gateposts under one long shingled roof, 6.5 m across (real).
  gate: () => [
    ...[-3, -1.15, 1.15, 3].flatMap(x => [
      [COLOURS.wood, box(0.34, 3.1, 0.34, x, 0, 0)],
      [COLOURS.wood, box(0.44, 0.16, 0.44, x, 1.5, 0)],
    ]),
    [COLOURS.wood, box(6.6, 0.3, 0.34, 0, 3.05)],
    [COLOURS.wood, box(1.7, 0.24, 0.3, -2.07, 2.2)],
    [COLOURS.wood, box(1.7, 0.24, 0.3, 2.07, 2.2)],
    [
      COLOURS.shingle,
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
      COLOURS.wood,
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
      out.push([dark ? COLOURS.dark : COLOURS.white, box(s, 0.05, s, (x - 3.5) * s, 0.02, (z - 3.5) * s)])
      if (dark && (z < 3 || z > 4))
        out.push([
          z < 3 ? COLOURS.red : COLOURS.dark.map(v => v * 1.8),
          tube(0.34, 0.36, 0.13, (x - 3.5) * s, 0.07, (z - 3.5) * s, 20),
        ])
    }
    return out
  },
  anchor: () => [
    [COLOURS.concrete, tube(1.1, 1.2, 0.3)],
    [COLOURS.old, between([0, 0.3, 0], [0, 3, 0], 0.1)],
    [COLOURS.old, between([-0.75, 2.5, 0], [0.75, 2.5, 0], 0.07)],
    [COLOURS.old, new THREE.TorusGeometry(0.2, 0.05, 8, 20).translate(0, 3.2, 0)],
    [COLOURS.old, new THREE.TorusGeometry(1, 0.11, 8, 24, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 1.45, 0)],
  ],
  // Wartime concrete: a curved front toward the sea with one wide opening upstairs, flat sides and back, and a thin roof.
  // The paint is only patches of colour. The real one changes all the time and is other people's work.
  searchlight: () => {
    const R = 2.85,
      back = 2.5,
      high = 7.65,
      sill = 4.7,
      head = 7.15,
      open = 1.05,
      curve = Math.PI * R,
      // Bends a flat drawing, x along the wall from the middle of the front and y up, around the outside.
      wrap = (g, out) => {
        const p = g.attributes.position
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            a = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, x / R)),
            past = Math.max(0, Math.abs(x) - curve / 2)
          p.setXYZ(i, Math.sin(a) * (R + out), p.getY(i), Math.cos(a) * (R + out) - past)
        }
        g.computeVertexNormals()
        return g
      },
      wall = (from, to, low, top, out = 0) =>
        wrap(
          new THREE.PlaneGeometry(to - from, top - low, Math.ceil((to - from) / 0.25), 1).translate(
            (from + to) / 2,
            (low + top) / 2,
            0,
          ),
          out,
        ),
      blob = (w, n) => {
        const g = new THREE.CircleGeometry(w * 0.75, 14),
          p = g.attributes.position
        for (let i = 1; i < p.count; i++) {
          const k = 0.45 + rand(n * 31 + (i % 14)) * 0.55
          p.setXY(i, p.getX(i) * k * 1.5, p.getY(i) * k * 0.7)
        }
        return g
      },
      end = curve / 2 + back,
      gap = open * R,
      roof = new THREE.Shape()
    roof.absarc(0, 0, R + 0.28, Math.PI, 0, true)
    roof.lineTo(R + 0.28, back + 0.2)
    roof.lineTo(-R - 0.28, back + 0.2)
    const out = [
      [[0.27, 0.3, 0.24], wall(-end, end, -1, sill)],
      [COLOURS.old, wall(-end, -gap, sill, high)],
      [COLOURS.old, wall(gap, end, sill, high)],
      [COLOURS.old, wall(-gap, gap, head, high)],
      [COLOURS.old, box(R * 2, high + 1, 0.05, 0, -1, -back)],
      [
        [0.12, 0.118, 0.108],
        new THREE.ExtrudeGeometry(roof, { depth: 0.16, bevelEnabled: false, curveSegments: 20 })
          .rotateX(-Math.PI / 2)
          .rotateY(Math.PI)
          .scale(-1, 1, 1)
          .translate(0, high, 0),
      ],
      // Behind the opening: dark, with a floor.
      [COLOURS.dark, tube(R * 0.8, R * 0.8, head - sill, 0, sill, 0, 28)],
      [
        COLOURS.dark,
        new THREE.CircleGeometry(R, 24, 0, Math.PI)
          .rotateX(-Math.PI / 2)
          .rotateY(Math.PI)
          .translate(0, sill, 0),
      ],
      [COLOURS.dark, new THREE.CircleGeometry(R, 24, 0, Math.PI).rotateX(Math.PI / 2).translate(0, head, 0)],
      [COLOURS.dark, box(0.95, 2.05, 0.03, 0.4, 0, -back - 0.03)],
    ]
    for (let i = 0; i < 150; i++) {
      const hue = new THREE.Color().setHSL(rand(i + 7), 0.25 + rand(i + 9) * 0.45, 0.06 + rand(i + 3) ** 1.6 * 0.42),
        w = 0.35 + rand(i + 20) * 1.1,
        round = i % 3 === 0,
        g = round
          ? blob(w, i)
          : i % 3 === 1
            ? new THREE.PlaneGeometry(w * 1.7, w * 0.7, 5, 1)
            : new THREE.RingGeometry(w * 0.4, w * 0.55, 14, 1, rand(i) * 6, 2.5 + rand(i + 1) * 3.6)
      out.push([
        [hue.r, hue.g, hue.b],
        wrap(
          g
            .rotateZ((rand(i + 2) - 0.5) * 0.5)
            .translate((rand(i + 11) - 0.5) * (end * 2 - 1.6), 0.45 + rand(i + 60) ** 1.7 * 2.6, 0),
          0.004 + i * 0.0003,
        ),
      ])
    }
    return out
  },
  battery: () => [
    [COLOURS.old, new THREE.RingGeometry(4.6, 6.6, 40).rotateX(-Math.PI / 2).translate(0, 0.32, 0)],
    [COLOURS.old, tube(6.6, 6.7, 0.5, 0, -0.18, 0, 40)],
    [COLOURS.concrete.map(v => v * 0.8), tube(4.55, 4.55, 0.1, 0, 0.22, 0, 40)],
    [COLOURS.old, tube(1.3, 1.4, 0.5, 0, 0.2)],
  ],
  // The carriage in its glass room. The room itself is drawn with the glass.
  carriage: () => [
    [COLOURS.concrete, box(11.6, 0.16, 7.2)],
    [
      COLOURS.dark,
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
      [COLOURS.dark, new THREE.TorusGeometry(r, 0.035, 6, 28).translate(x, r + 0.18, z)],
      ...Array.from({ length: 6 }, (_, i) => [
        COLOURS.dark,
        between([x, r + 0.18, z], [x + Math.cos(i * 1.047) * r, r + 0.18 + Math.sin(i * 1.047) * r, z], 0.018),
      ]),
    ]),
    [COLOURS.dark, between([1.2, 0.7, 0.3], [3, 0.62, 0.3], 0.035)],
    [COLOURS.dark, between([1.2, 0.7, -0.3], [3, 0.62, -0.3], 0.035)],
  ],
  tank: () => [
    [COLOURS.steel, tube(1.1, 1.1, 5.5, 0, 0.2, 0, 28), 1],
    [COLOURS.steel, ball(1.1, 0, 5.7, 0, 1, 0.35, 1), 1],
  ],
  chimney: () => [[COLOURS.steel, tube(0.66, 0.7, 24, 0, 0, 0, 24), 1]],
  plinth: () => [
    [COLOURS.granite, box(1, 1, 0.4)],
    [COLOURS.bronze, box(0.7, 0.5, 0.03, 0, 0.35, 0.2), 1],
  ],
}
