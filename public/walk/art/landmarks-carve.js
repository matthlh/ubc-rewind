// Helpers for carved poles and posts. You model a figure flat, with x across and z towards the viewer, then wrap it round.
// Everything is low in triangles on purpose: a pole is looked at from the ground, a few metres away.
import * as THREE from 'three'
import { between, lathe } from './landmarks-kit.js'

// Paint and wood, as linear colour.
export const PAINT = {
  black: [0.022, 0.024, 0.028],
  red: [0.36, 0.028, 0.026],
  white: [0.7, 0.69, 0.64],
  green: [0.03, 0.12, 0.09],
  teal: [0.04, 0.32, 0.29],
  blue: [0.025, 0.05, 0.36],
  yellow: [0.7, 0.45, 0.06],
  gold: [0.75, 0.34, 0.04],
  copper: [0.42, 0.16, 0.075],
  brown: [0.17, 0.062, 0.042],
  fresh: [0.4, 0.23, 0.115], // cedar a few years old
  warm: [0.26, 0.14, 0.078], // cedar that has been outside for a while
  grey: [0.235, 0.205, 0.17], // cedar silvered by decades of rain
}

// The same paint after years of sun and rain.
const OLD = { black: [0.05, 0.053, 0.056], red: [0.2, 0.045, 0.036] }

// A rounded lump sticking out of the surface by d.
export const dome = (w, h, d, x, y, z = 0, n = 6, m = 3) =>
  new THREE.SphereGeometry(0.5, n, m, 0, Math.PI).scale(w, h, d * 2).translate(x, y, z)
// A painted oval lying on the surface.
export const oval = (w, h, x, y, z = 0.01, n = 10) => new THREE.CircleGeometry(0.5, n).scale(w, h, 1).translate(x, y, z)
// A squared-off cushion, the shape of most heads and bodies on a pole.
export const swell = (w, h, d) => (x, y) =>
  d * Math.sqrt(Math.max(0, 1 - ((2 * x) / w) ** 4) * Math.max(0, 1 - ((2 * y) / h) ** 4))
// `round` takes the corners off, from 0 to 1.
export const cushion = (w, h, d, x, y, z = 0, n = 8, m = 6, round = 0) => {
  const g = new THREE.PlaneGeometry(w, h, n, m),
    p = g.attributes.position,
    up = swell(w, h, d)
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i)
    p.setXYZ(i, u * Math.sqrt(1 - round * 2 * (v / h) ** 2), v * Math.sqrt(1 - round * 2 * (u / w) ** 2), up(u, v))
  }
  g.computeVertexNormals()
  return g.translate(x, y, z)
}
// A flat shape cut from board.
export const cut = (outline, deep, x = 0, y = 0, z = 0) =>
  new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(p => new THREE.Vector2(...p))), {
    depth: deep,
    bevelEnabled: false,
  }).translate(x, y, z)
// A crescent, for brows and lips. A negative h hangs it upside down.
export const arch = (w, h, thick, deep, x, y, z = 0, n = 6) => {
  const top = [],
    low = [],
    s = Math.sign(h)
  for (let i = 0; i <= n; i++) {
    const a = (Math.PI * i) / n,
      c = (-Math.cos(a) * w) / 2,
      e = Math.sin(a)
    top.push([c, h * e])
    if (i && i < n) low.unshift([c * 0.96, (h - s * thick) * e])
  }
  return cut(top.concat(low), deep, x, y, z)
}
// Lay pieces onto a cushion, so that brows and eyes follow the face.
export const drape = (pieces, up, cx, cy) => {
  for (const [, g] of pieces) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + up((p.getX(i) - cx) * 0.92, (p.getY(i) - cy) * 0.92))
    g.computeVertexNormals()
  }
  return pieces
}
// Wrap flat pieces round a trunk of radius r.
export const wrap = (pieces, r) => {
  for (const [, g] of pieces) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / r,
        d = r + p.getZ(i)
      p.setX(i, Math.sin(a) * d)
      p.setZ(i, Math.cos(a) * d)
    }
    g.computeVertexNormals()
  }
  return pieces
}
export const shift = (pieces, x, y, z = 0, turn = 0) => {
  for (const [, g] of pieces) g.rotateY(turn).translate(x, y, z)
  return pieces
}
export const both = f => [-1, 1].flatMap(f)
export const trunk = (colour, profile, n = 14) => [colour, lathe(profile, n)]

