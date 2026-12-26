// The bike, the shared scooter and the longboard, built from tubes, rings and lofts.
// Each faces -z, stands on y = 0 and has the rider's feet or hips over the origin, to fit the poses in people.js.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { KINDS } from './rides-logic.js'

/* ---------- Finishes: colour, roughness, metalness, and whether it takes the frame colour ---------- */
const PAINT = [0xffffff, 0.32, 0.15, 1],
  CHROME = [0xc9ced1, 0.22, 0.95, 0],
  STEEL = [0x9ba1a5, 0.38, 0.85, 0],
  BLACK = [0x17191b, 0.5, 0.25, 0],
  RUBBER = [0x1a1a1b, 0.92, 0, 0],
  LEATHER = [0x3a2417, 0.62, 0, 0],
  GRIP = [0x4a3021, 0.8, 0, 0]
const LAMP = [0xf5f2e6, 0.12, 0.1, 0],
  RED = [0xa3110f, 0.25, 0.1, 0],
  WICKER = [0x2a2c2e, 0.55, 0.4, 0],
  CREAM = [0xe9e2d2, 0.4, 0.05, 0],
  PLUM = [0x4b2a63, 0.38, 0.1, 0],
  CORAL = [0xf0705a, 0.4, 0.05, 0],
  GRIT = [0x202122, 0.98, 0, 0],
  AMBER = [0xe58a1c, 0.35, 0.05, 0]

const v3 = (x, y, z) => new THREE.Vector3(x, y, z),
  UP = v3(0, 1, 0),
  X = v3(1, 0, 0)
function finish(g, [colour, rough, metal, paint]) {
  const n = g.attributes.position.count,
    c = new THREE.Color(colour),
    color = new Float32Array(n * 3),
    look = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    color[i * 3] = c.r
    color[i * 3 + 1] = c.g
    color[i * 3 + 2] = c.b
    look[i * 3] = rough
    look[i * 3 + 1] = metal
    look[i * 3 + 2] = paint
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 3))
  g.deleteAttribute('uv')
  if (!g.index) g.setIndex([...Array(n).keys()])
  return g
}
const join = list => mergeGeometries(list)
const rod = (a, b, r, f, sides = 8, r2 = r) => {
  const A = v3(...a),
    B = v3(...b),
    d = B.clone().sub(A),
    len = d.length()
  return finish(
    new THREE.CylinderGeometry(r2, r, len, sides, 1, r < 0.008 || sides < 5)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()))
      .translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2),
    f,
  )
}
const both = make => [make(-1), make(1)]
const hose = (points, r, f, steps = 16, sides = 6) =>
  finish(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        points.map(p => v3(...p)),
        false,
        'centripetal',
      ),
      steps,
      r,
      sides,
    ),
    f,
  )
const box = (w, h, d, x, y, z, f, tilt = 0) =>
  finish(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), f)
const ball = (r, x, y, z, f, sx = 1, sy = 1, sz = 1, n = 12) =>
  finish(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(sx, sy, sz).translate(x, y, z), f)
const ring = (r, tube, f, sides, round) =>
  finish(new THREE.TorusGeometry(r, tube, sides, round).rotateY(Math.PI / 2), f)
// An axle or disc lying across the way you ride.
const drum = (r, wide, x, y, z, f, sides = 14) =>
  finish(new THREE.CylinderGeometry(r, r, wide, sides).rotateZ(Math.PI / 2).translate(x, y, z), f)

// Skin over a row of rings. Each ring is a list of [x, y, z] with the same count.
function skin(rings, f, caps = true) {
  const n = rings[0].length,
    p = rings.flat(2),
    index = []
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n)
      index.push(a, a + n, b, b, a + n, b + n)
    }
  if (caps)
    for (const [i, turn] of [
      [0, 1],
      [rings.length - 1, 0],
    ])
      for (let j = 1; j + 1 < n; j++) index.push(i * n, i * n + j + (turn ? 0 : 1), i * n + j + (turn ? 1 : 0))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return finish(g, f)
}
// A mudguard: a thin curved strip that follows the wheel from one angle to another. Angle 0 is up, going forward.
function guard(r, wide, from, to, y, z, f, steps) {
  const rings = []
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps,
      at = (x, k) => [x, y + Math.cos(a) * (r + k), z - Math.sin(a) * (r + k)],
      h = wide / 2
    rings.push([
      at(-h, -0.012),
      at(-h * 0.55, 0),
      at(h * 0.55, 0),
      at(h, -0.012),
      at(h * 0.5, -0.003),
      at(-h * 0.5, -0.003),
    ])
  }
  return skin(rings, f)
}

