// The way in to the Irving K. Barber Learning Centre's old library, on its west side: the wide steps up from the plaza,
// the landing with its two lamps, the bridge over the sunken yard, and the arched doorway in the wall between the two
// blocks, with the terrace rail above it. What is there is read off photographs (docs/BUILDING.md has the links). How
// big each thing is, and how high the doorway's floor is, is judged by eye from them.
//
// You can walk up the steps and over the bridge: floor() says how high they are, and rails() where the glass stops you.
import {
  across,
  arch,
  band,
  block,
  CAP,
  CUT,
  dressed,
  flat,
  foot,
  framed,
  lights,
  lining,
  pointed,
  shade,
  stone,
  upright,
  windowed,
} from './ikb-stone.js'
import { between, made, rect, sides, TEXTURE } from './kit.js'

const wood = made(TEXTURE.cedar, [1.15, 0.98, 0.7], { seed: 0.2 }),
  paving = made(TEXTURE.concrete, [0.64, 0.65, 0.64], { seed: 0.5 })
const BLACK = [0.03, 0.03, 0.035],
  STEEL = [0.3, 0.31, 0.33],
  LAMP = made(TEXTURE.panel, [1.55, 1.5, 1.32], { accent: [2.4, 1.55, 0.74, 6] }),
  paneGlass = made(TEXTURE.panel, BLACK, { glass: [0.054, 0.078, 0.077], accent: [0, 0, 0, 8] }),
  CARVED = [0.3, 0.29, 0.27],
  SLAB = [0.27, 0.26, 0.24],
  TERRACE = [0.17, 0.19, 0.22]
// The floor of the doorway, the bridge and the landing.
const SILL = 87.7
// The steps: how high and how deep each one is, and how many there are below the landing.
const [RISE, TREAD, STEPS] = [0.167, 0.36, 9]
// The landing: how far west of the blocks' fronts it starts, where the lower steps start, clear of the bays, where its
// front edge is, and half its width.
const [BACK, CLEAR, LIP, HALF] = [0.9, 2.4, 6.6, 7.3]
// Half the width of the bridge, and how far out from the middle each lamp stands.
const [BRIDGE, LAMP_OUT] = [1.9, 3.3]
// The doorway's two arches, one inside the other. The outer one is cut STEP deep into the wall, and the doors stand DEEP
// behind the wall's face.
const OUTER = { half: 2, spring: SILL + 2.82, top: SILL + 3.68 },
  INNER = { half: 1.55, spring: SILL + 2.54, top: SILL + 3.13 },
  [STEP, DEEP] = [0.45, 1.5]

// Centre of the lettering on the band over the wooden doors.
export const westName = ({ MID, PORCH }) => [MID, PORCH - DEEP + 0.065, SILL + 2.135]

// How high the floor is at a spot outside the door, where there is one to stand on: the bridge, the landing, or a step.
export function floor(s, w, { MID, PORCH, FRONT }) {
  const [back, clear, lip] = [FRONT + BACK, FRONT + CLEAR, FRONT + LIP],
    side = Math.abs(s - MID)
  if (w < back) return side <= BRIDGE && w >= PORCH ? SILL : undefined
  const k = Math.max(0, Math.ceil((side - HALF) / TREAD), Math.ceil((w - lip) / TREAD))
  if (k > STEPS || (k && w < clear)) return undefined
  return SILL - k * RISE
}
// Keep adjacent collision posts closer than a player's width.
export function railPosts(a, b) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4)
  return Array.from({ length: n + 1 }, (_, i) => [...between(a, b, i / n), 0.12])
}

// Where you are stopped at the edges of the bridge and the landing, as posts: the glass, and the two lamps.
export function rails({ MID, PORCH, FRONT }) {
  const [back, clear] = [FRONT + BACK, FRONT + CLEAR]
  return [-1, 1].flatMap(way => [
    ...railPosts([MID + way * BRIDGE, PORCH + 0.1], [MID + way * BRIDGE, back]),
    ...railPosts([MID + way * BRIDGE, back], [MID + way * HALF, back]),
    ...railPosts([MID + way * HALF, back], [MID + way * HALF, clear]),
    [MID + way * LAMP_OUT, back + 0.5, 0.45],
  ])
}

