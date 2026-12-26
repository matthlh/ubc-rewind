// The things people meet up at: sculptures, cairns, fountains, bells and gates, plus skybridges, bus shelters and masts.
// Positions are OpenStreetMap's. Sizes marked "real" are the ones the Belkin gallery publishes; the rest are judged by eye.
// Artworks here are plain stand-ins, not copies. Poles and house posts are plain cedar on purpose: their carvings belong to
// the artists and families who made them, so go and see the real ones.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2,
  rand = n => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
    return s - Math.floor(s)
  }
const C = {
  rust: [0.17, 0.068, 0.034],
  concrete: [0.42, 0.41, 0.38],
  old: [0.3, 0.29, 0.265],
  bronze: [0.16, 0.115, 0.06],
  green: [0.13, 0.21, 0.17],
  granite: [0.4, 0.39, 0.38],
  marble: [0.78, 0.77, 0.74],
  white: [0.76, 0.75, 0.72],
  cedar: [0.24, 0.13, 0.068],
  wood: [0.2, 0.12, 0.065],
  yellow: [0.72, 0.42, 0.025],
  steel: [0.55, 0.57, 0.58],
  dark: [0.035, 0.037, 0.04],
  shingle: [0.1, 0.075, 0.055],
  paint: [0.62, 0.63, 0.62],
  red: [0.4, 0.045, 0.035],
  brick: [0.3, 0.14, 0.09],
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
const tube = (top, low, h, x = 0, y = 0, z = 0, n = 16) =>
  new THREE.CylinderGeometry(top, low, h, n).translate(x, y + h / 2, z)
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) =>
  new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z)
const lathe = (profile, n = 24) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  )
const between = (a, b, r, r2 = r, n = 8) => {
  const p = new THREE.Vector3(...a),
    q = new THREE.Vector3(...b)
  return new THREE.CylinderGeometry(r2, r, p.distanceTo(q), n)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()),
    )
    .translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
const sweep = (points, r, n = 40, round = 10, closed = false) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map(p => new THREE.Vector3(...p)),
      closed,
    ),
    n,
    r,
    round,
    closed,
  )
// A slab with a drawn outline, standing up.
const slab = (outline, deep) => {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p)))
  return new THREE.ExtrudeGeometry(s, {
    depth: deep,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
  }).translate(0, 0, -deep / 2)
}
const twist = (g, amount, h) => {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const a = (amount * p.getY(i)) / h,
      x = p.getX(i),
      z = p.getZ(i)
    p.setX(i, x * Math.cos(a) - z * Math.sin(a))
    p.setZ(i, x * Math.sin(a) + z * Math.cos(a))
  }
  g.computeVertexNormals()
  return g
}
const bell = (r, y, x = 0, z = 0) =>
  lathe(
    [
      [r, 0],
      [r * 0.96, r * 0.12],
      [r * 0.8, r * 0.5],
      [r * 0.72, r * 1.1],
      [r * 0.62, r * 1.45],
      [r * 0.3, r * 1.62],
      [0, r * 1.66],
    ],
    28,
  ).translate(x, y, z)