function wheel(r, fine) {
  const out = [
    ring(r - 0.0175, 0.0175, RUBBER, fine ? 8 : 4, fine ? 40 : 15),
    drum(0.017, 0.07, 0, 0, 0, STEEL, fine ? 12 : 4),
  ]
  if (fine)
    out.push(
      ring(r - 0.036, 0.0085, CHROME, 5, 40),
      drum(0.006, 0.13, 0, 0, 0, STEEL, 6),
      ...both(s => drum(0.027, 0.004, s * 0.028, 0, 0, STEEL, 16)),
    )
  const n = fine ? 32 : 8
  for (let i = 0; i < n; i++) {
    // Real spokes leave the hub at a slant and cross each other.
    const a = (i / n) * Math.PI * 2,
      side = i % 2 ? 1 : -1,
      b = a + (i % 4 < 2 ? 0.95 : -0.95),
      h = 0.025,
      o = r - 0.04
    out.push(
      rod(
        [side * 0.028, Math.cos(b) * h, Math.sin(b) * h],
        [side * 0.003, Math.cos(a) * o, Math.sin(a) * o],
        fine ? 0.0011 : 0.0016,
        CHROME,
        3,
      ),
    )
  }
  if (fine)
    out.push(
      rod([0, -(r - 0.045), 0], [0, -(r - 0.085), 0], 0.003, BLACK, 5),
      box(0.012, 0.035, 0.02, 0.012, r * 0.55, 0, AMBER),
    )
  return join(out)
}

/* ---------- City bike ---------- */
const BIKE = KINDS.bike,
  HUB = BIKE.wheel,
  PEDAL = [0, 0.3, -0.2]
// The steering line leans back 20 degrees. t metres up it from hub height.
const AXIS = v3(0, 0.94, 0.342).normalize(),
  onAxis = y => [0, y, -0.727 + (y - 0.34) * 0.364]