// A strip with a curved top and bottom edge, given as [x, top, bottom] from one side to the other. It has enough points
// along its length to follow a curved face, and an edge that runs back into the wood.
export const strip = (rows, deep, x = 0, y = 0, z = 0, step = 2) => {
  const line = rows[0][0] > rows.at(-1)[0] ? rows.toReversed() : rows,
    cols = []
  line.forEach((row, i) => {
    cols.push(row)
    const next = line[i + 1]
    for (let k = 1; next && k < step; k++) cols.push(row.map((v, j) => v + ((next[j] - v) * k) / step))
  })
  const at = [],
    face = []
  for (const [u, top, low] of cols) at.push(u, top, -0.03, u, top, deep, u, low, deep, u, low, -0.03)
  for (let i = 0; i < cols.length - 1; i++)
    for (let k = 0; k < 3; k++) {
      const p = i * 4 + k,
        q = p + 4
      face.push(p, p + 1, q, q, p + 1, q + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(face)
  g.computeVertexNormals()
  return g.translate(x, y, z)
}
// An eye with pointed corners.
export const lens = (w, h, deep, x, y, z = 0, tilt = 0) =>
  strip(
    [
      [-0.5, 0, -0.04],
      [-0.27, 0.36, -0.3],
      [0, 0.5, -0.44],
      [0.27, 0.36, -0.3],
      [0.5, 0, -0.04],
    ].map(([u, a, b]) => [u * w, a * h + tilt * u * w, b * h + tilt * u * w]),
    deep,
    x,
    y,
    z,
    1,
  )

// A big Haida head, as wide as the pole: broad brows that meet over the nose, eyes with pointed lids, wide nostrils and a
// long mouth. y is the chin. `beak` is how far a bill reaches out, `drop` how far it hooks down.
export function haidaHead(y, w, h, options = {}) {
  const wood = options.wood ?? PAINT.grey,
    paint = options.paint ?? (wood === PAINT.grey ? OLD : PAINT),
    d = options.deep ?? w * 0.15,
    cy = y + h / 2,
    up = swell(w, h, d),
    lip = options.lip ?? paint.red,
    long = 0.41,
    step = options.fine ? 2 : 1
  const face = [
    ...both(s => [
      [
        paint.black,
        strip(
          [
            [0.03, 0.79, 0.69],
            [0.13, 0.89, 0.755],
            [0.27, 0.95, 0.8],
            [0.4, 0.92, 0.775],
            [0.49, 0.83, 0.7],
          ].map(([u, t, b]) => [s * u * w, t * h, b * h]),
          0.03,
          0,
          y,
          0,
          step,
        ),
      ],
      [wood.map(v => v * 1.22), lens(w * 0.4, h * 0.22, 0.02, s * w * 0.255, y + h * 0.63, 0, -s * 0.12)],
      [paint.black, oval(w * 0.17, h * 0.165, s * w * 0.245, y + h * 0.64, 0.03)],
    ]),
  ]
  const across = (rows, k) => rows.map(([u, t, b]) => [u * k * w, t * h, b * h])
  // The mouth, with a dark line between the lips. A bird has its bill instead.
  if (!options.beak)
    face.push(
      [
        lip,
        strip(
          across(
            [
              [-1, 0.28, 0.2],
              [-0.7, 0.29, 0.13],
              [-0.3, 0.28, 0.1],
              [0.3, 0.28, 0.1],
              [0.7, 0.29, 0.13],
              [1, 0.28, 0.2],
            ],
            long,
          ),
          0.035,
          0,
          y,
          0,
          step,
        ),
      ],
      [
        options.teeth ? PAINT.white.map(v => v * 0.7) : paint.black,
        strip(
          across(
            [
              [-0.82, 0.225, 0.205],
              [-0.3, 0.22, 0.17],
              [0.3, 0.22, 0.17],
              [0.82, 0.225, 0.205],
            ],
            long,
          ),
          0.012,
          0,
          y,
          0.036,
          step,
        ),
      ],
    )
  if (!options.beak)
    face.push(
      [wood, dome(w * 0.22, h * 0.4, w * 0.07, 0, y + h * 0.5)],
      [wood, dome(w * 0.4, h * 0.15, w * 0.09, 0, y + h * 0.36, 0, 8, 3)],
      ...both(s => [[lip, oval(w * 0.1, h * 0.075, s * w * 0.095, y + h * 0.35, w * 0.094, 8)]]),
    )
  drape(face, up, 0, cy)
  if (options.beak)
    face.push(bill(y + h * 0.46, w * 0.27, h * 0.36, options.beak, options.drop ?? 0, options.bill ?? wood, d * 0.8))
  if (options.tongue)
    face.push([lip, cushion(w * 0.3, options.tongue, 0.05, 0, y + h * 0.17 - options.tongue / 2, d * 0.8, 4, 3)])
  return [[wood, cushion(w, h, d, 0, cy, 0, ...(options.fine ? [] : [6, 5]))], ...face]
}
// A bird's bill, thick at the face, reaching out by `long` and hooking down by `drop`.
export function bill(y, w, h, long, drop, colour, z = 0) {
  const g = new THREE.CylinderGeometry(0.14, 0.5, 1, 7, 3)
      .rotateX(Math.PI / 2)
      .scale(w, h, long)
      .translate(0, 0, long / 2),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, p.getZ(i) / long)
    p.setY(i, p.getY(i) - drop * t * t)
  }
  g.computeVertexNormals()
  return [colour, g.translate(0, y, z)]
}
// Folded arms or legs down both sides of a pole, with paws in the middle.
export const limbs = (y, w, h, wood, claw = null) =>
  both(s => [
    [wood, dome(w * 0.34, h, w * 0.14, s * w * 0.36, y + h / 2)],
    [wood, dome(w * 0.24, h * 0.24, w * 0.17, s * w * 0.2, y + h * 0.18, 0, 6, 3)],
    ...(claw
      ? [-1, 0, 1].map(i => [
          claw,
          dome(w * 0.045, h * 0.1, 0.04, s * w * 0.2 + i * w * 0.065, y + h * 0.09, w * 0.15, 4, 2),
        ])
      : []),
  ])
