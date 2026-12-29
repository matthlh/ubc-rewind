// The sculpted face: brows, eyes with lids, a mouth that opens, and the skin round it. Each part is built once in every pose
// it can take, always from the same corners, and all the poses go into one small picture that everyone shares. The shader
// that draws people reads two of them and mixes (limbs-shape.js), so moving a face changes nine numbers and no shapes.
// Which pose shows when is in faces-logic.js.
import * as THREE from 'three'
import { lerp, smooth } from '../engine/maths.js'

// Metres. Whatever a pose below leaves out is as it is here.
const REST_EYE = { wide: 1, high: 1, pupil: 1, look: [0, 0], top: 0, low: 0, arch: 0, line: 0 },
  REST_BROW = { inner: 0, outer: 0, arch: 0, thick: 1 },
  REST_MOUTH = {
    ...{ wide: 0.024, corners: 0.0023, up: 0, down: 0, lips: 1, square: 1, lean: 0, wave: 0, lower: 0 },
    ...{ teeth: 0, tongue: 0, jaw: 0, cheeks: 0 },
  }
// On a head whose middle is 1.692 up. The first of each is the face at rest. A pair is [the one on their left, the one on
// their right].
export const FACE_POSES = {
  // wide, high, pupil: how big, against the eye at rest. look: where the pupil sits. top, low: how far each lid is over the
  // eye, 1 where they meet. arch: how much that line curves up. line: how thick the dark line between shut lids is.
  eyes: {
    open: {},
    wide: { wide: 1.38, high: 1.75, pupil: 0.8 },
    glad: { wide: 1.22, high: 1.45, pupil: 1.2, look: [0, 0.001] },
    squeezed: { wide: 1.2, high: 0.8, top: 1, low: 1, arch: 1.1, line: 1.6 },
    narrow: { wide: 1.12, high: 1.1, top: 0.42, low: 0.3 },
    droopy: { wide: 1.1, high: 1.25, look: [0, -0.003], top: 0.45, arch: 0.3 },
    dizzy: [
      { wide: 1.4, high: 1.8, pupil: 0.62, look: [0.0065, 0.0045] },
      { wide: 1.15, high: 1.45, pupil: 0.62, look: [0.004, -0.005], top: 0.3 },
    ],
    wink: [
      { wide: 1.15, high: 1.3 },
      { wide: 1.2, high: 0.8, top: 1, low: 1, arch: 1, line: 1.6 },
    ],
    shut: { top: 1, low: 1, arch: -0.45, line: 0.9 },
  },
  // How far each end and the middle go up, and how thick it is against one at rest.
  brows: {
    level: {},
    up: { inner: 0.012, outer: 0.0045, arch: 0.001, thick: 1.25 },
    raised: { inner: 0.0215, outer: 0.0105, arch: 0.0015, thick: 1.4 },
    worried: { inner: 0.013, outer: -0.009, arch: 0.001, thick: 1.5 },
    cross: { inner: -0.0125, outer: 0.01, arch: -0.001, thick: 1.9 },
    crooked: [
      { inner: 0.0205, outer: 0.0105, arch: 0.0015, thick: 1.4 },
      { inner: 0.002, outer: -0.007, thick: 1.4 },
    ],
    cocked: [
      { inner: 0.0195, outer: 0.0125, arch: 0.002, thick: 1.4 },
      { inner: -0.005, outer: -0.003, thick: 1.4 },
    ],
  },
  // wide: half its width. corners: how far they sit above the middle. up, down: how far each lip opens. lean: one corner up
  // and the other down. teeth: how far down they reach. tongue: how far up. jaw: how far the chin drops.
  // lips: how thick. lower: how far down the whole mouth sits. square: below 1 the opening stays tall further out. wave: how
  // wavy it is. cheeks: how far they push out, from 0 to 1.
  mouth: {
    closed: {},
    smile: { wide: 0.038, corners: 0.0145, up: 0.002, down: 0.0165, lips: 0.72, teeth: 0.0095, cheeks: 0.9 },
    laugh: {
      ...{ wide: 0.041, corners: 0.0125, up: 0.005, down: 0.03, lips: 1.1, square: 0.75 },
      ...{ teeth: 0.0085, tongue: 0.013, jaw: 0.013, cheeks: 1 },
    },
    oh: { wide: 0.0165, corners: 0, up: 0.0125, down: 0.0205, lips: 1.35, jaw: 0.012, lower: 0.004 },
    frown: { wide: 0.034, corners: -0.0165, up: 0.003, down: 0.003, lips: 0.85, square: 0.4, lower: -0.004 },
    scowl: { wide: 0.033, corners: -0.0085, up: 0.0075, down: 0.007, lips: 1.2, square: 0.45, teeth: 0.03 },
    wavy: { wide: 0.034, corners: 0, up: 0.004, down: 0.005, lips: 0.75, square: 0.5, wave: 0.0068 },
    smirk: { wide: 0.032, corners: 0.0095, up: 0.003, down: 0.003, lips: 0.85, square: 0.4, lean: 0.0095, cheeks: 0.5 },
    say: { wide: 0.0235, corners: 0, up: 0.0065, down: 0.0155, lips: 1, tongue: 0.005, jaw: 0.008 },
  },
}
const PARTS = Object.keys(FACE_POSES),
  NAMES = Object.fromEntries(PARTS.map(part => [part, Object.keys(FACE_POSES[part])]))