export function entrance(kit, at) {
  doorway(kit, at)
  doors(kit, at)
  rail(kit, at)
  steps(kit, at)
  bridge(kit, at)
  for (const way of [-1, 1]) lamp(kit, at.MID + way * LAMP_OUT, at.FRONT + BACK + 0.5)
}

// The wall between the two blocks, with the doorway cut into it: an arch inside an arch, under a stone hood, with a
// buttress and a narrow window each side.
function doorway(kit, { MID, GAP, PORCH, PORCH_TOP }) {
  const [a, b] = [
      [MID - GAP, PORCH],
      [MID + GAP, PORCH],
    ],
    low = foot(kit, a, b),
    opening = shape => ({ s0: GAP - shape.half, s1: GAP + shape.half, y0: SILL, y1: shape.top, spring: shape.spring }),
    jamb = way => {
      const [s0, s1] = [GAP + way * OUTER.half, GAP + way * (OUTER.half + 0.55)].sort((p, q) => p - q)
      return { s0, s1, y0: low, y1: OUTER.top + 0.45, look: dressed }
    },
    slit = d =>
      framed(GAP + d - 0.16, GAP + d + 0.16, SILL + 0.8, SILL + 2.4, lights(0.32, 1.6), [0.15, 0.2, 0.1], { deep: 0.3 })
  windowed(kit, a, b, low, PORCH_TOP + 1.31, stone, [
    { ...opening(OUTER), spring: undefined },
    jamb(-1),
    jamb(1),
    { s0: GAP - OUTER.half, s1: GAP + OUTER.half, y0: OUTER.top, y1: OUTER.top + 0.45, look: dressed },
    ...slit(-4.3),
    ...slit(4.3),
    pierced(GAP, PORCH_TOP, -1),
    pierced(GAP, PORCH_TOP, 1),
  ])
  // The corners it makes with the two blocks.
  shade(kit, a, b, 0, 2.2, low, PORCH_TOP - 0.15, 'left', 1.25)
  shade(kit, a, b, GAP * 2 - 2.2, GAP * 2, low, PORCH_TOP - 0.15, 'right', 1.25)

  pointed(kit, MID - OUTER.half, MID + OUTER.half, PORCH, OUTER.spring, OUTER.top, dressed)
  lining(kit, a, b, opening(OUTER), STEP)
  lining(kit, [MID - GAP, PORCH - STEP], [MID + GAP, PORCH - STEP], opening(INNER), DEEP - STEP)
  // The face between the two arches, with the row of carved blocks on it. What is carved on them is left out.
  const [outer, inner, face] = [arch(OUTER), arch(INNER), PORCH - STEP]
  for (const way of [-1, 1]) {
    const o = t => [MID + way * OUTER.half * (1 - t), face, outer(OUTER.half * (1 - t))],
      i = t => [MID + way * INNER.half * (1 - t), face, inner(INNER.half * (1 - t))],
      put = points => upright(kit, way < 0 ? points : [...points].reverse())
    put([[MID + way * OUTER.half, face, SILL], [MID + way * INNER.half, face, SILL], i(0), o(0)])
    for (let k = 0; k < 6; k++) put([i(k / 6), i((k + 1) / 6), o((k + 1) / 6), o(k / 6)])
  }
  for (const t of [-0.7, -0.38, 0, 0.38, 0.7]) {
    const [xo, xi] = [OUTER.half * t, INNER.half * t],
      [x, y] = [(xo + xi) / 2, (outer(xo) + inner(xi)) / 2]
    kit.box(MID + x - 0.135, MID + x + 0.135, face, face + 0.09, y - 0.135, y + 0.135, CARVED)
    kit.box(MID + x - 0.085, MID + x + 0.085, face + 0.09, face + 0.135, y - 0.085, y + 0.085, CAP)
  }
  // The stone hood over the outer arch, with a square stop at each end.
  const hood = arch({ half: 2.3, spring: OUTER.spring + 0.25, top: OUTER.top + 0.3 }),
    proud = PORCH + 0.14,
    xs = across(2.3)
  for (let k = 0; k + 1 < xs.length; k++) {
    const [p, q] = [xs[k], xs[k + 1]]
    // The lip stands out far enough to shade the arch below it.
    const shadow = (x, drop) => [MID + x, PORCH + 0.014, hood(x) - drop]
    kit.shadow([shadow(p, 0.24), shadow(q, 0.24), shadow(q, 0), shadow(p, 0)], [0, 0, 1.3, 1.3])
    upright(kit, [
      [MID + p, proud, hood(p)],
      [MID + q, proud, hood(q)],
      [MID + q, proud, hood(q) + 0.16],
      [MID + p, proud, hood(p) + 0.16],
    ])
    flat(kit, [
      [MID + p, PORCH, hood(p)],
      [MID + q, PORCH, hood(q)],
      [MID + q, proud, hood(q)],
      [MID + p, proud, hood(p)],
    ])
  }
  for (const way of [-1, 1]) {
    const [s0, s1] = [MID + way * 2.3, MID + way * 2.62].sort((p, q) => p - q)
    kit.box(s0, s1, PORCH, proud + 0.03, hood(2.3) - 0.04, hood(2.3) + 0.28, CAP)
  }
  // Recessed mouldings follow the inner arch.
  for (let i = 1; i < xs.length; i++) {
    const p = (xs[i - 1] * INNER.half) / 2.3,
      q = (xs[i] * INNER.half) / 2.3
    for (const lift of [0.045, 0.14])
      kit.bar([MID + p, face + 0.035, inner(p) + lift], [MID + q, face + 0.035, inner(q) + lift], 0.11, 0.059, CAP)
  }
  // A buttress each side, with a sloping top.
  for (const way of [-1, 1]) {
    const [s0, s1] = [MID + way * 2.95 - 0.45, MID + way * 2.95 + 0.45],
      [front, y0, y1] = [PORCH + 0.55, SILL + 2, SILL + 2.9]
    block(kit, rect(s0, s1, PORCH, front), null, y0, dressed, CAP)
    flat(kit, [
      [s0, front, y0],
      [s1, front, y0],
      [s1, PORCH, y1],
      [s0, PORCH, y1],
    ])
    for (const s of [s0, s1])
      flat(kit, [
        [s, PORCH, y0],
        [s, front, y0],
        [s, PORCH, y1],
      ])
  }
  // The lantern that hangs under the arch.
  const hung = PORCH - 0.8
  for (const x of [-0.14, 0, 0.14])
    kit.bar([MID + x, hung + 0.16, SILL + 2.5], [MID + x, hung + 0.16, SILL + 2.91], 0.018, 0.018, BLACK)
  kit.bar([MID, hung, SILL + 2.95], [MID, hung, INNER.top - 0.02], 0.03, 0.03, BLACK)
  block(kit, rect(MID - 0.15, MID + 0.15, hung - 0.15, hung + 0.15), SILL + 2.5, SILL + 2.9, LAMP, BLACK)
  for (const y of [SILL + 2.46, SILL + 2.9])
    kit.box(MID - 0.17, MID + 0.17, hung - 0.17, hung + 0.17, y, y + 0.05, BLACK)
}

