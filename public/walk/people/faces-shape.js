// The cartoon face: brows, round eyes, a mouth that is one dark line until it opens, and the skin round it. Each part is
// built once in every pose it can take, always from the same corners, and all the poses go into one small picture that
// everyone shares. The shader that draws people reads two of them and mixes (limbs-shape.js), so moving a face changes nine
// numbers and no shapes. Which pose shows when is in faces-logic.js.
import * as THREE from 'three'
import { lerp, smooth } from '../engine/maths.js'

// Metres. Whatever a pose below leaves out is as it is here.
const REST_EYE = { wide: 1, high: 1, pupil: 1, look: [0, 0], top: 0, low: 0, arch: 0, shut: 0 },
  REST_BROW = { inner: 0, outer: 0, arch: 0, thick: 1 },
  REST_MOUTH = {
    ...{ wide: 0.022, corners: 0.004, up: 0, down: 0, square: 1, lean: 0, wave: 0, lower: 0 },
    ...{ teeth: 0, tongue: 0, jaw: 0, cheeks: 0 },
  }
// On a head whose middle is 1.692 up. The first of each is the face at rest. A pair is [the one on their left, the one on
// their right].
export const FACE_POSES = {
  // wide, high, pupil: how big, against the eye at rest. look: where the pupil sits. top, low: how far each lid is over the
  // eye, 1 where they would meet. arch: how much the edge of the top one curves up. shut: the eye is only a line, and this is
  // how far its middle goes up, or down below 0.
  eyes: {
    open: {},
    wide: { wide: 1.2, high: 1.35, pupil: 0.72 },
    glad: { wide: 1.08, high: 1.15, pupil: 1.15 },
    squeezed: { shut: 0.0085 },
    narrow: { wide: 1.05, high: 0.95, top: 0.5, low: 0.2 },
    droopy: { high: 1.08, look: [0, -0.003], top: 0.42, arch: 0.4 },
    dizzy: [
      { wide: 1.25, high: 1.35, pupil: 0.55, look: [0.006, 0.005] },
      { wide: 0.95, pupil: 0.55, look: [0.003, -0.005] },
    ],
    wink: [{ wide: 1.05, high: 1.12 }, { shut: 0.0085 }],
    shut: { shut: -0.006 },
  },
  // How far each end and the middle go up, and how thick it is against one at rest.
  brows: {
    level: {},
    up: { inner: 0.006, outer: 0.002, arch: 0.002, thick: 1.1 },
    raised: { inner: 0.012, outer: 0.006, arch: 0.003, thick: 1.15 },
    worried: { inner: 0.008, outer: -0.01, thick: 1.2 },
    cross: { inner: -0.014, outer: 0.004, thick: 1.45 },
    crooked: [
      { inner: 0.012, outer: 0.006, arch: 0.003 },
      { inner: -0.002, outer: -0.007 },
    ],
    cocked: [
      { inner: 0.01, outer: 0.008, arch: 0.004, thick: 1.15 },
      { inner: -0.007, outer: -0.005, thick: 1.15 },
    ],
  },
  // wide: half its width. corners: how far they sit above the middle. up, down: how far it opens each way. lean: one corner
  // up and the other down. teeth: how far down they reach. tongue: how far up. jaw: how far the chin drops. lower: how far
  // down the whole mouth sits. square: below 1 the opening stays tall further out. wave: how wavy it is. cheeks: how far they
  // push out, from 0 to 1.
  mouth: {
    closed: {},
    smile: { wide: 0.035, corners: 0.012, down: 0.019, square: 0.8, teeth: 0.008, cheeks: 0.7 },
    laugh: {
      ...{ wide: 0.034, corners: 0.01, up: 0.002, down: 0.026, square: 0.85 },
      ...{ teeth: 0.0065, tongue: 0.01, jaw: 0.006, cheeks: 0.7 },
    },
    oh: { wide: 0.0145, corners: 0, up: 0.013, down: 0.02, jaw: 0.01, lower: 0.003 },
    frown: { wide: 0.027, corners: -0.014, lower: -0.002 },
    scowl: { wide: 0.029, corners: -0.008, up: 0.007, down: 0.007, square: 0.45, teeth: 0.03 },
    wavy: { wide: 0.03, corners: 0, wave: 0.006 },
    smirk: { wide: 0.029, corners: 0.008, lean: 0.009, cheeks: 0.5 },
    say: { wide: 0.02, corners: 0, up: 0.006, down: 0.016, tongue: 0.006, jaw: 0.007 },
  },
}
const PARTS = Object.keys(FACE_POSES),
  NAMES = Object.fromEntries(PARTS.map(part => [part, Object.keys(FACE_POSES[part])]))
