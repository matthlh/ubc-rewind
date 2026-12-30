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
import { made, rect, sides, TEXTURE } from './kit.js'

const wood = made(TEXTURE.cedar, [1.15, 0.98, 0.7], { seed: 0.2 }),
  paving = made(TEXTURE.concrete, [0.8, 0.79, 0.76], { seed: 0.5 })
const BLACK = [0.03, 0.03, 0.035],
  STEEL = [0.3, 0.31, 0.33],
  LAMP = [1, 0.93, 0.76],
  PANE = [0.06, 0.09, 0.11],
  CARVED = [0.3, 0.29, 0.27],
  SLAB = [0.42, 0.42, 0.41],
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
const OUTER = { half: 2, spring: SILL + 2.35, top: SILL + 3.75 },
  INNER = { half: 1.55, spring: SILL + 2.3, top: SILL + 3.3 },
  [STEP, DEEP] = [0.45, 1.5]

// How high the floor is at a spot outside the door, where there is one to stand on: the bridge, the landing, or a step.
export function floor(s, w, { MID, PORCH, FRONT }) {
  const [back, clear, lip] = [FRONT + BACK, FRONT + CLEAR, FRONT + LIP],
    side = Math.abs(s - MID)
  if (w < back) return side <= BRIDGE && w >= PORCH ? SILL : undefined
  const k = Math.max(0, Math.ceil((side - HALF) / TREAD), Math.ceil((w - lip) / TREAD))
  if (k > STEPS || (k && w < clear)) return undefined
  return SILL - k * RISE
}
// Where you are stopped at the edges of the bridge and the landing, as posts: the glass, and the two lamps.
export function rails({ MID, PORCH, FRONT }) {
  const [back, clear] = [FRONT + BACK, FRONT + CLEAR],
    row = (a, b) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4)
      return Array.from({ length: n + 1 }, (_, i) => [...[0, 1].map(j => a[j] + ((b[j] - a[j]) * i) / n), 0.12])
    }
  return [-1, 1].flatMap(way => [
    ...row([MID + way * BRIDGE, PORCH + 0.1], [MID + way * BRIDGE, back]),
    ...row([MID + way * BRIDGE, back], [MID + way * HALF, back]),
    ...row([MID + way * HALF, back], [MID + way * HALF, clear]),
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
  windowed(kit, a, b, low, PORCH_TOP + 0.9, stone, [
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
    kit.box(MID + x - 0.1, MID + x + 0.1, face, face + 0.05, y - 0.1, y + 0.1, CARVED)
  }
  // The stone hood over the outer arch, with a square stop at each end.
  const hood = arch({ half: 2.3, spring: OUTER.spring + 0.25, top: OUTER.top + 0.3 }),
    proud = PORCH + 0.14,
    xs = across(2.3)
  for (let k = 0; k + 1 < xs.length; k++) {
    const [p, q] = [xs[k], xs[k + 1]]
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
  kit.bar([MID, hung, SILL + 2.95], [MID, hung, INNER.top - 0.02], 0.03, 0.03, BLACK)
  kit.box(MID - 0.15, MID + 0.15, hung - 0.15, hung + 0.15, SILL + 2.5, SILL + 2.9, LAMP)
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
// them. The name of the building that is on the band over the doors is left out.
function doors(kit, { MID, PORCH }) {
  const w = PORCH - DEEP,
    [a, b] = [
      [MID - INNER.half, w],
      [MID + INNER.half, w],
    ],
    top = arch(INNER),
    glass = w + 0.05,
    pane = (x0, x1, y0, y1) => kit.strip([MID + x0, glass], [MID + x1, glass], SILL + y0, SILL + y1, PANE)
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
      points => kit.face(points, PANE),
      n,
    )
  for (const [y0, y1] of [
    [0.22, 0.62],
    [0.74, 1.34],
    [1.46, 1.92],
  ])
    for (const [x0, x1] of [
      [-1.42, -1.08],
      [-0.88, -0.5],
      [-0.42, -0.06],
    ]) {
      pane(x0, x1, y0, y1)
      pane(-x1, -x0, y0, y1)
    }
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
  return { s0, s1, y0: terrace + 0.2, y1: terrace + 0.68 }
}
// The terrace over the doorway and the stone rail along its front: a pierced panel each side, and the shield in the
// middle under a low gable. The arms that are carved on the shield are left out.
function rail(kit, { MID, GAP, PORCH, PORCH_TOP, HALL }) {
  const [a, b] = [
      [MID - GAP, PORCH],
      [MID + GAP, PORCH],
    ],
    top = PORCH_TOP + 0.9
  kit.lid(rect(MID - GAP, MID + GAP, HALL, PORCH), PORCH_TOP, TERRACE)
  band(kit, MID - GAP + 0.7, MID + GAP - 0.7, PORCH, PORCH_TOP + 0.7, top)
  band(kit, MID - GAP + 0.7, MID + GAP - 0.7, PORCH, PORCH_TOP - 0.15, PORCH_TOP + 0.1)
  for (const way of [-1, 1]) {
    const h = pierced(GAP, PORCH_TOP, way),
      s = k => MID - GAP + h.s0 + ((h.s1 - h.s0) * k) / 3,
      v = PORCH - 0.1
    lining(kit, a, b, h, 0.22)
    for (let k = 0; k < 3; k++) {
      kit.bar([s(k), v, h.y0], [s(k + 1), v, h.y1], 0.07, 0.07, CAP)
      kit.bar([s(k), v, h.y1], [s(k + 1), v, h.y0], 0.07, 0.07, CAP)
      if (k) kit.bar([s(k), v, h.y0], [s(k), v, h.y1], 0.09, 0.09, CAP)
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
  const [point, shoulder, head, proud] = [top - 0.8, top - 0.4, top + 0.28, PORCH + 0.1]
  upright(kit, [
    [MID - 0.42, proud, shoulder],
    [MID + 0.42, proud, shoulder],
    [MID + 0.42, proud, head],
    [MID - 0.42, proud, head],
  ])
  upright(kit, [
    [MID - 0.42, proud, shoulder],
    [MID, proud, point],
    [MID + 0.42, proud, shoulder],
  ])
}

// The steps: the landing, and below it steps that get wider and reach further out, on three sides.
function steps(kit, { MID, FRONT }) {
  const [back, clear, lip] = [FRONT + BACK, FRONT + CLEAR, FRONT + LIP],
    level = k => rect(MID - HALF - k * TREAD, MID + HALF + k * TREAD, k ? clear : back, lip + k * TREAD)
  for (let k = 0; k <= STEPS; k++) {
    const y = SILL - k * RISE
    for (const [a, b] of sides(level(k))) kit.wall(a, b, k < STEPS ? y - RISE : foot(kit, a, b), y, paving)
    flat(
      kit,
      [...level(k)].reverse().map(p => [...p, y]),
      paving,
    )
  }
  // The back of the landing goes down into the sunken yard.
  for (const [a, b] of sides(rect(MID - HALF, MID + HALF, back, clear)))
    if (a[1] !== clear || b[1] !== clear) kit.wall(a, b, foot(kit, a, b), SILL - RISE, paving)
  // Four steel handrails.
  for (const x of [-5.8, -2.2, 2.2, 5.8]) {
    const s = MID + x,
      [w0, w1] = [lip - 0.25, lip + STEPS * TREAD - 0.1],
      [y0, y1] = [SILL, SILL - STEPS * RISE]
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
      kit.clear(p, q, SILL + 0.04, SILL + 1)
      kit.bar([...p, SILL + 1.03], [...q, SILL + 1.03], 0.05, 0.05, STEEL)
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
  block(kit, round, y, y + 0.85, dressed, CAP)
  kit.box(s - 0.13, s + 0.13, w - 0.13, w + 0.13, y + 0.85, y + 1.3, BLACK)
  kit.bar([s, w, y + 1.3], [s, w, y + 3.45], 0.1, 0.1, BLACK)
  kit.box(s - 0.2, s + 0.2, w - 0.2, w + 0.2, y + 3.45, y + 3.52, BLACK)
  kit.box(s - 0.16, s + 0.16, w - 0.16, w + 0.16, y + 3.52, y + 4.02, LAMP)
  for (const [a, b] of sides(rect(s - 0.24, s + 0.24, w - 0.24, w + 0.24)))
    kit.face(
      [
        [...a, y + 4.02],
        [...b, y + 4.02],
        [s, w, y + 4.32],
      ],
      BLACK,
    )
  kit.bar([s, w, y + 4.32], [s, w, y + 4.5], 0.04, 0.04, BLACK)
}