// A small creature or person tucked between bigger ones: a head, shoulders and folded arms.
export const small = (y, w, h, options = {}) => {
  const wood = options.wood ?? PAINT.grey,
    paint = wood === PAINT.grey ? OLD : PAINT,
    fy = options.flip ? y : y + h * 0.44,
    fh = h * 0.56,
    by = options.flip ? y + fh + h * 0.2 : y + h * 0.24
  return [
    [wood, cushion(w * 1.05, h * 0.5, w * 0.16, 0, by, 0, 5, 3)],
    ...both(s => [[wood, dome(w * 0.26, h * 0.4, w * 0.24, s * w * 0.36, by, 0, 5, 3)]]),
    [wood, cushion(w, fh, w * 0.26, 0, fy + fh / 2, 0, 6, 4)],
    ...drape(
      [
        ...both(s => [
          [
            paint.black,
            strip(
              [
                [0.04, 0.78, 0.7],
                [0.25, 0.9, 0.78],
                [0.45, 0.8, 0.7],
              ].map(([u, t, b]) => [s * u * w, t * fh, b * fh]),
              0.015,
              0,
              fy,
              0,
              1,
            ),
          ],
          [paint.black, oval(w * 0.18, fh * 0.15, s * w * 0.22, fy + fh * 0.62, 0.012, 8)],
        ]),
        [wood, dome(w * 0.24, fh * 0.3, w * 0.08, 0, fy + fh * 0.48, 0, 5, 3)],
        [
          paint.red,
          strip(
            [
              [-0.34, 0.25, 0.18],
              [0, 0.26, 0.13],
              [0.34, 0.25, 0.18],
            ].map(([u, t, b]) => [u * w, t * fh, b * fh]),
            0.02,
            0,
            fy,
          ),
        ],
      ],
      swell(w, fh, w * 0.26),
      0,
      fy + fh / 2,
    ),
  ]
}
// A seated watchman in a tall ringed hat.
export const watchman = (y, w, h, wood) => [
  ...small(y, w, h * 0.64, { wood }),
  [
    wood,
    lathe(
      [
        [w * 0.5, 0],
        [w * 0.3, h * 0.07],
        [w * 0.27, h * 0.2],
        [w * 0.3, h * 0.21],
        [w * 0.24, h * 0.36],
        [0, h * 0.37],
      ],
      9,
    ).translate(0, y + h * 0.63, w * 0.02),
  ],
]