export const AT_REST = Object.fromEntries(PARTS.map(part => [part, NAMES[part][0]]))
// An open mouth takes the chin down. How much of that a height on the face goes too: 0 above the mouth, 1 at the chin.
export const dropped = y => smooth(1.648, 1.6, y)

/* ---------- Building it ---------- */
const ahead = () => [0, 0, -1],
  EYE = [0.0305, 1.7005, -0.0755],
  WHITE = [0.0145, 0.0105, 0.011],
  LIP = 1.6352 // how high the middle of the mouth is
const steps = (n, form) => Array.from({ length: n }, (_, i) => form((i / (n - 1)) * 2 - 1))

function eye(shape, { SLOT, on }, s, pose) {
  const e = { ...REST_EYE, ...pose },
    [cx, cy, cz] = [s * EYE[0], EYE[1], EYE[2]],
    [w, h, d] = [WHITE[0] * e.wide, WHITE[1] * e.high, WHITE[2] * lerp(1, e.high, 0.35)],
    [lx, ly] = e.look,
    back = e.top * e.low * 0.007 // behind shut lids the eye draws back, so it can't show through them
  shape.egg(cx, cy, cz + back, w, h, d, on, { slot: SLOT.white, seg: 12, rows: 8 })
  // The pupil lies on the white like a sticker, wherever it looks.
  shape.ball(
    (dx, dy, dz) => {
      const x = lx + dx * 0.0068 * e.pupil,
        y = ly + dy * 0.0076 * e.pupil,
        front = d * Math.sqrt(1 - (x / w) ** 2 - (y / h) ** 2) + 0.0008
      return [cx - s * 0.0003 + x, cy - 0.0005 + y, cz + back - front + Math.max(0, dz) * 0.003]
    },
    on,
    { slot: SLOT.dark, seg: 10, rows: 6 },
  )
  // Lids turn round the eye like a visor. a: across, from -1 to 1. up: how far round, 1 at the top and -1 at the bottom.
  // One that is not in use waits inside the eye.
  const over = (a, up, out) => {
      const [i, j] = [a * 1.45, up * 1.5]
      return [
        cx + Math.sin(i) * (w + out),
        cy + Math.cos(i) * Math.sin(j) * (h + out),
        cz - Math.cos(i) * Math.cos(j) * (d + out),
      ]
    },
    meet = a => e.arch * (Math.cos(a * 1.45) - 0.55) - 0.12,
    lid = (way, shut) =>
      shape.sheet(
        steps(5, r =>
          steps(9, a =>
            over(
              a * way,
              lerp(way * 1.15, lerp(way * 0.8, meet(a), shut), (r + 1) / 2),
              shut ? 0.0026 * (1 - 0.9 * a ** 4) : -0.004,
            ),
          ),
        ),
        on,
        { slot: SLOT.skin, shade: way > 0 ? 0.9 : 1 },
      )
  lid(1, e.top)
  lid(-1, e.low)
  shape.sweep(
    steps(9, a => [
      ...over(a * 0.92, meet(a), e.line ? 0.0028 : -0.006),
      (0.0008 + 0.0022 * e.line) * (1 - 0.45 * a * a),
      0.0008 + 0.0014 * e.line,
    ]),
    on,
    { slot: SLOT.dark, seg: 6, out: ahead },
  )
  // The fold above it, which a lid that comes down smooths out.
  const lift = h - WHITE[1] - 0.0035 * e.top
  shape.sweep(
    [
      [0.0155, 1.7035, -0.0835, 0.0025, 0.0025],
      [0.023, 1.7095, -0.086, 0.0035, 0.003],
      [0.032, 1.711, -0.0845, 0.004, 0.003],
      [0.04, 1.7085, -0.0795, 0.0035, 0.003],
      [0.046, 1.7035, -0.073, 0.002, 0.002],
    ].map(([x, y, z, a, b]) => [
      s * (EYE[0] + (x - EYE[0]) * e.wide),
      y + lift,
      z - (d - WHITE[2]) + 0.005 * e.top ** 2,
      a,
      b,
    ]),
    on,
    { slot: SLOT.skin, shade: 0.72, seg: 6, out: ahead },
  )
}