// A flat piece on a wall that faces west, under an arch: from x0 to x1 metres from mid, and from y0 up to top(x).
function under(mid, w, x0, x1, y0, top, draw, n = 4) {
  for (let k = 0; k < n; k++) {
    const [p, q] = [x0 + ((x1 - x0) * k) / n, x0 + ((x1 - x0) * (k + 1)) / n],
      points = [
        [mid + p, w, y0],
        [mid + q, w, y0],
        [mid + q, w, top(q)],
        [mid + p, w, top(p)],
      ].filter((c, i) => i < 2 || c[2] > y0 + 1e-6)
    if (points.length > 2) draw(points)
  }
}

// The wooden doors at the back of the doorway: two leaves with a narrow light each side, and glass under the arch above
// them. The name on the band is drawn by posters.js.
function doors(kit, { MID, PORCH }) {
  const w = PORCH - DEEP,
    [a, b] = [
      [MID - INNER.half, w],
      [MID + INNER.half, w],
    ],
    top = arch(INNER),
    glass = w + 0.05,
    pane = (x0, x1, y0, y1) => kit.wall([MID + x0, glass], [MID + x1, glass], SILL + y0, SILL + y1, paneGlass)
  kit.wall(a, b, SILL, INNER.spring, wood)
  under(MID, w, -INNER.half, INNER.half, INNER.spring, top, points => upright(kit, points, wood), 8)
  for (const [x0, x1, n] of [
    [-0.7, 0.7, 4],
    [-1.32, -0.84, 2],
    [0.84, 1.32, 2],
  ])
    under(
      MID,
      glass,
      x0,
      x1,
      INNER.spring + 0.08,
      x => Math.max(INNER.spring + 0.1, top(x) - 0.1),
      points => upright(kit, points, paneGlass),
      n,
    )
  for (const [y0, y1] of [
    [0.29, 0.65],
    [0.75, 1.46],
    [1.56, 1.87],
  ])
    for (const [x0, x1] of [
      [-1.42, -1.08],
      [-0.88, -0.5],
      [-0.42, -0.06],
    ]) {
      pane(x0, x1, y0, y1)
      pane(-x1, -x0, y0, y1)
    }
  kit.strip([MID - 1.39, glass], [MID + 1.39, glass], SILL + 2, SILL + 2.27, BLACK)
  kit.strip([MID - 0.012, glass], [MID + 0.012, glass], SILL + 0.05, SILL + 2.05, BLACK)
  for (const x of [-0.1, 0.1])
    kit.box(MID + x - 0.02, MID + x + 0.02, glass, glass + 0.06, SILL + 0.95, SILL + 1.25, BLACK)
  // The doors are deep in the wall, so they are in its shade, most of all under the arch.
  shade(kit, a, b, 0, INNER.half * 2, SILL, INNER.top, 'all', 0.9)
  shade(kit, a, b, 0, INNER.half * 2, SILL + 1.2, INNER.top, 'top', 1.3)
}