// A rounded shoulder at the top of an arm.
export const round = (at, r, wood) => [wood, new THREE.SphereGeometry(r, 7, 5).translate(...at)]

// A Musqueam standing figure: smooth, simply cut, feet together or slightly apart, arms close to the body.
export function standing({ foot, crotch, shoulder, chin, crown, w, wood, legs = 0.24, arms = 'down', feet = true }) {
  const depth = w * 0.42,
    r = w * 0.46
  const out = [
    ...both(s => [
      [
        wood,
        new THREE.CylinderGeometry(w * 0.25, w * 0.17, crotch - foot, 9)
          .scale(1, 1, 1.05)
          .translate(s * w * legs, (crotch + foot) / 2, 0),
      ],
      ...(feet
        ? [[wood, dome(w * 0.34, (crotch - foot) * 0.16, w * 0.42, s * w * legs, foot + 0.04, 0.02, 6, 4)]]
        : []),
    ]),
    [
      wood,
      lathe(
        [
          [r * 0.96, 0],
          [r, 0.08],
          [r * 0.86, 0.45],
          [r * 0.98, 0.8],
          [r * 0.9, 0.93],
          [r * 0.4, 1],
        ].map(([a, b]) => [a, b * (shoulder - crotch)]),
        12,
      )
        .scale(1, 1, depth / r)
        .translate(0, crotch, 0),
    ],
    [
      wood,
      new THREE.CylinderGeometry(w * 0.27, w * 0.27, Math.max(0.05, chin - shoulder + 0.1), 9).translate(
        0,
        (chin + shoulder) / 2,
        0,
      ),
    ],
    // The hair or hood goes round the face in one smooth ring.
    [
      wood,
      new THREE.SphereGeometry(0.5, 12, 8)
        .scale(w * 0.86, (crown - chin) * 1.12, w * 0.86)
        .translate(0, (chin + crown) / 2, 0),
    ],
  ]
  if (arms === 'down')
    out.push(
      ...both(s => {
        const a = [s * w * 0.45, shoulder - 0.13, 0],
          b = [s * w * 0.49, crotch + (shoulder - crotch) * 0.18, 0.05]
        return [
          round(a, w * 0.135, wood),
          [wood, between(a, b, w * 0.13, w * 0.09, 7)],
          [wood, dome(w * 0.2, w * 0.28, w * 0.13, b[0], b[1], b[2], 6, 4)],
        ]
      }),
    )
  return out
}
// A calm, plain face: one brow line, closed-shaped eyes, a straight nose and a small mouth.
export function plainFace(chin, crown, w, z, wood, paint = {}) {
  const h = crown - chin,
    cy = chin + h * 0.48,
    dark = wood.map(v => v * 0.35),
    up = swell(w, h * 0.9, w * 0.2)
  return shift(
    [
      [paint.skin ?? wood.map(v => v * 1.12), cushion(w, h * 0.96, w * 0.2, 0, cy, 0, 6, 6, 0.75)],
      ...drape(
        [
          ...both(s => [
            [
              paint.brow ?? dark,
              strip(
                [
                  [0.05, 0.66, 0.6],
                  [0.24, 0.72, 0.655],
                  [0.45, 0.65, 0.61],
                ].map(([u, t, b]) => [s * u * w, t * h, b * h]),
                0.012,
                0,
                chin,
                0,
                1,
              ),
            ],
            [paint.eye ?? dark, oval(w * 0.25, h * 0.075, s * w * 0.23, chin + h * 0.565, 0.012, 8)],
          ]),
          [paint.skin ?? wood, dome(w * 0.2, h * 0.32, w * 0.14, 0, chin + h * 0.48, 0, 5, 3)],
          [paint.lip ?? dark, dome(w * 0.44, h * 0.08, 0.03, 0, chin + h * 0.24, 0, 6, 2)],
        ],
        up,
        0,
        cy,
      ),
    ],
    0,
    0,
    z,
  )
}