// The same knots with another in each gap, on a smooth curve through them all.
const smoother = knots =>
  knots.flatMap((knot, i) => {
    const next = knots[i + 1]
    if (!next) return [knot]
    const [before, after] = [knots[i - 1] ?? knot, knots[i + 2] ?? next]
    return [knot, knot.map((v, k) => (9 * (v + next[k]) - before[k] - after[k]) / 16)]
  })
function brow(shape, { SLOT, on, skinAt }, s, pose) {
  const b = { ...REST_BROW, ...pose },
    knots = [
      [0.013, 1.7205, -0.089, 0.0035, 0.0025],
      [0.026, 1.7255, -0.0895, 0.004, 0.003],
      [0.04, 1.7245, -0.083, 0.0033, 0.0025],
      [0.05, 1.719, -0.073, 0.0015, 0.0015],
    ].map(([x, y, z, wide, thick], i) => {
      const up = y + lerp(b.inner, b.outer, i / 3) + (i % 3 ? b.arch : 0)
      return [s * x, up, z + skinAt(x, up) - skinAt(x, y) - thick * (b.thick - 1), wide * b.thick, thick * b.thick]
    })
  shape.sweep(smoother(knots), on, { slot: SLOT.hair, shade: 0.85, seg: 6, out: ahead })
}

function mouth(shape, { SLOT, on, skinAt, head }, pose) {
  const m = { ...REST_MOUTH, ...pose }
  head(m.jaw, m.cheeks)
  // u: across, from -1 to 1. The line between the lips, and where the edge of each one is.
  const middle = u => LIP - m.lower + m.corners * u * u + m.lean * u + m.wave * Math.sin(u * 4),
    gap = u => (1 - u * u) ** (m.square / 2),
    top = u => middle(u) + m.up * gap(u),
    low = u => middle(u) - m.down * gap(u),
    at = (u, y, out) => [u * m.wide, y - m.jaw * dropped(y), skinAt(u * m.wide, y) - out]
  // Teeth, the dark behind them and the tongue are three bands side by side, so none can show through another.
  const bite = u => Math.max(low(u), top(u) - m.teeth),
    lick = u => Math.min(low(u) + m.tongue * (1 - 0.6 * u * u), bite(u)),
    lift = shape.detail < 0.5 ? 0.005 : 0.0022 // rough skin has flat sides that stand further out
  for (const [from, to, slot] of [
    [top, bite, SLOT.white],
    [bite, lick, SLOT.gob],
    [lick, low, SLOT.tongue],
  ])
    shape.sheet(
      steps(3, r =>
        steps(13, a => {
          const u = Math.sin((a * Math.PI) / 2)
          return at(u, lerp(from(u), to(u), (r + 1) / 2), lift)
        }),
      ),
      on,
      { slot },
    )
  // Both lips are one ring. In a closed mouth they lie in each other, and the corners sink into the skin.
  const open = m.up + m.down > 0
  shape.sweep(
    Array.from({ length: 24 }, (_, i) => {
      const turn = (i / 12) * Math.PI,
        u = Math.cos(turn),
        up = Math.sin(turn),
        side = Math.abs(u) ** 2.5,
        thick = (0.0046 - (open ? 0.0012 : 0.0026) * side) * m.lips
      return [
        ...at(u, (up > 0 ? top : low)(u) + (open ? 0.0022 * up : 0), 0.0075 - (open ? 0.005 : 0.0097) * side),
        thick,
        thick,
      ]
    }),
    on,
    { slot: SLOT.lip, seg: 8, out: ahead, loop: true },
  )
}