// One of the two pierced stone panels in the terrace rail, as a hole in the wall the doorway is in.
const pierced = (mid, terrace, way) => {
  const [s0, s1] = [mid + way * 1.9, mid + way * 4.6].sort((p, q) => p - q)
  return { s0, s1, y0: terrace + 0.06, y1: terrace + 1.1 }
}
// The terrace over the doorway and the stone rail along its front: a pierced panel each side, and the shield in the
// middle under a low gable. The arms that are carved on the shield are left out.
function rail(kit, { MID, GAP, PORCH, PORCH_TOP, HALL }) {
  const [a, b] = [
      [MID - GAP, PORCH],
      [MID + GAP, PORCH],
    ],
    top = PORCH_TOP + 1.31
  kit.lid(rect(MID - GAP, MID + GAP, HALL, PORCH), PORCH_TOP, TERRACE)
  band(kit, MID - GAP + 0.7, MID + GAP - 0.7, PORCH, PORCH_TOP + 1.1, top)
  band(kit, MID - GAP + 0.7, MID + GAP - 0.7, PORCH, PORCH_TOP - 0.19, PORCH_TOP + 0.05)
  for (const way of [-1, 1]) {
    const x = MID + way * 3.34
    kit.box(x - 1.4, x + 1.4, PORCH, PORCH + 0.16, top, top + 0.08, CUT)
    shade(kit, a, b, x - MID + GAP - 1.4, x - MID + GAP + 1.4, PORCH_TOP - 0.55, PORCH_TOP - 0.19, 'top', 1.35)
  }
  for (const way of [-1, 1]) {
    const h = pierced(GAP, PORCH_TOP, way),
      s = k => MID - GAP + h.s0 + ((h.s1 - h.s0) * k) / 3,
      v = PORCH - 0.1
    lining(kit, a, b, h, 0.22)
    for (let k = 0; k < 3; k++) {
      const lo = h.y1 - 0.56
      kit.bar([s(k), v, lo], [s(k + 1), v, h.y1], 0.18, 0.13, CAP)
      kit.bar([s(k), v, h.y1], [s(k + 1), v, lo], 0.18, 0.13, CAP)
      if (k) kit.bar([s(k), v, h.y0], [s(k), v, h.y1], 0.15, 0.12, CAP)
    }
  }
  upright(
    kit,
    [
      [MID - 2.4, PORCH, top],
      [MID + 2.4, PORCH, top],
      [MID, PORCH, top + 0.5],
    ],
    stone,
  )
  band(kit, MID - 2.4, MID, PORCH, [top, top + 0.5], [top + 0.16, top + 0.66])
  band(kit, MID, MID + 2.4, PORCH, [top + 0.5, top], [top + 0.66, top + 0.16])
  for (const way of [-1, 1]) {
    kit.bar([MID, PORCH + 0.15, top + 0.67], [MID + way * 2.4, PORCH + 0.15, top + 0.17], 0.28, 0.1, CUT)
    kit.box(MID + way * 0.59 - 0.105, MID + way * 0.59 + 0.105, PORCH, PORCH + 0.15, top - 0.68, top + 0.21, CARVED)
  }
  kit.box(MID - 0.49, MID + 0.49, PORCH, PORCH + 0.235, top + 0.16, top + 0.26, CUT)
  const [point, shoulder, head, proud] = [top - 0.8, top - 0.4, top + 0.28, PORCH + 0.1]
  // The shield is cut from one stone, so no mortar joint crosses it.
  const shield = made(TEXTURE.panel, CARVED)
  upright(
    kit,
    [
      [MID - 0.42, proud, shoulder],
      [MID + 0.42, proud, shoulder],
      [MID + 0.42, proud, head],
      [MID - 0.42, proud, head],
    ],
    shield,
  )
  upright(
    kit,
    [
      [MID - 0.42, proud, shoulder],
      [MID, proud, point],
      [MID + 0.42, proud, shoulder],
    ],
    shield,
  )
}

