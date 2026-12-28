// The shapes of hats and outfits, drawn into the same mesh as the person wearing them. What there is and how to get it is in costumes.js.
// shape is a Shape from limbs-shape.js (tube, sweep, ball, egg). SLOT names the colour slots, BONE the bones. Feet at the origin, facing -z.
import { lerp, smooth } from '../engine/maths.js'

// The skull these sit on, before buildHead sets it down on the shoulders.
const MID = 1.692,
  WIDE = 0.0755,
  HIGH = 0.121,
  DEEP = 0.097
// How far out the head reaches at a height, with t of padding all round.
const reach = (y, t) => {
  const k = Math.sqrt(Math.max(0.0004, 1 - ((y - MID) / (HIGH + t)) ** 2))
  return [(WIDE + t) * k, (DEEP + t) * k]
}
const ring = (y, t, more = 0, front = 0, back = 0) => {
  const [a, b] = reach(y, t)
  return [0, y, 0, a + more, b + more + front, b + more + back]
}
// The top of a head, padded by t, from height y0 up.
const dome = (shape, on, y0, t, look, rows = 9) => {
  const top = MID + HIGH + t,
    from = Math.asin((y0 - MID) / (HIGH + t))
  shape.tube(
    Array.from({ length: rows + 1 }, (_, i) =>
      ring(MID + (HIGH + t) * Math.sin(lerp(from, Math.PI / 2, i / rows)) - (i === rows ? 0.0004 : 0), t),
    ),
    on,
    { seg: 26, ...look },
  )
  return top
}
// Everything drawn inside `draw` leans back by `angle`, turning about the middle of the head at height y.
const lean = (shape, angle, y, draw) => {
  const from = shape.at.length,
    c = Math.cos(angle),
    s = Math.sin(angle)
  draw()
  for (let i = from; i < shape.at.length; i += 3) {
    const h = shape.at[i + 1] - y,
      z = shape.at[i + 2]
    shape.at[i + 1] = y + h * c - z * s
    shape.at[i + 2] = z * c + h * s
  }
}
const outward = (x, y, z) => [x, 0, z]
const ahead = () => [0, 0, -1]
const SIDES = [-1, 1]