// Builds the parts of a face that move, in the poses asked for. tools: SLOT and on, the bone, as in limbs-shape.js.
// skinAt(x, y) is how far forward the skin is there. head(jaw, cheeks) builds the skin itself, because an open mouth takes the
// chin down with it and a smile pushes the cheeks out.
export function sculpt(shape, tools, face) {
  PARTS.forEach((part, i) => {
    const pose = FACE_POSES[part][face[part]]
    shape.part = i + 1
    if (part === 'mouth') mouth(shape, tools, pose)
    else
      for (const [k, s] of [-1, 1].entries())
        (part === 'eyes' ? eye : brow)(shape, tools, s, Array.isArray(pose) ? pose[k] : pose)
  })
  shape.part = 0
}

/* ---------- Every pose in one picture ---------- */
// build(detail, face) gives the shape. Each level of detail has its own columns, one for each corner, and starts says where
// they begin. Each pose has two rows: where its corners are, and which way they face.
export function posePicture(details, build) {
  const most = Math.max(...PARTS.map(part => NAMES[part].length)),
    poses = Array.from({ length: most }, (_, i) =>
      Object.fromEntries(PARTS.map(part => [part, NAMES[part][i] ?? NAMES[part][0]])),
    ),
    starts = new Map(),
    built = details.map(detail => poses.map(pose => build(detail, pose)))
  let wide = 0
  details.forEach((detail, i) => {
    starts.set(detail, wide)
    wide += built[i][0].at.length / 3
  })
  const data = new Float32Array(wide * most * 2 * 4)
  details.forEach((detail, d) =>
    built[d].forEach((shape, row) => {
      // People are always drawn with the triangles of the face at rest, so every pose uses those.
      const facing = shape.normals(built[d][0].index)
      for (let i = 0; i < shape.at.length; i += 3) {
        const at = (row * 2 * wide + starts.get(detail) + i / 3) * 4
        data.set(shape.at.slice(i, i + 3), at)
        data.set(facing.slice(i, i + 3), at + wide * 4)
      }
    }),
  )
  const picture = new THREE.DataTexture(data, wide, most * 2, THREE.RGBAFormat, THREE.FloatType)
  picture.needsUpdate = true
  // Everyone shares it, so clearing one person away must not free it.
  picture.dispose = () => {}
  return { picture, starts }
}

/* ---------- Showing it ---------- */
const TURN = 0.07 // seconds from one pose to the next
// Writes someone's face into `into` at `at`. For each part: the pose it was in, the pose it is going to, and how far along it is.
export function writeFace(into, at, face, dt = Infinity) {
  PARTS.forEach((part, i) => {
    const k = at + i * 4,
      to = NAMES[part].indexOf(face[part])
    // Halfway there and called back, it turns round where it is, or a blink cut short would jump.
    if (into[k + 1] !== to)
      [into[k], into[k + 1], into[k + 2]] = [into[k + 1], to, into[k] === to ? 1 - into[k + 2] : 0]
    into[k + 2] = Math.min(1, into[k + 2] + dt / TURN)
  })
}
// Where a corner is now and which way it faces. moves: which part it belongs to, from 1, and its column in the picture.
// kept(i) is a person's own number i, as in limbs-shape.js.
export const MOVED = slot => `
  if (moves.x > .5) {
    vec4 go = kept(${slot} + int(moves.x + .5) - 1);
    ivec2 was = ivec2(int(moves.y + .5), int(go.x + .5) * 2), now = ivec2(was.x, int(go.y + .5) * 2), facing = ivec2(0, 1);
    float k = smoothstep(0., 1., go.z);
    placed = mix(texelFetch(uPoses, was, 0).xyz, texelFetch(uPoses, now, 0).xyz, k);
    objectNormal = mix(texelFetch(uPoses, was + facing, 0).xyz, texelFetch(uPoses, now + facing, 0).xyz, k);
  }`