// The long slabs have no vertices near the feet of the rails or the lamps.
// Fade out from the contact line across the paving, staying on this tread.
function contact(kit, a, b, offset, y, depth) {
  const p = ([s, w], k) => [s + offset[0] * k, w + offset[1] * k, y + 0.008]
  kit.shadow([p(a, 0), p(b, 0), p(b, 1), p(a, 1)], [depth, depth, 0, 0])
}

// The steps: the landing, and below it steps that get wider and reach further out, on three sides.
function steps(kit, { MID, FRONT }) {
  const [back, clear, lip] = [FRONT + BACK, FRONT + CLEAR, FRONT + LIP],
    level = k => rect(MID - HALF - k * TREAD, MID + HALF + k * TREAD, k ? clear : back, lip + k * TREAD)
  for (let k = 0; k <= STEPS; k++) {
    const y = SILL - k * RISE
    if (k) {
      const [[left], [right], [, edge]] = level(k - 1)
      contact(kit, [left, edge], [right, edge], [0, 0.18], y, 1.05)
      for (const [s, side] of [
        [left, -1],
        [right, 1],
      ])
        contact(kit, [s, clear], [s, edge], [side * 0.18, 0], y, 1.05)
    }
    for (const [a, b] of sides(level(k))) {
      kit.wall(a, b, k < STEPS ? y - RISE : foot(kit, a, b), y, paving)
      if (k === STEPS || (a[1] === b[1] && a[1] < lip)) continue
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      shade(kit, a, b, 0, len, y - RISE, y - 0.034, 'all', 0.98)
      shade(kit, a, b, 0, len, y - 0.115, y - 0.034, 'top', 1.15)
      kit.bar([...a, y - 0.018], [...b, y - 0.018], 0.075, 0.036, SLAB)
    }
    flat(
      kit,
      [...level(k)].reverse().map(p => [...p, y]),
      paving,
    )
  }
  // The back of the landing goes down into the sunken yard.
  for (const [a, b] of sides(rect(MID - HALF, MID + HALF, back, clear)))
    if (a[1] !== clear || b[1] !== clear) kit.wall(a, b, foot(kit, a, b), SILL - RISE, paving)
  // A short shadow around the plinth of each lamp, clipped at the back of the landing.
  for (const side of [-1, 1]) {
    const s = MID + side * LAMP_OUT
    contact(kit, [s - 0.46, back + 0.91], [s + 0.46, back + 0.91], [0, 0.48], SILL, 1.25)
    for (const sign of [-1, 1]) {
      const x = s + sign * 0.42
      contact(kit, [x, back + 0.1], [x, back + 0.9], [sign * 0.42, 0], SILL, 1.15)
    }
  }
  // Four steel handrails.
  for (const x of [-5.8, -2.2, 2.2, 5.8]) {
    const s = MID + x,
      [w0, w1] = [lip - 0.25, lip + STEPS * TREAD - 0.1],
      [y0, y1] = [SILL, SILL - STEPS * RISE]
    for (const side of [-1, 1]) contact(kit, [s, w0 - 0.18], [s, w0 + 0.14], [side * 0.12, 0], y0, 0.87)
    kit.bar([s, w0, y0 + 0.92], [s, w1, y1 + 0.92], 0.05, 0.05, STEEL)
    kit.bar([s, w0, y0], [s, w0, y0 + 0.92], 0.045, 0.045, STEEL)
    kit.bar([s, w1, y1], [s, w1, y1 + 0.92], 0.045, 0.045, STEEL)
  }
}