/* ---------- Hats ---------- */
export const HAT_SHAPES = {
  toque(shape, { SLOT, on }) {
    const knit = { slot: SLOT.cap }
    dome(shape, on, 1.742, 0.026, knit, 10)
    for (const [y0, y1] of [
      [1.784, 1.797],
      [1.809, 1.82],
    ])
      shape.tube(
        [
          ring(y0 - 0.002, 0.018),
          ring(y0, 0.0295),
          ring((y0 + y1) / 2, 0.0305),
          ring(y1, 0.0295),
          ring(y1 + 0.002, 0.018),
        ],
        on,
        { slot: SLOT.cap2, seg: 26 },
      )
    // The folded edge
    shape.tube([ring(1.72, 0.012), ring(1.722, 0.028), ring(1.74, 0.033), ring(1.76, 0.034), ring(1.764, 0.024)], on, {
      slot: SLOT.cap,
      shade: 0.82,
      seg: 26,
    })
    shape.ball(
      (x, y, z) => {
        const r = 0.031 + Math.sin(x * 11 + 1) * Math.sin(y * 12) * Math.sin(z * 11 + 2) * 0.005
        return [x * r, 1.86 + y * r, z * r]
      },
      on,
      { slot: SLOT.cap2, seg: 16, rows: 10, shade: (x, y) => 0.88 + 0.12 * y },
    )
  },
  'hard-hat'(shape, { SLOT, on }) {
    lean(shape, 0.06, 1.74, () => {
      dome(shape, on, 1.742, 0.036, { slot: SLOT.cap }, 10)
      // Brim, with a short peak
      shape.tube(
        [
          ring(1.737, 0.02),
          ring(1.738, 0.036, 0.014, 0.03, 0.002),
          ring(1.742, 0.036, 0.017, 0.034, 0.004),
          ring(1.747, 0.036, 0.012, 0.024, 0.002),
          ring(1.756, 0.03),
        ],
        on,
        { slot: SLOT.cap, seg: 28, shade: 0.94 },
      )
      shape.tube([ring(1.722, 0.014), ring(1.724, 0.02), ring(1.74, 0.02), ring(1.742, 0.014)], on, {
        slot: SLOT.cap2,
        seg: 20,
      })
      for (const x of [-0.03, 0, 0.03])
        shape.sweep(
          Array.from({ length: 9 }, (_, i) => {
            const a = lerp(-1.15, 1.15, i / 8),
              k = Math.sqrt(1 - (x / (WIDE + 0.036)) ** 2)
            return [
              x,
              MID + (HIGH + 0.035) * k * Math.cos(a),
              (DEEP + 0.035) * k * Math.sin(a),
              x ? 0.0045 : 0.009,
              i % 8 ? 0.0065 : 0.001,
            ]
          }),
          on,
          { slot: SLOT.cap, seg: 6, out: (_, y, z) => [0, y - MID, z] },
        )
    })
  },
  'grad-cap'(shape, { SLOT, on }) {
    lean(shape, 0.09, 1.76, () => {
      dome(shape, on, 1.738, 0.022, { slot: SLOT.cap }, 8)
      const y = 1.837,
        r = 0.158
      shape.tube(
        [
          [0, y - 0.0045, 0, r * 0.97, r * 0.97],
          [0, y - 0.004, 0, r, r],
          [0, y + 0.004, 0, r, r],
          [0, y + 0.0045, 0, r * 0.97, r * 0.97],
        ],
        on,
        { slot: SLOT.cap, seg: 4 },
      )
      shape.egg(0, y + 0.006, 0, 0.011, 0.006, 0.011, on, { slot: SLOT.cap2, seg: 8, rows: 4 })
      // Cord out over the front right edge, then the tassel hanging from it
      shape.sweep(
        [
          [0, y + 0.0075, 0, 0.0028, 0.0028],
          [0.045, y + 0.0075, -0.028, 0.0028, 0.0028],
          [0.095, y + 0.0065, -0.06, 0.0028, 0.0028],
          [0.1, y - 0.004, -0.064, 0.0028, 0.0028],
          [0.1, y - 0.04, -0.064, 0.0028, 0.0028],
        ],
        on,
        { slot: SLOT.cap2, seg: 5, out: () => [0.3, 1, 0.2] },
      )
      shape.tube(
        [
          [0.1, y - 0.037, -0.064, 0.003, 0.003],
          [0.1, y - 0.042, -0.064, 0.0075, 0.0075],
          [0.1, y - 0.05, -0.064, 0.006, 0.006],
          [0.1, y - 0.1, -0.064, 0.0105, 0.0105],
          [0.1, y - 0.101, -0.064, 0.008, 0.008],
        ],
        on,
        { slot: SLOT.cap2, seg: 8 },
      )
    })
  },
  'rain-hat'(shape, { SLOT, on }) {
    lean(shape, 0.13, 1.75, () => {
      dome(shape, on, 1.752, 0.028, { slot: SLOT.cap }, 9)
      // Short in front, and long behind to keep rain off your neck
      shape.tube(
        [
          ring(1.748, 0.016),
          ring(1.728, 0.028, 0.032, 0.012, 0.062),
          ring(1.724, 0.028, 0.041, 0.015, 0.074),
          ring(1.728, 0.028, 0.041, 0.015, 0.074),
          ring(1.742, 0.028, 0.02, 0.006, 0.036),
          ring(1.76, 0.029),
        ],
        on,
        { slot: SLOT.cap, seg: 28, shade: 0.94 },
      )
    })
  },
  'bucket-hat'(shape, { SLOT, on }) {
    shape.tube(
      [
        ring(1.742, 0.022),
        [0, 1.744, 0, 0.105, 0.126],
        [0, 1.79, 0, 0.099, 0.12],
        [0, 1.829, 0, 0.09, 0.11],
        [0, 1.837, 0, 0.082, 0.102],
        [0, 1.84, 0, 0.05, 0.066],
        [0, 1.841, 0, 0.004, 0.004],
      ],
      on,
      { slot: SLOT.cap, seg: 26 },
    )
    shape.tube(
      [
        [0, 1.748, 0, 0.1, 0.12],
        [0, 1.717, 0, 0.138, 0.162],
        [0, 1.712, 0, 0.144, 0.168],
        [0, 1.716, 0, 0.145, 0.169],
        [0, 1.758, 0, 0.103, 0.124],
      ],
      on,
      { slot: SLOT.cap, seg: 28, shade: 0.92 },
    )
    shape.tube(
      [
        [0, 1.753, 0, 0.1, 0.12],
        [0, 1.754, 0, 0.1065, 0.128],
        [0, 1.772, 0, 0.104, 0.1255],
        [0, 1.773, 0, 0.098, 0.118],
      ],
      on,
      { slot: SLOT.cap2, seg: 26 },
    )
  },
  'straw-hat'(shape, { SLOT, on }) {
    lean(shape, 0.07, 1.745, () => {
      dome(shape, on, 1.744, 0.03, { slot: SLOT.cap, shade: (x, y) => 0.92 + 0.08 * Math.sin(y * 700) }, 10)
      const flat = [0.0, 0.028, 0.052, 0.076, 0.096]
      shape.tube(
        [
          ...flat.map((r, i) => ring(1.741 - r * 0.05 + (i === 4 ? 0.003 : 0), 0.03, r)),
          ...flat.toReversed().map(r => ring(1.747 - r * 0.05, 0.03, r + 0.0015)),
        ],
        on,
        { slot: SLOT.cap, seg: 32, shade: x => 0.94 + 0.06 * Math.sin(x * 160) },
      )
      shape.tube([ring(1.746, 0.024), ring(1.747, 0.034), ring(1.772, 0.034), ring(1.773, 0.024)], on, {
        slot: SLOT.cap2,
        seg: 26,
      })
    })
  },
  'bike-helmet'(shape, { SLOT, on }) {
    lean(shape, 0.02, 1.74, () => {
      const t = 0.036
      shape.tube(
        [
          ring(1.738, 0.018),
          ring(1.739, t, 0, 0.002, 0.012),
          ring(1.76, t, 0.003, 0.006, 0.02),
          ring(1.785, t, 0.001, 0.004, 0.017),
          ring(1.81, t, 0, 0.002, 0.01),
          ring(1.832, t),
          ring(1.8455, t),
          ring(1.8486, t),
        ],
        on,
        { slot: SLOT.cap, seg: 28 },
      )
      // Vents run front to back
      for (const [x, from, to] of [
        [0, -1.12, -0.25],
        [0, 0.05, 1.1],
        [-0.036, -1.02, -0.1],
        [0.036, -1.02, -0.1],
        [-0.036, 0.15, 1.05],
        [0.036, 0.15, 1.05],
        [-0.068, -0.85, 0.75],
        [0.068, -0.85, 0.75],
      ])
        shape.sweep(
          Array.from({ length: 7 }, (_, i) => {
            const a = lerp(from, to, i / 6),
              k = Math.sqrt(1 - (x / (WIDE + t)) ** 2),
              end = i % 6 === 0
            return [
              x,
              MID + (HIGH + t + 0.0012) * k * Math.cos(a),
              (DEEP + t + (a > 0 ? 0.012 * Math.sin(a) : 0.004)) * k * Math.sin(a),
              end ? 0.002 : 0.0085,
              end ? 0.001 : 0.0032,
            ]
          }),
          on,
          { slot: SLOT.cap2, seg: 6, out: (_, y, z) => [x, y - MID, z] },
        )
    })
    // Straps meet under the chin
    for (const s of SIDES)
      for (const z of [-0.045, 0.045])
        shape.sweep(
          [
            [s * 0.092, 1.745, z, 0.005, 0.0015],
            [s * 0.091, 1.7, z * 0.75, 0.005, 0.0015],
            [s * 0.0815, 1.645, z * 0.2 - 0.012, 0.005, 0.0015],
            [s * 0.062, 1.595, -0.026, 0.005, 0.0015],
            [s * 0.03, 1.566, -0.04, 0.005, 0.0015],
            [0, 1.558, -0.044, 0.005, 0.0015],
          ],
          on,
          { slot: SLOT.cap2, seg: 5, box: 4, out: (x, y) => [x, y < 1.6 ? -0.05 : 0, 0] },
        )
  },
  goggles(shape, { SLOT, on }) {
    lean(shape, 0.12, 1.75, () => {
      shape.tube([ring(1.744, 0.02), ring(1.745, 0.0335), ring(1.767, 0.0335), ring(1.768, 0.02)], on, {
        slot: SLOT.cap2,
        seg: 26,
      })
      const across = (half, more, high, thick, look) =>
        shape.sweep(
          Array.from({ length: 9 }, (_, i) => {
            const a = lerp(-half, half, i / 8),
              end = Math.min(i, 8 - i),
              k = [0.55, 0.92, 1, 1, 1][end] * (i === 4 ? 0.86 : 1)
            return [Math.sin(a) * (0.1 + more), 1.757, -Math.cos(a) * (0.121 + more), high * k, thick]
          }),
          on,
          { seg: 10, box: 3, out: outward, ...look },
        )
      across(0.88, 0.004, 0.0285, 0.011, { slot: SLOT.cap2 })
      across(0.78, 0.013, 0.0225, 0.0075, { slot: SLOT.cap })
    })
  },
  headphones(shape, { SLOT, on }) {
    shape.sweep(
      Array.from({ length: 13 }, (_, i) => {
        const a = lerp(-1.62, 1.62, i / 12)
        return [
          Math.sin(a) * 0.107,
          MID + 0.012 + Math.cos(a) * 0.144,
          0.006,
          0.0115,
          Math.abs(a) > 1.2 ? 0.0035 : 0.0055,
        ]
      }),
      on,
      { slot: SLOT.cap, seg: 8, box: 3, out: (x, y) => [x, y - MID, 0] },
    )
    for (const s of SIDES) {
      shape.egg(s * 0.094, 1.688, 0.006, 0.017, 0.041, 0.035, on, { slot: SLOT.cap, shade: 0.75, seg: 16, rows: 10 })
      shape.ball(
        (x, y, z) => [s * 0.109 + Math.sign(x) * Math.abs(x) ** 0.5 * 0.013, 1.688 + y * 0.036, 0.006 + z * 0.031],
        on,
        { slot: SLOT.cap, seg: 16, rows: 10 },
      )
      shape.ball(
        (x, y, z) => [s * 0.1185 + Math.sign(x) * Math.abs(x) ** 0.5 * 0.005, 1.688 + y * 0.021, 0.006 + z * 0.018],
        on,
        { slot: SLOT.cap2, seg: 14, rows: 8 },
      )
    }
  },
  'flower-crown'(shape, { SLOT, on }) {
    lean(shape, 0.14, 1.765, () => {
      const at = (a, more = 0) => [Math.sin(a) * (0.099 + more), 1.765, -Math.cos(a) * (0.12 + more)]
      shape.sweep(
        Array.from({ length: 25 }, (_, i) => [...at((i / 24) * Math.PI * 2), 0.007, 0.007]),
        on,
        { slot: SLOT.cap, seg: 6, out: outward },
      )
      if (shape.detail > 0.5)
        for (let i = 0; i < 22; i++) {
          const [x, y, z] = at((i / 22) * Math.PI * 2 + 0.14, 0.003)
          shape.egg(x, y + (i % 2 ? 0.011 : -0.01), z, 0.008, 0.011, 0.008, on, {
            slot: SLOT.cap,
            shade: 0.85 + (i % 3) * 0.12,
            seg: 6,
            rows: 4,
          })
        }
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2,
          [x, y, z] = at(a, 0.006),
          big = [0.021, 0.0165, 0.019][i % 3]
        // Five petals, facing out
        const turn = (u, v, w) => [
          x + Math.cos(a) * u + Math.sin(a) * w,
          y + v + (i % 2) * 0.004,
          z + Math.sin(a) * u - Math.cos(a) * w,
        ]
        shape.ball(
          (u, v, w) => {
            const k = big * (0.8 + 0.2 * Math.cos(Math.atan2(v, u) * 5))
            return turn(u * k, v * k, w * 0.007)
          },
          on,
          {
            slot: i % 2 ? SLOT.cap3 : SLOT.cap2,
            seg: 16,
            rows: 10,
            shade: (u, v) => 0.82 + 0.18 * Math.min(1, Math.hypot(u, v)),
          },
        )
        const [cx, cy, cz] = turn(0, 0, 0.0065)
        shape.egg(cx, cy, cz, 0.0052, 0.0052, 0.0052, on, { slot: i % 2 ? SLOT.cap2 : SLOT.cap3, seg: 6, rows: 4 })
      }
    })
  },
}