// [colour, geometry, shiny?] pieces, sitting on y = 0. Lengths in metres.
const pole = h => () => [
  [C.cedar, tube(0.34, 0.42, h, 0, 0, 0, 20)],
  [C.concrete, tube(0.75, 0.8, 0.18)],
]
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
const MODELS = {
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
        new THREE.DodecahedronGeometry(s)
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

// name, credit, model, x, z, how far it turns, solid radius
export const PLACES = [
  ['Tuning Fork', 'Gerhard Class, 1968', 'fork', -281.8, -182, 0.49, 1.1],
  ['Three Forms', 'Robert Clothier, 1956', 'forms', -246.5, -269.8, 0.4, 0.7],
  ['Transcendence', 'Jack Harman, 1961', 'risers', -362.5, -325.1, 0, 0.6],
  ['Wood for the People', 'Myfanwy MacLeod, 2002', 'woodpile', -257.9, -308.4, -0.49, 1.6],
  ['Classical Toy Boat', 'Glenn Lewis, 1987', 'boat', -346.2, -395.9, 0.6, 0.7],
  ['Millennial Time Machine', 'Rodney Graham, 2003', 'carriage', -145.9, -223, 2.36, 0],
  ['Cumbria', 'Robert Murray, 1967', 'plates', -200.2, 172.1, 0.49, 0],
  ['Man About to Plant Alfalfa', 'George Norris, 1967', 'planter', 133.3, 488.6, 1, 0.5],
  ['Mother and Child', 'George Norris, 1955', 'mother', 402.9, 170.3, 0, 0.7],
  ['Great Trek Cairn', 'Built by students, 1922', 'cairn', -77.7, -25.9, 0.49, 1.5],
  ['Pacific Bell', 'At the Asian Centre', 'belltower', -435.9, -160.9, 0.49, 0],
  ['C.K. Choi Memorial Bell', '', 'bellframe', -373.8, -146.8, 0.49, 0.9],
  ['Rabindranath Tagore', '', 'bust', -402.7, -148.1, 0, 0.45],
  ['Goddess of Democracy', 'Unveiled in 1991', 'goddess', 81.9, -275, 0, 0.8],
  ['Sopron Gate', 'A gift for the foresters who came from Hungary', 'gate', 293.4, 619.5, -0.26, 0],
  ['Giant Checkerboard', '', 'checkers', 368.4, 707.8, 0.25, 0],
  ['Anchor', 'Christel Fuoss-Moore', 'anchor', 1368.2, -1511.2, 0, 1],
  ['Searchlight tower', 'Built for the Second World War', 'searchlight', -659.4, -604.2, 0.3, 3.1],
  ['Searchlight tower', 'Built for the Second World War', 'searchlight', -297.2, -917.7, 0.1, 3.1],
  ['Point Grey Battery', 'Gun position, Second World War', 'battery', -555, -387.4, 0, 0],
  ['Point Grey Battery', 'Gun position, Second World War', 'battery', -510.2, -508.6, 0, 0],
  ['Class of 2002', '', 'plinth', -137.2, -547.2, 0.49, 0.6],
  ['H.R. MacMillan', '', 'plinth', 306.9, 632.5, 0.49, 0.6],
  ['', '', 'tank', 0.9, -54.3, 0, 1.2],
  ['', '', 'chimney', 535.1, 441.3, 0, 0.8],
  ['', '', 'chimney', 536.1, 443.3, 0, 0.8],
  ['', '', 'chimney', 537.2, 445.3, 0, 0.8],
  // Plain cedar, in the right place, with the right name.
  ['Reconciliation Pole', 'James Hart, 7idansuu (Edenshaw), 2017', pole(16.8), null, 262.2, 604.6, 0.6],
  ['Musqueam Post', 'Brent Sparrow Jr.', pole(9), null, 100, 13.5, 0.6],
  ['Victory Through Honour', 'Ellen Neel, 1948. This one is from 2004', pole(5.15), null, -8.3, -334.3, 0.6],
  ['House Post of qiyǝplenǝxʷ', '2012', pole(3.6), null, -91.5, -535.1, 0.6],
  ['House Post of c̓səmlenəxʷ', '1974', pole(3.6), null, 7.3, 870.3, 0.6],
  ...[
    [-521.2, -369.5],
    [-606.2, -410.8],
    [-614, -392.7],
    [-590.2, -403.1],
    [-582, -401.6],
    [-582.5, -446.7],
  ].map(([x, z]) => ['Pole at the Museum of Anthropology', '', pole(9), null, x, z, 0.6]),
].map(([name, by, model, ...r]) =>
  r[0] === null
    ? { name, by, model, x: r[1], z: r[2], turn: 0, solid: r[3] }
    : { name, by, model: MODELS[model], kind: model, x: r[0], z: r[1], turn: r[2], solid: r[3] },
)
// Not models of their own, but worth a name when you stand by them. The cairn is in gags.js, where you can repaint it.
const NAMED = [
  { name: 'The Shadow', by: 'Esther Shalev-Gerz, 2018', x: 127, z: -97, near: 22 },
  { name: 'Martha Piper Fountain', by: '', x: -21.6, z: 78.3, near: 13 },
  { name: 'Frank E. Buck Fountain', by: '', x: -67, z: -195.1, near: 10 },
  { name: 'Engineers’ Cairn', by: 'The big red E', x: 132.2, z: 364.9, near: 10 },
]

export function raiseLandmarks({ scene, land, walls, extras, uniforms, phone }) {
  const heaps = { matte: [], metal: [], glass: [] },
    solid = []
  const add = (heap, g, colour) => {
    const p = g.index ? g.toNonIndexed() : g
    p.deleteAttribute('uv')
    const n = p.attributes.position.count,
      c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.set(colour, i * 3)
    p.setAttribute('color', new THREE.BufferAttribute(c, 3))
    heaps[heap].push(p)
  }
  const lowest = (x, z, r) =>
    Math.min(land.at(x, z), land.at(x + r, z), land.at(x - r, z), land.at(x, z + r), land.at(x, z - r))
  for (const p of PLACES) {
    const m = new THREE.Matrix4()
      .makeRotationY(p.turn)
      .setPosition(p.x, p.kind === 'carriage' ? land.at(p.x, p.z) : lowest(p.x, p.z, 0.6) - 0.03, p.z)
    for (const [colour, g, shiny] of p.model()) add(shiny ? 'metal' : 'matte', g.applyMatrix4(m), colour)
    if (p.solid) walls.block(p.x, p.z, p.solid)
    const post = (x, z, r) => {
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(m)
      walls.block(v.x, v.z, r)
    }
    if (p.kind === 'belltower') for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) post(x, z, 0.3)
    if (p.kind === 'gate') for (const x of [-3, -2.5, -2, -1.5, -1.15, 1.15, 1.5, 2, 2.5, 3]) post(x, 0, 0.25)
    if (p.kind === 'plates') for (let x = -4.5; x <= 4.5; x += 0.7) post(x, 0.4, 0.6)
    if (p.kind === 'carriage') {
      for (const [w, d, x, z] of [
        [11.4, 0.04, 0, 3.5],
        [11.4, 0.04, 0, -3.5],
        [0.04, 7, 5.7, 0],
        [0.04, 7, -5.7, 0],
      ])
        add('glass', box(w, 3.4, d, x, 0.16, z).applyMatrix4(m), [0.5, 0.6, 0.6])
      add('matte', box(12, 0.28, 7.6, 0, 3.56).applyMatrix4(m), C.concrete)
      for (let i = 0; i <= 14; i++) for (const s of [-1, 1]) post(-5.7 + i * 0.814, s * 3.5, 0.42)
      for (let i = 1; i < 9; i++) for (const s of [-1, 1]) post(s * 5.7, -3.5 + i * 0.78, 0.4)
    }
  }

  /* ---- skybridges, canopies ---- */
  const upright = (flat, low, high, heap, colour, grow = 0) => {
    const ring = []
    for (let i = 0; i < flat.length; i += 2) ring.push(new THREE.Vector2(flat[i], -flat[i + 1]))
    add(
      heap,
      new THREE.ExtrudeGeometry(new THREE.Shape(ring), { depth: high - low, bevelEnabled: false })
        .rotateX(-Math.PI / 2)
        .translate(0, low, 0),
      colour,
    )
    return grow
  }
  const bigger = (flat, k) => {
    let x = 0,
      z = 0
    const n = flat.length / 2
    for (let i = 0; i < n; i++) {
      x += flat[i * 2] / n
      z += flat[i * 2 + 1] / n
    }
    return flat.map((v, i) => (i % 2 ? z + (v - z) * k : x + (v - x) * k))
  }
  for (const [low, high, flat] of extras?.bridges ?? []) {
    upright(flat, low, low + 0.45, 'matte', C.paint)
    upright(flat, high - 0.4, high, 'matte', C.paint)
    upright(bigger(flat, 0.985), low + 0.45, high - 0.4, 'glass', [0.16, 0.2, 0.22])
  }
  for (const [top, post, solar, flat] of extras?.roofs ?? []) {
    upright(flat, top - 0.22, top, 'matte', solar ? [0.02, 0.03, 0.07] : C.paint)
    const pts = []
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]])
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length,
      cz = pts.reduce((s, p) => s + p[1], 0) / pts.length,
      put = new Set()
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length],
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7))
      for (let k = 0; k < n; k++) {
        let x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[1] + ((b[1] - a[1]) * k) / n
        const d = Math.hypot(cx - x, cz - z) || 1
        x += ((cx - x) / d) * 0.5
        z += ((cz - z) / d) * 0.5
        const key = `${Math.round(x / 3)},${Math.round(z / 3)}`
        if (put.has(key)) continue
        put.add(key)
        const foot = solar ? top - post : land.at(x, z)
        if (top - foot < 0.5) continue
        add('metal', tube(0.09, 0.09, top - 0.2 - foot, x, foot, z, 8), C.steel)
        if (!solar) walls.block(x, z, 0.15)
      }
    })
  }

  /* ---- floodlights and radio masts ---- */
  const lamps = []
  for (const [x, z, h, kind, lift, facing] of extras?.masts ?? []) {
    const y = land.at(x, z) + lift,
      m = new THREE.Matrix4().makeRotationY(facing).setPosition(x, y, z),
      put = (g, c, heap = 'metal') => add(heap, g.applyMatrix4(m), c)
    if (kind) {
      put(tube(0.09, 0.26, h, 0, 0, 0, 8), C.steel)
      for (const k of [0.72, 0.86])
        if (h > 10)
          for (let i = 0; i < 3; i++)
            put(
              box(0.28, 1.6, 0.16, Math.sin(i * 2.09) * 0.75, h * k, Math.cos(i * 2.09) * 0.75).applyMatrix4(
                new THREE.Matrix4(),
              ),
              C.paint,
            )
    } else {
      put(tube(0.1, 0.19, h, 0, 0, 0, 8), C.steel)
      put(box(2.6, 0.1, 0.1, 0, h - 0.3, 0), C.steel)
      for (const u of [-1.05, -0.35, 0.35, 1.05]) {
        put(box(0.5, 0.42, 0.3, u, h - 0.25, 0.12), C.dark)
        lamps.push(
          new THREE.PlaneGeometry(0.42, 0.34)
            .rotateX(0.35)
            .translate(u, h - 0.06, 0.29)
            .applyMatrix4(m),
        )
      }
    }
    if (!lift) walls.block(x, z, 0.3)
  }

  /* ---- fountains ---- */
  const drops = []
  for (const [x, z, r, pool] of extras?.fountains ?? []) {
    const y = lowest(x, z, Math.min(r, 3)),
      jets = pool || r > 4 ? 5 : 1,
      high = Math.min(4, 1.1 + r * 0.33)
    if (r < 4 && !pool) {
      add('matte', new THREE.RingGeometry(r * 0.86, r, 32).rotateX(-Math.PI / 2).translate(x, y + 0.45, z), C.concrete)
      add('matte', tube(r, r, 0.5, x, y - 0.05, z, 32), C.concrete)
      add('metal', tube(r * 0.87, r * 0.87, 0.02, x, y + 0.4, z, 32), [0.05, 0.09, 0.1])
      add('matte', new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.1, 32, 1, true).translate(x, y + 0.42, z), C.old)
      walls.block(x, z, r)
    }
    for (let j = 0; j < jets; j++) {
      const a = (j / 4) * TAU,
        d = j ? r * 0.45 : 0
      for (let i = 0; i < (phone ? 60 : 170); i++)
        drops.push(
          x + Math.sin(a) * d,
          y + 0.35,
          z + Math.cos(a) * d,
          high * (j ? 0.55 : 1) * (0.8 + rand(i + j * 7) * 0.25),
          rand(i * 3 + j),
          rand(i * 5 + 11 + j) * TAU,
        )
    }
  }
  if (drops.length) {
    const n = drops.length / 6,
      at = new Float32Array(n * 3),
      more = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      at.set(drops.slice(i * 6, i * 6 + 3), i * 3)
      more.set(drops.slice(i * 6 + 3, i * 6 + 6), i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setAttribute('more', new THREE.BufferAttribute(more, 3))
    const spray = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: uniforms.uTime },
        vertexShader:
          'attribute vec3 more; uniform float uTime; varying float a; void main(){ float up = sqrt(19.6 * more.x), life = up / 4.9, t = fract(uTime / life + more.y) * life; vec3 p = position; p.y += up * t - 4.9 * t * t; p.xz += vec2(sin(more.z), cos(more.z)) * t * (.1 + .2 * fract(more.y * 7.3)); vec4 v = modelViewMatrix * vec4(p, 1.); a = .55 * smoothstep(0., .1, t) * (1. - smoothstep(140., 220., -v.z)); gl_PointSize = clamp(34. / -v.z, 1., 7.) * (.7 + t); gl_Position = projectionMatrix * v; }',
        fragmentShader:
          'varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(.86, .92, .95, a * (1. - d * d)); }',
      }),
    )
    spray.frustumCulled = false
    spray.name = 'spray'
    scene.add(spray)
  }

  const LOOK = {
    matte: { roughness: 0.85 },
    metal: { roughness: 0.42, metalness: 0.55 },
    glass: {
      roughness: 0.08,
      metalness: 0.3,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    },
  }
  for (const [k, list] of Object.entries(heaps))
    if (list.length) {
      const m = new THREE.Mesh(
        mergeGeometries(list),
        worn(new THREE.MeshStandardMaterial({ vertexColors: true, ...LOOK[k] }), k === 'glass'),
      )
      m.name = `landmarks ${k}`
      m.receiveShadow = true
      m.castShadow = k !== 'glass'
      scene.add(m)
      if (k !== 'glass') {
        m.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          side: THREE.DoubleSide,
        })
        solid.push(m)
      }
    }
  if (lamps.length)
    scene.add(
      new THREE.Mesh(
        mergeGeometries(lamps),
        new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.2, metalness: 0.4 }),
      ),
    )
  shadow(scene, land)
  const all = [...PLACES.filter(p => p.name), ...NAMED]
  return {
    solid,
    near(x, z) {
      let best = null,
        far = Infinity
      for (const p of all) {
        const d = Math.hypot(p.x - x, p.z - z) - (p.near ?? 9)
        if (d < 0 && d < far) {
          far = d
          best = p
        }
      }
      return best
    },
  }
}