function bikeParts(fine) {
  const s = fine ? 14 : 4,
    [hx, hy, hz] = onAxis(0.8)
  const frame = [
    rod(onAxis(0.715), onAxis(0.885), 0.0195, PAINT, s),
    rod(onAxis(0.745), PEDAL, 0.0165, PAINT, s),
    rod(onAxis(0.855), [0, 0.8, -0.028], 0.0145, PAINT, s),
    rod([0, 0.28, -0.2069], [0, 0.815, -0.0229], 0.0155, PAINT, s),
    rod([0, 0.8, -0.028], [0, 0.915, 0.0045], 0.0125, CHROME, s),
    ...both(i => rod([i * 0.03, 0.3, -0.19], [i * 0.062, 0.34, 0.3], 0.0085, PAINT, fine ? 8 : 4)),
    ...both(i => rod([i * 0.014, 0.785, -0.03], [i * 0.062, 0.34, 0.3], 0.0075, PAINT, fine ? 8 : 4)),
    guard(0.366, 0.054, -2.05, 0.95, HUB, 0.3, PAINT, fine ? 28 : 6),
    drum(0.022, 0.075, ...PEDAL, STEEL, s),
    drum(0.034, 0.018, 0.05, HUB, 0.3, STEEL, fine ? 18 : 6),
    // Saddle: a narrow nose opening to a broad back.
    skin(
      [
        [-0.165, 0.012, 0.012, 0.938],
        [-0.15, 0.024, 0.022, 0.94],
        [-0.08, 0.032, 0.028, 0.938],
        [-0.01, 0.055, 0.032, 0.937],
        [0.05, 0.088, 0.036, 0.941],
        [0.1, 0.092, 0.034, 0.948],
        [0.128, 0.066, 0.022, 0.95],
        [0.136, 0.02, 0.008, 0.945],
      ].map(([z, w, h, y]) =>
        Array.from({ length: fine ? 16 : 6 }, (_, i, l = fine ? 16 : 6) => {
          const a = (i / l) * Math.PI * 2,
            c = Math.cos(a),
            e = Math.sin(a)
          return [Math.sign(c) * Math.abs(c) ** 0.8 * w, y + (e > 0 ? e * 0.4 : e * 1.1) * h, z]
        }),
      ),
      LEATHER,
    ),
    // Chain, and the guard over it.
    rod([0.05, 0.383, -0.2], [0.05, 0.373, 0.3], 0.0045, BLACK, 4),
    rod([0.05, 0.218, -0.2], [0.05, 0.307, 0.3], 0.0045, BLACK, 4),
    ball(0.024, 0, 0.56, 0.663, RED, 0.9, 1.1, 0.5, fine ? 12 : 5),
  ]
  if (fine)
    frame.push(
      skin(
        [
          [-0.3, 0.012],
          [-0.23, 0.02],
          [-0.05, 0.022],
          [0.18, 0.016],
          [0.26, 0.006],
        ].map(([z, h]) => [
          [0.058, 0.39 + h, z],
          [0.072, 0.388 + h * 0.8, z],
          [0.074, 0.388 - h, z],
          [0.071, 0.388 - h, z],
          [0.069, 0.386 + h * 0.7, z],
          [0.058, 0.386 + h, z],
        ]),
        PAINT,
      ),
      rod(onAxis(0.708), onAxis(0.722), 0.024, CHROME, 16),
      rod(onAxis(0.878), onAxis(0.894), 0.024, CHROME, 16),
      rod([0, 0.806, -0.0265], [0, 0.822, -0.022], 0.0195, STEEL, 12),
      ...both(i => rod([i * 0.021, 0.912, -0.05], [i * 0.021, 0.912, 0.06], 0.0035, CHROME, 6)),
      ...both(i => rod([i * 0.021, 0.912, 0.055], [i * 0.045, 0.925, 0.1], 0.0035, CHROME, 6)),
      ...both(i => rod([i * 0.021, 0.912, -0.05], [i * 0.008, 0.93, -0.13], 0.0035, CHROME, 6)),
      box(0.05, 0.025, 0.03, 0, 0.912, 0.004, STEEL),
      // Rear rack.
      ...both(i =>
        hose(
          [
            [i * 0.06, 0.735, 0.03],
            [i * 0.06, 0.74, 0.1],
            [i * 0.06, 0.74, 0.42],
            [i * 0.03, 0.74, 0.47],
            [0, 0.74, 0.475],
          ],
          0.005,
          BLACK,
          14,
        ),
      ),
      ...[0.12, 0.2, 0.28, 0.36].map(z => rod([-0.06, 0.74, z], [0.06, 0.74, z], 0.004, BLACK, 6)),
      ...both(i => rod([i * 0.062, 0.345, 0.305], [i * 0.06, 0.738, 0.3], 0.0045, BLACK, 6)),
      rod([0, 0.71, 0.3], [0, 0.738, 0.3], 0.004, BLACK, 6),
      rod([0, 0.56, 0.64], [0, 0.57, 0.625], 0.005, BLACK, 6),
      ...both(i => rod([i * 0.058, 0.345, 0.31], [i * 0.025, 0.52, 0.612], 0.002, STEEL, 5)),
      ...both(i => drum(0.009, 0.016, i * 0.07, HUB, 0.3, STEEL, 6)),
      rod([-0.045, 0.32, 0.1], [-0.115, 0.026, 0.19], 0.0065, STEEL, 8),
      ball(0.011, -0.116, 0.023, 0.19, BLACK, 1, 1, 1, 8), // kickstand, folded in when you ride
      hose(
        [
          [0.012, 0.95, -0.6],
          [0.03, 0.87, -0.53],
          [0.021, 0.83, -0.45],
          [0.021, 0.81, -0.2],
          [0.016, 0.79, -0.05],
          [0.01, 0.72, -0.01],
        ],
        0.0024,
        BLACK,
        26,
        5,
      ),
      drum(0.0165, 0.034, 0, 0.52, -0.355, CHROME, 12),
      rod([0, 0.355, -0.25], [0, 0.335, -0.23], 0.0168, STEEL, 12),
    )
  const steer = [
    ...both(i =>
      hose(
        [
          [0, 0.7, -0.597],
          [i * 0.035, 0.695, -0.6],
          [i * 0.05, 0.65, -0.618],
          [i * 0.052, 0.5, -0.69],
          [i * 0.054, 0.34, -0.78],
        ],
        0.0095,
        PAINT,
        fine ? 16 : 3,
        fine ? 8 : 3,
      ),
    ),
    rod(onAxis(0.88), onAxis(1.03), 0.0125, CHROME, s),
    rod(onAxis(1.022), [0, 1.045, -0.55], 0.012, CHROME, s),
    hose(
      [
        [-0.335, 1.022, -0.465],
        [-0.225, 1.018, -0.535],
        [-0.13, 1.036, -0.57],
        [-0.05, 1.045, -0.555],
        [0, 1.045, -0.55],
        [0.05, 1.045, -0.555],
        [0.13, 1.036, -0.57],
        [0.225, 1.018, -0.535],
        [0.335, 1.022, -0.465],
      ],
      0.0108,
      CHROME,
      fine ? 44 : 9,
      fine ? 10 : 3,
    ),
    ...both(i => rod([i * 0.23, 1.0185, -0.532], [i * 0.342, 1.0225, -0.4605], 0.0165, GRIP, fine ? 14 : 5)),
    guard(0.366, 0.054, -1.35, 0.55, HUB, -0.78, PAINT, fine ? 20 : 5),
    rod([0, 0.735, -0.598], [0, 0.755, -0.665], 0.006, BLACK, 5),
    finish(
      new THREE.CylinderGeometry(0.036, 0.024, 0.06, fine ? 18 : 6).rotateX(-Math.PI / 2).translate(0, 0.762, -0.69),
      BLACK,
    ),
    ball(0.034, 0, 0.762, -0.72, LAMP, 1, 1, 0.35, fine ? 16 : 6),
  ]
  if (fine)
    steer.push(
      ball(0.013, 0.345, 1.0228, -0.4585, BLACK),
      ball(0.013, -0.345, 1.0228, -0.4585, BLACK),
      ...both(i =>
        hose(
          [
            [i * 0.19, 1.018, -0.565],
            [i * 0.2, 1.008, -0.595],
            [i * 0.24, 1, -0.59],
            [i * 0.315, 1.002, -0.54],
          ],
          0.0048,
          CHROME,
          12,
          6,
        ),
      ),
      ...both(i => rod([i * 0.185, 1.02, -0.555], [i * 0.205, 1.012, -0.578], 0.009, BLACK, 8)),
      hose(
        [
          [0.195, 1.012, -0.59],
          [0.12, 0.99, -0.66],
          [0.02, 0.93, -0.65],
          [0, 0.76, -0.625],
        ],
        0.0024,
        BLACK,
        20,
        5,
      ),
      hose(
        [
          [-0.195, 1.012, -0.59],
          [-0.12, 1, -0.65],
          [-0.02, 0.97, -0.63],
          [0.012, 0.95, -0.6],
        ],
        0.0024,
        BLACK,
        20,
        5,
      ),
      // The bell.
      finish(
        new THREE.SphereGeometry(0.027, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(-0.155, 1.05, -0.558),
        CHROME,
      ),
      drum(0.007, 0.012, -0.155, 1.046, -0.558, BLACK, 8),
      ball(0.0045, -0.155, 1.079, -0.558, STEEL, 1, 1, 1, 8),
      ...both(i => rod([i * 0.056, 0.345, -0.78], [i * 0.027, 0.32, -0.415], 0.002, STEEL, 5)),
      ...both(i => drum(0.009, 0.014, i * 0.062, HUB, -0.78, STEEL, 6)),
      rod([0, 0.7, -0.605], [0, 0.665, -0.62], 0.005, STEEL, 6),
      rod(onAxis(1.02), onAxis(1.045), 0.017, CHROME, 14),
    )
  // Wire basket, wider at the top.
  const basket = [],
    levels = fine ? 5 : 2,
    Y0 = 0.835,
    Y1 = 1.055
  const edge = (k, i) => {
    const w = 0.125 + 0.04 * k,
      a = -0.695 + 0.025 * k,
      b = -0.9 - 0.045 * k,
      y = Y0 + (Y1 - Y0) * k
    return [
      [-w, y, a],
      [w, y, a],
      [w, y, b],
      [-w, y, b],
    ][i % 4]
  }
  for (let l = 0; l < levels; l++) {
    const k = l / (levels - 1),
      r = l === levels - 1 ? 0.005 : 0.0022
    for (let i = 0; i < 4; i++) basket.push(rod(edge(k, i), edge(k, i + 1), fine ? r : r * 1.4, WICKER, fine ? 5 : 3))
  }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  for (let i = 0; i < 4; i++)
    for (let j = 0, n = fine ? 9 : 3; j < n; j++)
      basket.push(
        rod(
          mix(edge(0, i), edge(0, i + 1), j / n),
          mix(edge(1, i), edge(1, i + 1), j / n),
          fine ? 0.0019 : 0.0028,
          WICKER,
          3,
        ),
      )
  if (fine)
    for (let j = 1; j < 8; j++) {
      basket.push(rod(mix(edge(0, 0), edge(0, 1), j / 8), mix(edge(0, 3), edge(0, 2), j / 8), 0.0019, WICKER, 3))
      if (j < 6)
        basket.push(rod(mix(edge(0, 1), edge(0, 2), j / 6), mix(edge(0, 0), edge(0, 3), j / 6), 0.0019, WICKER, 3))
    }
  basket.push(
    rod([-0.06, 1.04, -0.56], [-0.06, 1.035, -0.675], 0.005, BLACK, 5),
    rod([0.06, 1.04, -0.56], [0.06, 1.035, -0.675], 0.005, BLACK, 5),
    rod([0, 0.72, -0.607], [0, 0.835, -0.72], 0.006, BLACK, 5),
  )
  // Right crank points down at angle 0, left points up.
  const crank = [
    ...both(i => rod([i * 0.064, 0, 0], [i * 0.071, -i * 0.17, 0], 0.0095, CHROME, fine ? 8 : 4)),
    drum(0.0085, 0.15, 0, 0, 0, STEEL, 6),
    ring(0.082, 0.0035, STEEL, fine ? 5 : 3, fine ? 36 : 10).translate(0.05, 0, 0),
  ]
  if (fine) {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566
      crank.push(rod([0.052, 0, 0], [0.05, Math.cos(a) * 0.08, Math.sin(a) * 0.08], 0.006, CHROME, 5))
    }
    for (let i = 0; i < 36; i++) {
      const a = i * 0.17453
      crank.push(
        finish(
          new THREE.BoxGeometry(0.003, 0.006, 0.005).translate(0, 0.087, 0).rotateX(a).translate(0.05, 0, 0),
          STEEL,
        ),
      )
    }
  }
  const pedal = [
    box(0.085, 0.016, 0.062, 0, 0, 0, BLACK),
    ...(fine
      ? [
          box(0.012, 0.024, 0.066, 0.038, 0, 0, STEEL),
          box(0.012, 0.024, 0.066, -0.038, 0, 0, STEEL),
          box(0.04, 0.01, 0.003, 0, 0, 0.0325, AMBER),
          box(0.04, 0.01, 0.003, 0, 0, -0.0325, AMBER),
        ]
      : []),
  ]
  return {
    frame: join(frame),
    steer: join(steer),
    basket: join(basket),
    wheel: wheel(HUB, fine),
    crank: join(crank),
    pedal: join(pedal),
    pivot: [hx, hy, hz],
  }
}