/* ---------- Costume heads: a hood with a face of its own above yours ---------- */
const hood = (shape, { SLOT, on, neck, shell, line }, thick) => {
  shell(line(0.5, 0.36, -0.72, -0.98), () => thick, { slot: SLOT.gear })
  shape.tube(
    [
      [0, 1.44, 0.012, 0.085, 0.07, 0.088],
      [0, 1.5, 0.014, 0.075, 0.06, 0.08],
      [0, 1.56, 0.018, 0.076, 0.045, 0.082],
      [0, 1.62, 0.02, 0.084, 0.03, 0.088],
      [0, 1.66, 0.02, 0.07, 0.01, 0.078],
    ],
    neck ?? on,
    { slot: SLOT.gear, seg: 20 },
  )
}
// A patch of another colour on the side of the hood. at is where, as a direction from the middle of the head.
const marking = (shape, { SLOT, on }, thick, s, at, across, up, slot, twist = 0) => {
  const [x0, y0, z0] = at,
    a0 = Math.atan2(x0, -z0),
    e0 = Math.atan2(y0, Math.hypot(x0, z0))
  shape.ball(
    (x, y, z) => {
      const e = e0 + y * up,
        a = a0 + (z + y * twist) * across,
        t = thick + 0.004 * x
      return [
        s * Math.cos(e) * Math.sin(a) * (WIDE + t),
        MID + Math.sin(e) * (HIGH + t),
        -Math.cos(e) * Math.cos(a) * (DEEP + t),
      ]
    },
    on,
    { slot: SLOT[slot], seg: 16, rows: 12 },
  )
}
export const HOOD_SHAPES = {
  goose(shape, k) {
    const { SLOT, on } = k
    hood(shape, k, 0.024)
    for (const s of SIDES) {
      // The white strap under the chin and up behind each eye
      marking(shape, k, 0.026, s, [0.88, -0.5, -0.16], 0.46, 0.56, 'gear2', 0.5)
      shape.egg(s * 0.056, 1.8, -0.074, 0.0105, 0.0115, 0.0105, on, { slot: SLOT.gear2, seg: 10, rows: 7 })
      shape.egg(s * 0.0585, 1.801, -0.08, 0.0078, 0.0088, 0.0078, on, { slot: SLOT.dark, seg: 8, rows: 6 })
    }
    shape.sweep(
      [
        [0, 1.785, -0.08, 0.036, 0.026],
        [0, 1.777, -0.112, 0.032, 0.022],
        [0, 1.765, -0.142, 0.026, 0.016],
        [0, 1.754, -0.168, 0.021, 0.0115],
        [0, 1.747, -0.184, 0.014, 0.008],
        [0, 1.744, -0.191, 0.004, 0.003],
      ],
      on,
      { slot: SLOT.dark, shade: 1.6, seg: 14 },
    )
  },
  raccoon(shape, k) {
    const { SLOT, on } = k
    hood(shape, k, 0.024)
    for (const s of SIDES) {
      shape.ball(
        (x, y, z) => [s * (0.066 + y * 0.012) + x * 0.027 * (1 - 0.3 * y), 1.822 + y * 0.036, 0.0 + z * 0.014],
        on,
        { slot: SLOT.gear, seg: 14, rows: 9 },
      )
      shape.ball(
        (x, y, z) => [s * (0.066 + y * 0.012) + x * 0.018 * (1 - 0.3 * y), 1.823 + y * 0.026, -0.008 + z * 0.0095],
        on,
        { slot: SLOT.gear3, seg: 12, rows: 8 },
      )
      // White brow, dark mask, eye
      shape.ball(
        (x, y, z) => [
          s * 0.04 + x * 0.031,
          1.802 + y * 0.017 - x * s * 0.007,
          -0.083 + z * 0.012 + Math.abs(x) * 0.004,
        ],
        on,
        {
          slot: SLOT.gear3,
          seg: 14,
          rows: 8,
        },
      )
      shape.ball(
        (x, y, z) => [
          s * 0.043 + x * 0.034,
          1.787 + y * 0.0165 - x * s * 0.008,
          -0.092 + z * 0.0125 + Math.max(0, x * s) * 0.012,
        ],
        on,
        {
          slot: SLOT.gear2,
          seg: 14,
          rows: 8,
        },
      )
      shape.egg(s * 0.037, 1.79, -0.1035, 0.0068, 0.0068, 0.0045, on, { slot: SLOT.dark, shade: 0.4, seg: 8, rows: 6 })
      shape.egg(s * 0.0355, 1.7925, -0.1075, 0.0022, 0.0022, 0.0016, on, { slot: SLOT.white, seg: 6, rows: 4 })
      // Fur at the cheeks
      marking(shape, k, 0.026, s, [0.86, -0.25, -0.2], 0.3, 0.42, 'gear3', 0.3)
    }
    shape.sweep(
      [
        [0, 1.782, -0.085, 0.024, 0.02],
        [0, 1.776, -0.112, 0.02, 0.0165],
        [0, 1.772, -0.132, 0.0145, 0.0125],
        [0, 1.772, -0.14, 0.006, 0.006],
      ],
      on,
      { slot: SLOT.gear3, seg: 12 },
    )
    shape.egg(0, 1.777, -0.14, 0.0085, 0.0068, 0.0065, on, { slot: SLOT.gear2, shade: 0.7, seg: 10, rows: 6 })
  },
}