// Stains, streaks and grain, so stone and steel do not look like plastic.
function worn(m, clean) {
  if (clean) return m
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vG; float h3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + 1.), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      { vec3 q = mod(vG, 512.); float fade = clamp(1.3 - length(vViewPosition) * .03, 0., 1.);
        float k = .7 + .3 * n3(q * 1.3) + .22 * n3(q * vec3(5., .7, 5.)) - .12 + fade * (.34 * (n3(q * 26.) - .5) + .2 * (n3(q * 80.) - .5)); diffuseColor.rgb *= diffuseColor.rgb * .18 + k * .74; }`,
      )
  }
  return m
}

// The Shadow: a fir's silhouette in darker paving, 100 m long and 25 wide (real), lying across the plaza by the Nest.
function shadow(scene, land) {
  const base = [149.2, -52.6],
    tip = [104.6, -142.1],
    L = Math.hypot(tip[0] - base[0], tip[1] - base[1]),
    ux = (tip[0] - base[0]) / L,
    uz = (tip[1] - base[1]) / L,
    position = [],
    color = [],
    cell = 0.5
  const limbs = Array.from({ length: 46 }, (_, i) => ({
    t: 0.27 + (i / 46) * 0.73 + rand(i) * 0.012,
    side: i % 2 ? 1 : -1,
    long: (0.35 + rand(i + 9) * 0.65) * 12.5 * Math.pow(1 - i / 47, 0.6),
    rise: 0.12 + rand(i + 30) * 0.3,
    wide: 0.5 + rand(i + 50) * 1.1,
  }))
  for (let a = 0; a < L; a += cell)
    for (let b = -12.8; b < 12.8; b += cell) {
      const t = a / L,
        side = Math.abs(b)
      let dark = side < 1.55 * (1 - t) + 0.25 ? 1 : 0
      if (!dark)
        for (const q of limbs) {
          const u = b * q.side
          if (u < 0 || u > q.long) continue
          const d = Math.abs(a - (q.t * L + u * q.rise * (u / q.long - 0.4)))
          if (d < q.wide * (1.1 - u / q.long) + rand(Math.floor(a / cell) * 71 + Math.floor(b / cell)) * 0.9) {
            dark = 0.85
            break
          }
        }
      if (!dark) continue
      const v = 0.045 + rand(Math.round(a * 7 + b * 131)) * 0.05,
        w = (p, q) => {
          const x = base[0] + ux * p - uz * q,
            z = base[1] + uz * p + ux * q
          return [x, land.at(x, z) + 0.035, z]
        }
      for (const c of [
        w(a, b),
        w(a, b + cell),
        w(a + cell, b + cell),
        w(a, b),
        w(a + cell, b + cell),
        w(a + cell, b),
      ]) {
        position.push(...c)
        color.push(v, v * 1.02, v * 1.1)
      }
    }
  const g = new THREE.BufferGeometry(),
    up = new Float32Array(position.length)
  for (let i = 1; i < up.length; i += 3) up[i] = 1
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -10,
    }),
  )
  Object.assign(m, { receiveShadow: true, renderOrder: -3.5 })
  scene.add(m)
}