/* ---------- Shared e-scooter, in colours nobody rents out ---------- */
function scooterParts(fine) {
  const s = fine ? 16 : 6,
    foot = [0, 0.17, -0.485],
    head = [0, 1, -0.36],
    up = v3(0, 0.83, 0.125).normalize()
  const slab = (y0, y1, w, z0, z1, f, cut = 0.05) =>
    skin(
      [
        [y0, 0.97],
        [y0 + (y1 - y0) * 0.3, 1],
        [y1 - (y1 - y0) * 0.2, 1],
        [y1, 0.97],
      ].map(([y, k]) => {
        const a = w * k,
          r = cut
        return [
          [-a, y, z1 - r],
          [-a, y, z0 + r],
          [-a + r * 0.3, y, z0 + r * 0.3],
          [-a + r, y, z0],
          [a - r, y, z0],
          [a - r * 0.3, y, z0 + r * 0.3],
          [a, y, z0 + r],
          [a, y, z1 - r],
          [a - r * 0.3, y, z1 - r * 0.3],
          [a - r, y, z1],
          [-a + r, y, z1],
          [-a + r * 0.3, y, z1 - r * 0.3],
        ]
      }),
      f,
    )
  const frame = [
    slab(0.062, 0.113, 0.085, -0.36, 0.36, PLUM),
    slab(0.112, 0.12, 0.074, -0.32, 0.31, GRIT, 0.035),
    rod([0, 0.1, -0.34], [0, 0.19, -0.462], 0.03, PLUM, s, 0.026),
    rod([0, 0.145, -0.489], [0, 0.245, -0.474], 0.031, PLUM, s),
    ...both(i =>
      skin(
        [
          [0.3, 0.06, 0.1],
          [0.4, 0.07, 0.115],
          [0.5, 0.09, 0.128],
          [0.525, 0.098, 0.122],
        ].map(([z, a, b]) => [
          [i * 0.047, a, z],
          [i * 0.06, a, z],
          [i * 0.06, b, z],
          [i * 0.047, b, z],
        ]),
        PLUM,
      ),
    ),
    guard(0.128, 0.07, -1.75, 0.55, 0.11, 0.5, CORAL, fine ? 16 : 6),
    box(0.045, 0.022, 0.01, 0, 0.13, 0.634, RED, -0.2),
  ]
  if (fine)
    frame.push(
      ...[-0.2, -0.12, -0.04, 0.04, 0.12, 0.2].map(z => box(0.1, 0.0016, 0.012, 0, 0.1205, z, BLACK)),
      ...both(i => box(0.004, 0.014, 0.4, i * 0.0855, 0.09, 0, CORAL)),
      rod([-0.06, 0.075, 0.1], [-0.125, 0.012, 0.17], 0.006, STEEL, 8),
      ball(0.01, -0.126, 0.011, 0.171, BLACK, 1, 1, 1, 8),
      drum(0.012, 0.13, 0, 0.11, 0.5, STEEL, 8),
      drum(0.045, 0.012, 0.036, 0.11, 0.5, STEEL, 20),
      box(0.05, 0.003, 0.08, 0, 0.062, 0.33, BLACK),
    )
  const steer = [
    rod(foot, [0, 0.3, -0.4655], 0.024, CREAM, s),
    rod([0, 0.27, -0.47], [0, 0.8, -0.39], 0.0305, CREAM, s, 0.027),
    rod([0, 0.79, -0.3915], [0, 1.005, -0.3595], 0.021, CREAM, s),
    rod([0, 0.36, -0.4565], [0, 0.52, -0.4325], 0.0315, CORAL, s),
    hose(
      [
        [-0.285, 1.017, -0.345],
        [-0.14, 1.018, -0.352],
        [0, 1.02, -0.36],
        [0.14, 1.018, -0.352],
        [0.285, 1.017, -0.345],
      ],
      0.0135,
      BLACK,
      fine ? 20 : 6,
      fine ? 10 : 5,
    ),
    ...both(i => rod([i * 0.165, 1.0175, -0.351], [i * 0.29, 1.017, -0.345], 0.0175, RUBBER, fine ? 14 : 5)),
    ...both(i => rod([i * 0.025, 0.225, -0.479], [i * 0.046, 0.11, -0.52], 0.012, PLUM, fine ? 10 : 4)),
    box(0.1, 0.03, 0.05, 0, 0.222, -0.482, PLUM, 0.15),
    guard(0.126, 0.066, -1, 0.7, 0.11, -0.52, CORAL, fine ? 14 : 5),
    box(0.052, 0.06, 0.035, 0, 0.92, -0.4, BLACK, -0.15),
    ball(0.022, 0, 0.922, -0.418, LAMP, 1, 1, 0.35, fine ? 16 : 6),
    box(0.075, 0.02, 0.062, 0, 1.038, -0.36, BLACK, 0.5),
  ]
  if (fine)
    steer.push(
      box(0.05, 0.001, 0.036, 0, 1.0485, -0.3545, [0x5fd0c0, 0.2, 0, 0], 0.5),
      ...both(i =>
        hose(
          [
            [i * 0.15, 1.018, -0.37],
            [i * 0.165, 1.008, -0.4],
            [i * 0.27, 1.005, -0.392],
          ],
          0.0045,
          STEEL,
          10,
        ),
      ),
      ball(0.013, 0.145, 1.026, -0.338, CORAL, 1.2, 0.7, 1),
      hose(
        [
          [0.15, 1.01, -0.38],
          [0.08, 0.99, -0.41],
          [0.02, 0.95, -0.4],
          [0.012, 0.8, -0.42],
        ],
        0.0025,
        BLACK,
        14,
        5,
      ),
      hose(
        [
          [-0.15, 1.01, -0.38],
          [-0.08, 0.985, -0.41],
          [-0.02, 0.95, -0.4],
          [-0.012, 0.8, -0.42],
        ],
        0.0025,
        BLACK,
        14,
        5,
      ),
      rod([0, 0.26, -0.4715], [0, 0.285, -0.4678], 0.034, BLACK, 18),
      drum(0.012, 0.11, 0, 0.11, -0.52, STEEL, 8),
      finish(new THREE.SphereGeometry(0.02, 14, 6, 0, 6.2832, 0, 1.57).translate(-0.115, 1.033, -0.35), CHROME),
    )
  const tyre = [
    finish(
      new THREE.LatheGeometry(
        [
          [0.07, -0.02],
          [0.096, -0.024],
          [0.108, -0.014],
          [0.11, 0],
          [0.108, 0.014],
          [0.096, 0.024],
          [0.07, 0.02],
        ].map(p => new THREE.Vector2(...p)),
        fine ? 30 : 12,
      ).rotateZ(Math.PI / 2),
      RUBBER,
    ),
    drum(0.074, 0.036, 0, 0, 0, CREAM, fine ? 26 : 10),
  ]
  if (fine)
    for (let i = 0; i < 6; i++) {
      const a = i * 1.0472
      tyre.push(drum(0.012, 0.038, 0, Math.cos(a) * 0.047, Math.sin(a) * 0.047, PLUM, 10))
    }
  return { frame: join(frame), steer: join(steer), wheel: join(tyre), pivot: foot, axis: up }
}