/* ---------- Outfits, over the clothes they start from ---------- */
// Hems that reach below the knee follow the shins as well as the thighs.
const gown = BONE => (x, y) => {
  if (y > 0.98) {
    const c = smooth(0.98, 1.2, y)
    return [BONE.hips, 1 - c, BONE.chest, c]
  }
  const right = smooth(-0.13, 0.13, x),
    k = smooth(0.95, 0.52, y),
    low = y < 0.52 ? smooth(0.52, 0.2, y) * 0.6 : 0
  if (!low) return [BONE.hips, 1 - k, BONE.thighL, k * (1 - right), BONE.thighR, k * right]
  return [
    BONE.thighL,
    (1 - low) * (1 - right),
    BONE.thighR,
    (1 - low) * right,
    BONE.shinL,
    low * (1 - right),
    BONE.shinR,
    low * right,
  ]
}
// A stripe right round one arm, on top of the sleeve.
const armband = (shape, on, s, y0, y1, r, look) =>
  shape.tube(
    [
      [s * 0.17, y0 - 0.002, 0, r - 0.006, r - 0.004],
      [s * 0.17, y0, 0, r, r * 1.06],
      [s * 0.17, y1, 0, r, r * 1.06],
      [s * 0.17, y1 + 0.002, 0, r - 0.006, r - 0.004],
    ],
    on,
    { seg: 14, ...look },
  )