// The bridge from the landing to the doorway, and the glass along it and along the back of the landing.
function bridge(kit, { MID, PORCH, FRONT }) {
  const back = FRONT + BACK,
    ring = rect(MID - BRIDGE, MID + BRIDGE, PORCH, back),
    glass = (p, q) => {
      kit.clear(p, q, SILL + 0.04, SILL + 1, [0.34, 0.63, 0.52, 0.32])
      kit.bar([...p, SILL + 1.03], [...q, SILL + 1.03], 0.05, 0.05, STEEL)
    }
  contact(kit, [MID - BRIDGE, PORCH], [MID + BRIDGE, PORCH], [0, 1.22], SILL, 1.22)
  for (const side of [-1, 1]) {
    const s = MID + side * (BRIDGE - 0.05)
    contact(kit, [s, PORCH], [s, back], [-side * 0.27, 0], SILL, 0.92)
    contact(kit, [s, back], [MID + side * HALF, back], [0, 0.52], SILL, 0.92)
  }
  kit.slab(ring, SILL - 0.35, SILL, SLAB, { top: null })
  flat(
    kit,
    [...ring].reverse().map(p => [...p, SILL]),
    paving,
  )
  for (const way of [-1, 1]) {
    glass([MID + way * (BRIDGE - 0.05), PORCH + 0.05], [MID + way * (BRIDGE - 0.05), back])
    glass([MID + way * (BRIDGE - 0.05), back + 0.05], [MID + way * (HALF - 0.05), back + 0.05])
    glass([MID + way * (HALF - 0.05), back + 0.05], [MID + way * (HALF - 0.05), FRONT + CLEAR])
  }
}

// A black lamp post on a round block of stone, with one lantern.
function lamp(kit, s, w) {
  const y = SILL,
    round = Array.from({ length: 8 }, (_, i) => {
      const turn = ((i + 0.5) * Math.PI) / 4
      return [s + Math.cos(turn) * 0.46, w + Math.sin(turn) * 0.46]
    })
  block(kit, round, y, y + 0.8, { ...stone, tint: [0.23, 0.2, 0.13] }, CUT)
  kit.slab(round, y + 0.8, y + 0.92, CARVED)
  kit.box(s - 0.13, s + 0.13, w - 0.13, w + 0.13, y + 0.85, y + 1.3, BLACK)
  kit.bar([s, w, y + 1.3], [s, w, y + 3.45], 0.1, 0.1, BLACK)
  for (const side of [-1, 1]) {
    kit.bar([s + side * 0.115, w, y + 1.09], [s + side * 0.115, w, y + 3.25], 0.024, 0.029, BLACK)
    kit.bar([s + side * 0.115, w, y + 3.25], [s, w, y + 3.41], 0.025, 0.03, BLACK)
  }
  for (const h of [1.3, 2.95, 3.32]) kit.box(s - 0.13, s + 0.13, w - 0.09, w + 0.09, y + h, y + h + 0.064, BLACK)
  const ring = (r, h) =>
    Array.from({ length: 8 }, (_, i) => [
      s + r * Math.sin((i * Math.PI) / 4),
      w + r * Math.cos((i * Math.PI) / 4),
      y + h,
    ])
  const base = ring(0.203, 3.45),
    rim = ring(0.27, 4.06)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    upright(kit, [base[i], base[j], rim[j], rim[i]], LAMP)
    kit.face([rim[i], rim[j], [s, w, y + 4.32]], BLACK)
    kit.bar(base[i], rim[i], 0.021, 0.021, BLACK)
    kit.bar(base[i], base[j], 0.035, 0.056, BLACK)
    kit.bar(rim[i], rim[j], 0.036, 0.04, BLACK)
  }
  kit.bar([s, w, y + 4.32], [s, w, y + 4.5], 0.04, 0.04, BLACK)
}