/* ---------- Longboard ---------- */
function boardParts(fine) {
  const L = 0.53,
    n = fine ? 24 : 9,
    tops = [-1, -0.78, 0, 0.78, 1],
    rings = z => {
      const e = z / L,
        w = 0.118 * Math.sqrt(Math.max(0, 1 - Math.abs(e) ** 4.5)) * (1 - 0.1 * e * e),
        rise = 0.12 + 0.012 * e ** 4 - 0.002
      return tops.map(t => [t * w, rise + Math.abs(t) ** 2.5 * 0.004, z])
    }
  const at = i => -L * Math.cos((i / n) * Math.PI),
    list = [...Array(n + 1)].map((_, i) => rings(at(i)))
  const sheet = (drop, f, flip) => {
    const p = list.flat().flatMap(([x, y, z]) => [x * (drop ? 0.985 : 1), y - drop, z]),
      index = []
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 4; j++) {
        const a = i * 5 + j,
          q = [a, a + 5, a + 1, a + 1, a + 5, a + 6]
        index.push(...(flip ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q))
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2))
    g.setIndex(index)
    g.computeVertexNormals()
    return finish(g, f)
  }
  const rim = side => {
    const p = [],
      index = []
    list.forEach((r, i) => {
      const e = r[side < 0 ? 0 : 4]
      p.push(...e, e[0] * 0.985, e[1] - 0.012, e[2])
      if (i) {
        const a = (i - 1) * 2,
          q = [a, a + 1, a + 2, a + 2, a + 1, a + 3]
        index.push(...(side < 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]))
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2))
    g.setIndex(index)
    g.computeVertexNormals()
    return finish(g, PAINT)
  }
  const deck = [sheet(0, GRIT, false), sheet(0.012, PAINT, true), rim(-1), rim(1)]
  if (fine)
    for (const z of [-0.36, 0.36])
      for (const x of [-0.022, 0.022])
        for (const o of [-0.03, 0.03])
          deck.push(
            drum(0.004, 0.003, 0, 0, 0, CHROME, 8)
              .rotateZ(Math.PI / 2)
              .translate(x, 0.1195, z + o),
          )
  // Stripes under the deck, which you see when it leans on a wall.
  for (const [z, w, f] of [
    [-0.09, 0.07, CORAL],
    [0, 0.05, CREAM],
    [0.075, 0.04, [0x2b6f77, 0.5, 0, 0]],
  ])
    deck.push(box(0.2, 0.0012, w, 0, 0.1048, z, f))
  const trucks = [],
    under = [-0.36, 0.36]
  for (const z of under) {
    const i = Math.sign(z)
    trucks.push(
      box(0.052, 0.01, 0.078, 0, 0.101, z, STEEL),
      rod([0, 0.098, z], [0, 0.05, z + i * 0.02], 0.014, STEEL, fine ? 10 : 4),
      rod([-0.05, 0.04, z], [0.05, 0.04, z], 0.011, STEEL, fine ? 10 : 4),
      rod([-0.115, 0.036, z], [0.115, 0.036, z], 0.004, CHROME, 6),
    )
    if (fine)
      trucks.push(
        drum(0.012, 0.014, 0, 0, 0, CORAL, 12)
          .rotateZ(Math.PI / 2)
          .translate(0, 0.074, z + i * 0.01),
      )
  }
  const pair = both(i =>
    finish(
      new THREE.LatheGeometry(
        [
          [0.012, -0.024],
          [0.03, -0.024],
          [0.036, -0.016],
          [0.036, 0.016],
          [0.03, 0.024],
          [0.012, 0.024],
        ].map(p => new THREE.Vector2(...p)),
        fine ? 22 : 8,
      )
        .rotateZ(Math.PI / 2)
        .translate(i * 0.098, 0, 0),
      AMBER,
    ),
  ).concat(both(i => drum(0.013, 0.05, i * 0.098, 0, 0, STEEL, fine ? 12 : 5)))
  if (fine) pair.push(...both(i => box(0.0495, 0.003, 0.012, i * 0.098, 0.02, 0, CREAM)))
  return { frame: join(trucks), deck: join(deck), wheel: join(pair) }
}