export const AT_REST = Object.fromEntries(PARTS.map(part => [part, NAMES[part][0]]))
// An open mouth takes the chin down. How much of that a height on the face goes too: 0 above the mouth, 1 at the chin.
export const dropped = y => smooth(1.648, 1.6, y)

/* ---------- Building it ---------- */
const ahead = () => [0, 0, -1],
  EYE = [0.031, 1.7, -0.0755],
  WHITE = [0.0165, 0.0175, 0.012],
  MOUTH = 1.6352 // how high its middle is
const steps = (n, form) => Array.from({ length: n }, (_, i) => form((i / (n - 1)) * 2 - 1)),
  // How far in front of the skin a flat thing lies. Rough skin has flat sides that stand further out.
  flat = shape => (shape.detail < 0.5 ? 0.005 : 0.0022)

function eye(shape, { SLOT, on, skinAt }, s, pose) {
  const e = { ...REST_EYE, ...pose },
    [cx, cy, cz] = [s * EYE[0], EYE[1], EYE[2]],
    [w, h, d] = [WHITE[0] * e.wide, WHITE[1] * e.high, WHITE[2] * lerp(1, e.high, 0.35)],
    [lx, ly] = e.look,
    back = e.shut ? 0.03 : 0 // a shut eye sinks into the head, and leaves only its line
  shape.egg(cx, cy, cz + back, w, h, d, on, { slot: SLOT.white, seg: 12, rows: 8 })
  // The pupil lies on the white like a sticker, wherever it looks.
  shape.ball(
    (dx, dy, dz) => {
      const x = lx + dx * 0.0088 * e.pupil,
        y = ly + dy * 0.0098 * e.pupil,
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
        cz + back - Math.cos(i) * Math.cos(j) * (d + out),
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
  // The line of a shut eye lies on the skin. Under an open one it waits inside the head.
  shape.sweep(
    steps(9, a => {
      const [x, y] = [cx + a * 0.0165, cy - 0.002 + e.shut * (0.6 - a * a)]
      return [x, y, skinAt(x, y) - (e.shut ? flat(shape) : -0.02), 0.0021 - 0.0007 * a * a, 0.0019]
    }),
    on,
    { slot: SLOT.dark, seg: 6, out: ahead },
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
      [0.013, 1.729, -0.089, 0.0035, 0.0025],
      [0.026, 1.7325, -0.0895, 0.004, 0.003],
      [0.04, 1.7315, -0.083, 0.0033, 0.0025],
      [0.05, 1.726, -0.073, 0.0015, 0.0015],
    ].map(([x, y, z, wide, thick], i) => {
      const up = y + lerp(b.inner, b.outer, i / 3) + (i % 3 ? b.arch : 0)
      return [s * x, up, z + skinAt(x, up) - skinAt(x, y) - thick * (b.thick - 1), wide * b.thick, thick * b.thick]
    })
  shape.sweep(smoother(knots), on, { slot: SLOT.hair, shade: 0.85, seg: 6, out: ahead })
}

function mouth(shape, { SLOT, on, skinAt, head }, pose) {
  const m = { ...REST_MOUTH, ...pose }
  head(m.jaw, m.cheeks)
  // u: across, from -1 to 1. The line of a shut mouth, and the edges of an open one.
  const middle = u => MOUTH - m.lower + m.corners * u * u + m.lean * u + m.wave * Math.sin(u * 4),
    gap = u => (1 - u * u) ** (m.square / 2),
    top = u => middle(u) + m.up * gap(u),
    low = u => middle(u) - m.down * gap(u),
    at = (u, y, out) => [u * m.wide, y - m.jaw * dropped(y), skinAt(u * m.wide, y) - out]
  // Teeth, the dark behind them and the tongue are three bands side by side, so none can show through another.
  const bite = u => Math.max(low(u), top(u) - m.teeth),
    lick = u => Math.min(low(u) + m.tongue * (1 - 0.6 * u * u), bite(u))
  for (const [from, to, slot] of [
    [top, bite, SLOT.white],
    [bite, lick, SLOT.gob],
    [lick, low, SLOT.tongue],
  ])
    shape.sheet(
      steps(3, r =>
        steps(13, a => {
          const u = Math.sin((a * Math.PI) / 2)
          return at(u, lerp(from(u), to(u), (r + 1) / 2), flat(shape))
        }),
      ),
      on,
      { slot },
    )
  // One dark line runs round the edge. In a shut mouth its two halves lie in each other.
  shape.sweep(
    Array.from({ length: 24 }, (_, i) => {
      const turn = (i / 12) * Math.PI,
        u = Math.cos(turn)
      return [...at(u, (Math.sin(turn) > 0 ? top : low)(u), flat(shape)), 0.0019, 0.0019]
    }),
    on,
    { slot: SLOT.gob, seg: 8, out: ahead, loop: true },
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