// A flat patch lying on the front of the clothes.
const patch = (shape, on, deep, x, y0, y1, half, look, lift = 0.002) =>
  shape.sweep(
    Array.from({ length: 5 }, (_, i) => {
      const y = lerp(y0, y1, i / 4)
      return [x, y, 0.004 - deep(x, y) - lift, half, 0.0045]
    }),
    on,
    { seg: 8, box: 5, out: (x, y, z) => [x * 0.9, 0, z], ...look },
  )

// A patch of another colour lying on a round body. rings are the body's own, from y up by high and round by wide (radians).
const belly = (shape, on, rings, y0, high, wide, look) =>
  shape.ball(
    (x, y, z) => {
      const h = y0 + y * high,
        i = Math.max(
          1,
          rings.findIndex(r => r[1] > h),
        ),
        k = (h - rings[i - 1][1]) / (rings[i][1] - rings[i - 1][1]),
        [mid, w, front] = [2, 3, 4].map(n => lerp(rings[i - 1][n], rings[i][n], k)),
        lift = z < 0 ? 0.0055 * Math.min(1, -z * 4) : -0.012
      return [Math.sin(x * wide) * (w + lift), h, mid - Math.cos(x * wide) * (front + lift)]
    },
    on,
    { seg: 24, rows: 16, ...look },
  )