const MAKE = { bike: bikeParts, scooter: scooterParts, board: boardParts },
  cache = {}
export const parts = (kind, fine = true) => (cache[kind + fine] ??= MAKE[kind](fine))
const AT = {
  bike: { front: [0, HUB, -0.78], back: [0, HUB, 0.3], axis: AXIS },
  scooter: { front: [0, 0.11, -0.52], back: [0, 0.11, 0.5], axis: v3(0, 0.83, 0.125).normalize() },
  board: { front: [0, 0.036, -0.36], back: [0, 0.036, 0.36] },
}

// The whole thing as one shape, for the many that just stand there.
export function parked(kind, { fine, basket }) {
  const p = parts(kind, fine),
    a = AT[kind],
    out = [p.frame],
    turn = new THREE.Matrix4()
  const add = (g, ...m) => {
      const c = g.clone()
      for (const x of m) c.applyMatrix4(x)
      out.push(c)
    },
    move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z)
  if (p.steer) {
    // Nobody leaves the bars dead straight.
    turn.makeRotationAxis(a.axis, kind === 'bike' ? 0.2 : -0.14)
    const about = [move(...p.pivot.map(v => -v)), turn, move(...p.pivot)]
    add(p.steer, ...about)
    if (basket && p.basket) add(p.basket, ...about)
    add(p.wheel, move(...a.front), ...about)
  } else add(p.wheel, move(...a.front))
  add(p.wheel, move(...a.back))
  if (p.deck) out.push(p.deck)
  if (p.crank) {
    const c = new THREE.Matrix4().makeRotationX(1.25)
    add(p.crank, c, move(...PEDAL))
    for (const i of [-1, 1]) {
      const q = v3(i * 0.122, -i * 0.17, 0).applyMatrix4(c)
      add(p.pedal, move(q.x + PEDAL[0], q.y + PEDAL[1], q.z + PEDAL[2]))
    }
  }
  return join(out)
}