export const OUTFIT_SHAPES = {
  // Just a hoodie. The letters are in prints.js.
  'ubc-hoodie'() {},
  engineer(shape, { BONE, SLOT, spine, arm, deep, loose, thin, wear }) {
    for (const s of SIDES) {
      armband(shape, arm(s), s, 1.268, 1.284, 0.051 * thin + loose + 0.0025, { slot: SLOT.gear })
      armband(shape, arm(s), s, 1.238, 1.254, 0.0497 * thin + loose + 0.0025, { slot: SLOT.gear })
      armband(shape, s < 0 ? BONE.foreL : BONE.foreR, s, 0.897, 0.907, 0.0425, { slot: SLOT.gear })
      // Pocket flaps
      patch(shape, spine, deep, s * 0.082, 1.262, 1.288, 0.038, { slot: SLOT.top, shade: 0.78 })
    }
    // One stripe round the waistband
    const wide = (wear[0][3] + 0.178) / 2 + 0.014
    shape.tube(
      [
        [0, 0.9, 0.004, wide - 0.006, 0.126, 0.13],
        [0, 0.902, 0.004, wide + 0.004, 0.1365, 0.1395],
        [0, 0.914, 0.004, wide + 0.004, 0.1365, 0.1395],
        [0, 0.916, 0.004, wide - 0.006, 0.126, 0.13],
      ],
      spine,
      { slot: SLOT.gear, seg: 26 },
    )
  },
  'lab-coat'(shape, { SLOT, drape, deep }) {
    // The shirt shows in the V, with a lapel down each side
    shape.sweep(
      [
        [0, 1.49, -0.066, 0.036, 0.004],
        [0, 1.45, 0.002 - deep(0, 1.45), 0.044, 0.005],
        [0, 1.4, 0.002 - deep(0, 1.4), 0.036, 0.005],
        [0, 1.33, 0.002 - deep(0, 1.33), 0.02, 0.005],
        [0, 1.27, 0.002 - deep(0, 1.27), 0.003, 0.004],
      ],
      drape,
      { slot: SLOT.gear, seg: 8, box: 4, out: ahead },
    )
    for (const s of SIDES) {
      shape.sweep(
        [
          [s * 0.068, 1.495, -0.05, 0.014, 0.005],
          [s * 0.066, 1.45, 0.0 - deep(0.066, 1.45), 0.024, 0.005],
          [s * 0.055, 1.4, 0.0 - deep(0.055, 1.4), 0.028, 0.0055],
          [s * 0.036, 1.33, 0.0 - deep(0.036, 1.33), 0.02, 0.0055],
          [s * 0.012, 1.262, 0.001 - deep(0.012, 1.262), 0.004, 0.004],
        ],
        drape,
        { slot: SLOT.top, shade: 0.9, seg: 8, box: 4, out: (x, y, z) => [x * 0.6, 0, z] },
      )
      patch(shape, drape, deep, s * 0.1, 0.74, 0.88, 0.05, { slot: SLOT.top, shade: 0.9 })
    }
    patch(shape, drape, deep, -0.092, 1.215, 1.295, 0.034, { slot: SLOT.top, shade: 0.9 })
    for (const [x, slot, up] of [
      [-0.104, SLOT.gear2, 1.322],
      [-0.09, SLOT.gear3, 1.316],
      [-0.077, SLOT.gear2, 1.32],
    ])
      shape.sweep(
        [
          [x, 1.27, -deep(x, 1.27) - 0.002, 0.0038, 0.0038],
          [x, up, -deep(x, up) - 0.0045, 0.0038, 0.0038],
          [x, up + 0.002, -deep(x, up) - 0.0045, 0.002, 0.002],
        ],
        drape,
        { slot, seg: 6, out: ahead },
      )
  },
  'grad-gown'(shape, { BONE, SLOT, arm, wear }) {
    const on = gown(BONE),
      folds = (x, y, z) =>
        0.8 + 0.2 * smooth(1.42, 1.3, y) * Math.sin(Math.atan2(x, z) * 13) + 0.2 * smooth(1.3, 1.42, y)
    shape.tube(
      [
        [0, 0.33, 0.012, 0.236, 0.2, 0.226],
        [0, 0.322, 0.012, 0.268, 0.232, 0.258],
        [0, 0.34, 0.012, 0.268, 0.232, 0.258],
        [0, 0.5, 0.01, 0.25, 0.212, 0.235],
        [0, 0.7, 0.008, 0.231, 0.188, 0.207],
        [0, 0.9, 0.006, 0.214, 0.168, 0.181],
        [0, 1.08, 0.004, 0.198, 0.151, 0.158],
        [0, 1.24, 0.004, 0.194, 0.15, 0.149],
        ...wear.filter(r => r[1] > 1.3).map(([x, y, z, a, f, b]) => [x, y, z, a + 0.011, f + 0.011, b + 0.011]),
      ],
      on,
      { slot: SLOT.top, seg: 40, shade: folds },
    )
    // Wide sleeves, open at the bottom
    for (const s of SIDES)
      shape.tube(
        [
          [1.02, 0.05, 0.06, 0],
          [0.945, 0.075, 0.112, 0.022],
          [0.935, 0.084, 0.123, 0.024],
          [0.95, 0.085, 0.124, 0.022],
          [1.05, 0.079, 0.107, 0.014],
          [1.18, 0.073, 0.089, 0.005],
          [1.3, 0.071, 0.079, 0],
          [1.39, 0.069, 0.075, 0],
          [1.44, 0.058, 0.066, 0],
          [1.468, 0.036, 0.046, 0],
          [1.477, 0.01, 0.014, 0],
        ].map(([y, a, b, z]) => [s * (0.176 - Math.max(0, y - 1.4) * 0.5), y, z, a, b]),
        arm(s),
        { slot: SLOT.top, seg: 18, shade: (x, y, z) => 0.86 + 0.14 * Math.sin(Math.atan2(x - s * 0.17, z) * 7) },
      )
    // The hood: a coloured band down from each shoulder to a point on the chest, and longer down the back
    const path = s => [
      [s * 0.006, 1.215, -0.156, 0.014],
      [s * 0.03, 1.29, -0.16, 0.026],
      [s * 0.062, 1.375, -0.143, 0.03],
      [s * 0.085, 1.44, -0.102, 0.03],
      [s * 0.098, 1.48, -0.045, 0.029],
      [s * 0.1, 1.49, 0.02, 0.029],
      [s * 0.09, 1.468, 0.082, 0.032],
      [s * 0.072, 1.4, 0.142, 0.038],
      [s * 0.054, 1.3, 0.158, 0.042],
      [s * 0.04, 1.2, 0.166, 0.042],
      [s * 0.026, 1.1, 0.172, 0.036],
      [s * 0.01, 1.03, 0.177, 0.016],
    ]
    for (const s of SIDES)
      for (const [more, thick, slot] of [
        [0.008, 0.006, SLOT.gear2],
        [0, 0.009, SLOT.gear],
      ])
        shape.sweep(
          path(s).map(([x, y, z, half]) => [x, y, z, half + more, thick]),
          on,
          { slot, seg: 8, box: 3, out: (x, y, z) => [x * 0.7, smooth(1.4, 1.49, y) * 0.14, z] },
        )
  },
  'rain-gear'(shape, { BONE, SLOT, spine, drape, arm, leg, deep, wear, loose, thin }) {
    // Hood, down
    shape.sweep(
      [
        [0, 1.51, 0.09, 0.055, 0.026],
        [0, 1.47, 0.132, 0.105, 0.036],
        [0, 1.41, 0.146, 0.108, 0.036],
        [0, 1.34, 0.138, 0.076, 0.024],
        [0, 1.3, 0.126, 0.026, 0.01],
      ],
      spine,
      { seg: 14, out: () => [0, 0, 1], shade: 0.94 },
    )
    const hoop = (y, high, more) => {
      const i = wear.findIndex(r => r[1] > y),
        k = (y - wear[i - 1][1]) / (wear[i][1] - wear[i - 1][1]),
        at = n => lerp(wear[i - 1][n], wear[i][n], k)
      shape.tube(
        [
          [-high, more - 0.007],
          [-high + 0.002, more],
          [high - 0.002, more],
          [high, more - 0.007],
        ].map(([up, out]) => [0, y + up, at(2), at(3) + out, at(4) + out, at(5) + out]),
        drape,
        { slot: SLOT.gear2, seg: 26 },
      )
    }
    hoop(1.2, 0.016, 0.004)
    for (const s of SIDES) {
      armband(shape, arm(s), s, 1.185, 1.215, 0.0492 * thin + loose + 0.003, { slot: SLOT.gear2 })
      patch(shape, drape, deep, s * 0.105, 0.86, 0.9, 0.05, { slot: SLOT.top, shade: 0.86 })
      // Rubber boots
      const x = s * 0.092
      shape.tube(
        [
          [x, 0.35, 0.01, 0.05, 0.054],
          [x, 0.362, 0.01, 0.068, 0.073],
          [x, 0.35, 0.01, 0.07, 0.075],
          [x, 0.335, 0.01, 0.066, 0.071],
          [x, 0.24, 0.007, 0.058, 0.064],
          [x, 0.15, 0.003, 0.05, 0.058],
          [x, 0.1, 0.001, 0.05, 0.064],
          [x, 0.07, 0.0, 0.046, 0.066],
        ],
        (px, y) => {
          const k = smooth(0.19, 0.09, y),
            foot = s < 0 ? BONE.footL : BONE.footR
          return k > 0 ? [foot - 1, 1 - k, foot, k] : leg(s)(px, y)
        },
        { slot: SLOT.gear, seg: 18 },
      )
    }
  },
  goose(shape, { BONE, SLOT, arm, spine, drape }) {
    // A round body, heavier low down
    const round = [
      [0, 0.63, 0.02, 0.08, 0.07, 0.08],
      [0, 0.66, 0.02, 0.15, 0.13, 0.15],
      [0, 0.74, 0.02, 0.205, 0.178, 0.205],
      [0, 0.86, 0.018, 0.226, 0.2, 0.225],
      [0, 1.0, 0.012, 0.225, 0.2, 0.21],
      [0, 1.14, 0.008, 0.212, 0.188, 0.185],
      [0, 1.27, 0.006, 0.198, 0.168, 0.16],
      [0, 1.37, 0.006, 0.185, 0.14, 0.142],
      [0, 1.44, 0.008, 0.15, 0.102, 0.118],
      [0, 1.482, 0.01, 0.1, 0.074, 0.09],
    ]
    shape.tube(round, drape, { slot: SLOT.top, seg: 28, shade: (x, y) => 0.93 + 0.07 * Math.sin(y * 95) })
    // Pale breast
    belly(shape, drape, round, 1.05, 0.3, 0.98, { slot: SLOT.gear2 })
    // Black neck, down to the shoulders
    shape.tube(
      [
        [0, 1.4, 0.007, 0.16, 0.112, 0.126],
        [0, 1.402, 0.007, 0.178, 0.13, 0.139],
        [0, 1.44, 0.008, 0.156, 0.109, 0.124],
        [0, 1.482, 0.01, 0.106, 0.081, 0.095],
        [0, 1.51, 0.012, 0.08, 0.066, 0.084],
      ],
      spine,
      { slot: SLOT.gear, seg: 26 },
    )
    // Tail, white underneath
    shape.sweep(
      [
        [0, 0.9, 0.17, 0.12, 0.05],
        [0, 0.88, 0.25, 0.105, 0.04],
        [0, 0.875, 0.33, 0.085, 0.024],
        [0, 0.88, 0.4, 0.066, 0.011],
        [0, 0.884, 0.42, 0.045, 0.004],
      ],
      BONE.hips,
      { slot: SLOT.gear, seg: 14 },
    )
    shape.egg(0, 0.835, 0.21, 0.115, 0.06, 0.115, BONE.hips, { slot: SLOT.gear2, seg: 16, rows: 10 })
    for (const s of SIDES) {
      // Wings folded along the arms, in three rows of feathers
      const wing = (y0, y1, half, back, out, look) =>
        shape.tube(
          Array.from({ length: 8 }, (_, i) => {
            const q = i / 7,
              y = lerp(y0, y1, q),
              k = Math.sin(Math.min(1, 0.12 + q * 1.5) * Math.PI * 0.5) * (1 - smooth(0.72, 1, q) * 0.78)
            return [s * (out - Math.max(0, y - 1.36) * 0.75), y, back * (1 - q), 0.05 * (0.3 + 0.7 * k), half * k]
          }),
          arm(s),
          { slot: SLOT.top, seg: 14, ...look },
        )
      wing(0.78, 1.2, 0.088, 0.1, 0.214, { slot: SLOT.gear3, shade: 0.72 })
      wing(0.88, 1.32, 0.106, 0.06, 0.219, { slot: SLOT.gear3 })
      wing(1.02, 1.462, 0.112, 0.03, 0.222, { shade: (x, y) => 0.95 + 0.07 * Math.sin(y * 80) })
      // Webbed feet
      const x = s * 0.092,
        foot = s < 0 ? BONE.footL : BONE.footR,
        step = (px, y, z) => {
          const k = smooth(-0.09, -0.14, z)
          return [foot, 1 - k, foot + 1, k]
        }
      shape.sweep(
        [
          [x, 0.012, 0.02, 0.035, 0.011],
          [x, 0.012, -0.06, 0.06, 0.011],
          [x + s * 0.004, 0.01, -0.14, 0.086, 0.0095],
          [x + s * 0.006, 0.008, -0.2, 0.094, 0.007],
          [x + s * 0.006, 0.006, -0.214, 0.08, 0.004],
        ],
        step,
        { slot: SLOT.shoe, seg: 14, box: 3, flat: true },
      )
      for (const [px, tip] of [
        [-0.072, -0.228],
        [0, -0.24],
        [0.072, -0.228],
      ])
        shape.sweep(
          [
            [x, 0.026, -0.04, 0.013, 0.011],
            [x + px * 0.6, 0.02, -0.13, 0.012, 0.01],
            [x + s * 0.006 + px, 0.012, tip + 0.012, 0.011, 0.01],
            [x + s * 0.006 + px, 0.01, tip, 0.004, 0.004],
          ],
          step,
          { slot: SLOT.shoe, shade: 1.3, seg: 8, flat: true },
        )
    }
  },
  raccoon(shape, { BONE, SLOT, drape }) {
    const round = [
      [0, 0.74, 0.012, 0.09, 0.07, 0.08],
      [0, 0.76, 0.012, 0.16, 0.13, 0.145],
      [0, 0.84, 0.012, 0.198, 0.165, 0.178],
      [0, 0.96, 0.01, 0.204, 0.174, 0.18],
      [0, 1.1, 0.008, 0.198, 0.17, 0.168],
      [0, 1.24, 0.006, 0.192, 0.158, 0.152],
      [0, 1.36, 0.006, 0.184, 0.136, 0.14],
      [0, 1.43, 0.008, 0.156, 0.104, 0.12],
      [0, 1.48, 0.01, 0.1, 0.074, 0.09],
    ]
    shape.tube(round, drape, { slot: SLOT.gear, seg: 26, shade: 0.98 })
    belly(shape, drape, round, 1.08, 0.28, 0.85, { slot: SLOT.gear3 })
    // The tail hangs off the hips and curls up at the end, in rings
    const path = [
      [0.94, 0.15, 0.045],
      [0.88, 0.22, 0.055],
      [0.8, 0.275, 0.064],
      [0.71, 0.31, 0.07],
      [0.62, 0.335, 0.072],
      [0.53, 0.365, 0.069],
      [0.46, 0.41, 0.06],
      [0.42, 0.465, 0.044],
      [0.415, 0.51, 0.016],
    ]
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i], path[i + 1]],
        mid = a.map((v, n) => (v + b[n]) / 2)
      shape.sweep(
        [a, mid, b].map(([y, z, r], n) => [0, y, z, r * (n === 1 ? 1.05 : 0.98), r * (n === 1 ? 1.05 : 0.98)]),
        BONE.hips,
        { slot: i % 2 ? SLOT.gear2 : SLOT.gear, seg: 14, out: () => [0, 1, 1] },
      )
    }
    // Dark to the wrist, like the hands
    for (const s of SIDES) armband(shape, s < 0 ? BONE.foreL : BONE.foreR, s, 0.878, 0.965, 0.049, { slot: SLOT.gear2 })
  },
}