// One material does for all of it. Roughness and shine come with each point, and only painted parts take the frame colour.
export function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLook; varying vec2 vLook;')
      .replace(
        '#include <color_vertex>',
        'vColor = vec4(color, 1.); vLook = aLook.xy;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.), instanceColor.rgb, aLook.z);\n#endif',
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLook;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
  }
  return m
}

const painted = new Map()
function paint(kind, part, colour) {
  const key = `${kind} ${part} ${colour}`
  if (painted.has(key)) return painted.get(key)
  const g = parts(kind)[part],
    c = new THREE.Color(colour),
    look = g.attributes.aLook,
    out = new THREE.BufferGeometry()
  for (const k in g.attributes) out.setAttribute(k, k === 'color' ? g.attributes[k].clone() : g.attributes[k])
  out.setIndex(g.index)
  for (let i = 0; i < look.count; i++) if (look.getZ(i)) out.attributes.color.setXYZ(i, c.r, c.g, c.b)
  painted.set(key, out)
  return out
}

// One you can ride: everything that turns is its own piece.
export function makeVehicle(kind, { paint: colour = 0x1f4068, basket = false } = {}, look) {
  const root = new THREE.Group(),
    a = AT[kind],
    p = parts(kind),
    axis = a.axis
  root.rotation.order = 'YXZ'
  const mesh = (part, to, cast = true) => {
    const m = new THREE.Mesh(paint(kind, part, colour), look)
    m.castShadow = cast
    m.receiveShadow = true
    to.add(m)
    return m
  }
  mesh('frame', root)
  let bars = null,
    front,
    crank,
    pedals = [],
    deck = null
  if (p.steer) {
    bars = new THREE.Group()
    bars.position.set(...p.pivot)
    root.add(bars)
    const inner = new THREE.Group()
    inner.position.set(...p.pivot.map(v => -v))
    bars.add(inner)
    mesh('steer', inner)
    if (basket && p.basket) mesh('basket', inner)
    front = mesh('wheel', inner)
  } else front = mesh('wheel', root)
  const back = mesh('wheel', root)
  front.position.set(...a.front)
  back.position.set(...a.back)
  if (p.crank) {
    crank = mesh('crank', root)
    crank.position.set(...PEDAL)
    for (const i of [-1, 1]) {
      const q = mesh('pedal', crank, false)
      q.position.set(i * 0.122, -i * 0.17, 0)
      pedals.push(q)
    }
  }
  if (p.deck) deck = mesh('deck', root)
  const r = KINDS[kind].wheel
  // a is the left foot: sin(a) of the way up, cos(a) of the way forward. The right foot is opposite. The pedals stay level.
  const spin = a => {
    if (crank) {
      crank.rotation.x = a - Math.PI / 2
      for (const q of pedals) q.rotation.x = -crank.rotation.x
    }
  }
  spin(0.3)
  return {
    root,
    kind,
    colour,
    basket,
    spin,
    // dist is metres rolled since last time, steer is the bar angle in radians.
    turn(dist, steer = 0, crankAngle = null, tilt = 0) {
      front.rotation.x = (front.rotation.x - dist / r) % 6.283185
      back.rotation.x = front.rotation.x
      bars?.quaternion.setFromAxisAngle(axis, steer)
      if (crankAngle !== null) spin(crankAngle)
      if (deck) deck.rotation.z = tilt
    },
    remove() {
      root.removeFromParent()
    },
  }
}
