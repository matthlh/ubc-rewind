// Draws the buildings you can walk into from their tables in inside-data.js. The outside goes in with the rest of campus.
// The inside is one mesh with its light worked out once, here, from the lamps and the windows. Only sums and lists of
// triangles: inside.js turns them into meshes.
import { QUAD } from '../engine/maths.js'
import { cutOut, hit } from './inside-logic.js'

const HEAD = 2.2 // top of a doorway, unless its table says otherwise
const within = ([x0, x1, z0, z1], x, z) => x > x0 && x < x1 && z > z0 && z < z1
const linear = hex =>
  [16, 8, 0].map(s => {
    const v = ((hex >> s) & 255) / 255
    return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
// The faces of a box: corners as [x, y, z] picks of low (0) and high (1), going round as you look at that face.
const FACES = [
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], // prettier-ignore
  [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]], // prettier-ignore
  [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], // prettier-ignore
  [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]], // prettier-ignore
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], // prettier-ignore
  [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]], // prettier-ignore
]
const boxFaces = (x0, x1, y0, y1, z0, z1) =>
  FACES.map(([n, cs]) => ({ n, c: cs.map(([i, j, k]) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0]) }))
// A flat upright piece facing s, n, e or w, at one place, running from a to b.
const upright = (face, at, a, b, y0, y1) =>
  ({
    s: { n: [0, 0, 1], c: [[a, y0, at], [b, y0, at], [b, y1, at], [a, y1, at]] }, // prettier-ignore
    n: { n: [0, 0, -1], c: [[b, y0, at], [a, y0, at], [a, y1, at], [b, y1, at]] }, // prettier-ignore
    e: { n: [1, 0, 0], c: [[at, y0, b], [at, y0, a], [at, y1, a], [at, y1, b]] }, // prettier-ignore
    w: { n: [-1, 0, 0], c: [[at, y0, a], [at, y0, b], [at, y1, b], [at, y1, a]] }, // prettier-ignore
  })[face]

/* ---------- The outside ---------- */
// [colour, kind of surface in roof.js, how its lines run]
const PLAIN = 0,
  SMOOTH = 3,
  BOARDS = 4,
  LINED = 5
const MADE = {
  cedar: [linear(0xa86f3e), BOARDS, 'boards'],
  metal: [linear(0x74797d), LINED, 'ribs'],
  concrete: [linear(0x7d7b76), SMOOTH, 'flat'],
  roof: [linear(0x4b4f52), SMOOTH, 'flat'],
  deck: [linear(0xb98a55), LINED, 'ribs'],
  timber: [linear(0xb67a3e), PLAIN],
  trim: [linear(0x5d6468), PLAIN],
  bar: [linear(0xb4b9bb), PLAIN],
  door: [linear(0x6c7276), PLAIN],
  pane: [linear(0x26343c), LINED, 'none'],
  paving: [linear(0x89847a), PLAIN],
}
// Adds a building's outside to the campus roof mesh, so it is drawn and shaded along with everything else.
export function dressOutside(roof, b, land) {
  const inn = b.indoors,
    table = inn.table,
    top = b.height + 6
  const face = ({ n, c }, made) => {
    const [colour, kind, run] = MADE[made],
      [nx, nz] = inn.way(n[0], n[2]),
      points = c.map(([x, y, z]) => {
        const [wx, wz] = inn.out(x, z)
        return [wx, inn.y + y, wz]
      }),
      // Boards lie flat, one every 15 cm. Ribs stand up, one every 22 cm.
      uv = c.map(([x, y, z]) => {
        const along = Math.abs(n[0]) > 0.5 ? z : x
        if (run === 'boards') return [along * 0.12, y]
        if (run === 'ribs') return [along * 2, Math.abs(n[1]) > 0.5 ? z : y]
        if (run === 'none') return [0.225, 0]
        return [along, Math.abs(n[1]) > 0.5 ? z : y]
      })
    for (const i of QUAD) {
      roof.position.push(...points[i])
      roof.normal.push(nx, n[1], nz)
      roof.uv.push(...uv[i])
      roof.color.push(...colour)
      roof.aRoof.push(kind, 0.3)
      roof.aYear.push(b.year)
      roof.aTop.push(top)
    }
  }
  const box = (made, x0, x1, z0, z1, y0, y1) => boxFaces(x0, x1, y0, y1, z0, z1).forEach(f => face(f, made))
  for (const [made, way, at, from, to, y0, y1] of table.skin) {
    face(upright(way, at, from, to, y0, y1), made)
    if (made !== 'pane') continue
    // A frame round the window, and bars across a long one.
    const n = Math.max(1, Math.round((to - from) / 1.3)),
      out = way === 's' || way === 'e' ? 0.03 : -0.03,
      strip = (a, b, p, q) => face(upright(way, at + out, a, b, p, q), 'trim')
    for (let i = 0; i <= n; i++) strip(from + ((to - from) * i) / n - 0.03, from + ((to - from) * i) / n + 0.03, y0, y1)
    strip(from, to, y0 - 0.04, y0 + 0.03)
    strip(from, to, y1 - 0.03, y1 + 0.04)
  }
  for (const [made, ...size] of table.blocks) box(made, ...size)
  // The bars of the big windows.
  for (const g of table.glass) {
    const east = g.face === 'e',
      put = (a0, a1, y0, y1, deep) =>
        east
          ? box('bar', g.at - deep, g.at + 0.02, a0, a1, y0, y1)
          : box('bar', a0, a1, g.at - deep, g.at + 0.02, y0, y1)
    for (let i = 0; i <= g.across; i++) {
      const a = g.from + ((g.to - g.from) * i) / g.across
      put(a - 0.03, a + 0.03, 0, g.high, i % 3 ? 0.12 : 0.18)
    }
    // What the glass stands on, down into the ground.
    for (const [a, b] of g.door
      ? [
          [g.from, g.door[0]],
          [g.door[1], g.to],
        ]
      : [[g.from, g.to]])
      put(a, b, -1, 0.07, 0.14)
    for (const y of table.bars)
      for (const [a, b] of g.door && y < g.head - 0.1
        ? [
            [g.from, g.door[0]],
            [g.door[1], g.to],
          ]
        : [[g.from, g.to]])
        put(a, b, y - 0.025, y + 0.025, 0.1)
  }
  // The ramps outside the doors. They lie where your feet do.
  for (const {
    gap: [, x1, z0, z1],
  } of inn.exits) {
    const xs = [-0.1, 0.3, 0.6, 0.9, 1.2, 1.5].map(v => x1 + v),
      zs = [z0 - 0.45, z0 - 0.22, z0, (z0 + z1) / 2, z1, z1 + 0.22, z1 + 0.45],
      at = (x, z) => [x, land.at(...inn.out(x, z)) - inn.y, z]
    for (let i = 0; i + 1 < xs.length; i++)
      for (let j = 0; j + 1 < zs.length; j++)
        face(
          { n: [0, 1, 0], c: [at(xs[i], zs[j + 1]), at(xs[i + 1], zs[j + 1]), at(xs[i + 1], zs[j]), at(xs[i], zs[j])] },
          'paving',
        )
  }
}

/* ---------- The inside ---------- */
// One picture holds the floor, the words and a patch of white for everything else.
export const SHEET = {
  wide: 2048,
  high: 1024,
  metre: 64,
  z: -0.1,
  words: [1696, 0, 344, 960],
  white: [1700, 970, 330, 44],
  // Patches with a pattern, under the floor.
  planks: [0, 884, 180, 134],
  relief: [190, 884, 480, 134],
  blue: [680, 884, 420, 134],
  panel: [1110, 884, 240, 134],
  timber: [1360, 884, 240, 134],
}
const PAINT = {
  white: linear(0xe9e8e3),
  grey: linear(0xa9a8a4),
  tiles: linear(0xf1f1ee),
  timber: linear(0xb87436),
  concrete: linear(0x74787c),
  upper: linear(0x77766f),
  navy: linear(0x2a3a5e),
  dark: linear(0x25282b),
  black: linear(0x16181a),
  steel: linear(0xb9bdc0),
  table: linear(0xe2e3e1),
  olive: linear(0x97a03a),
  blue: linear(0x26406e),
  plum: linear(0x7a2442),
  bin: linear(0x2f62a8),
  cork: linear(0x7d6a55),
  duct: linear(0xb9c0ba),
  glassy: linear(0xa9cfc0),
  green: linear(0x2f6b45),
  lamp: linear(0xfff6e4),
  screen: linear(0x0e1114),
  skirt: linear(0x55595c),
  unseen: linear(0x64747e),
  red: linear(0xb3231c),
  lime: linear(0x8fc34a),
  pink: linear(0xe07a7a),
  yellow: linear(0xe8d44d),
  sky: linear(0x4f86c6),
}
const KINDS = {
  // Everything faces -z, stands on the floor at y = 0 and is drawn with box(colour, x0, x1, y0, y1, z0, z1).
  chair(box, long, disc, word, turned) {
    box('olive', -0.25, 0.25, 0.42, 0.49, -0.25, 0.23)
    box('black', -0.24, 0.24, 0.39, 0.42, -0.23, 0.22)
    box('olive', -0.22, 0.22, 0.6, 1, 0.22, 0.26)
    box('black', -0.24, 0.24, 0.57, 1.02, 0.26, 0.29)
    box('black', -0.04, 0.04, 0.4, 0.6, 0.27, 0.3)
    for (const s of [-1, 1]) {
      box('steel', s * 0.29 - 0.015, s * 0.29 + 0.015, 0.42, 0.66, -0.02, 0.02)
      box('black', s * 0.29 - 0.03, s * 0.29 + 0.03, 0.66, 0.69, -0.14, 0.14)
    }
    box('steel', -0.03, 0.03, 0.1, 0.39, -0.03, 0.03)
    // Five feet on wheels
    for (let i = 0; i < 5; i++) {
      const foot = turned(i * 72)
      foot('black', -0.022, 0.022, 0.055, 0.09, -0.3, -0.02)
      foot('dark', -0.025, 0.025, 0, 0.055, -0.31, -0.25)
    }
  },
  sofa: (box, long) => soft(box, long, 'blue'),
  armchair: box => soft(box, 0.84, 'blue'),
  'black armchair': box => soft(box, 0.84, 'black'),
  'plum chair': box => stackable(box, 'plum', 'black'),
  'navy chair': box => stackable(box, 'navy', 'navy'),
  stool(box) {
    box('dark', -0.2, 0.2, 0.72, 0.77, -0.2, 0.18)
    box('dark', -0.2, 0.2, 0.92, 1.16, 0.18, 0.21)
    for (const x of [-0.2, 0.2]) {
      box('steel', x - 0.012, x + 0.012, 0, 0.72, -0.2, -0.176)
      box('steel', x - 0.012, x + 0.012, 0, 1.1, 0.18, 0.204)
      box('steel', x - 0.01, x + 0.01, 0.26, 0.28, -0.2, 0.2)
    }
    box('steel', -0.2, 0.2, 0.26, 0.28, -0.2, -0.18)
  },
  'long table'(box, long) {
    const h = long / 2
    box('table', -h, h, 0.71, 0.74, -0.5, 0.5)
    for (const x of [-h + 0.45, h - 0.45]) {
      box('steel', x - 0.03, x + 0.03, 0.06, 0.71, -0.2, 0.2)
      box('black', x - 0.035, x + 0.035, 0, 0.06, -0.42, 0.42)
    }
    box('black', -0.16, 0.16, 0.741, 0.746, -0.06, 0.06)
  },
  'wide table'(box, long, disc) {
    disc('black', 0.75, 0.705, 0.73)
    disc('table', 0.74, 0.73, 0.74)
    box('black', -0.035, 0.035, 0.05, 0.71, -0.035, 0.035)
    box('black', -0.42, 0.42, 0, 0.05, -0.035, 0.035)
    box('black', -0.035, 0.035, 0, 0.05, -0.42, 0.42)
  },
  'low table'(box, long) {
    const h = long / 2
    box('table', -h, h, 0.38, 0.42, -0.38, 0.38)
    for (const x of [-h + 0.06, h - 0.06])
      for (const z of [-0.32, 0.32]) box('steel', x - 0.016, x + 0.016, 0, 0.38, z - 0.016, z + 0.016)
  },
  'round table'(box, long, disc) {
    disc('table', 0.55, 0.71, 0.74)
    box('black', -0.035, 0.035, 0.05, 0.71, -0.035, 0.035)
    box('black', -0.4, 0.4, 0, 0.05, -0.03, 0.03)
    box('black', -0.03, 0.03, 0, 0.05, -0.4, 0.4)
  },
  bar(box, long) {
    const h = long / 2
    box('panel', -h, h, 0.13, 1.03, -0.26, 0.26)
    box('white', -h, h, 0, 0.13, -0.24, 0.26)
    box('dark', -h, h, 1.03, 1.08, -0.34, 0.32)
  },
  // Cupboards under a long top, and two microwaves in a tall cupboard at the end by the pillar.
  kitchen(box, long) {
    const h = long / 2,
      end = -h + 0.52
    box('panel', -h, h, 0, 0.88, -0.26, 0.28)
    box('dark', -h, h, 0.88, 0.92, -0.3, 0.28)
    box('panel', end, end + 0.72, 1.62, 2.42, -0.2, 0.28)
    for (const y of [0.93, 1.27]) {
      box('steel', end + 0.08, end + 0.64, y, y + 0.31, -0.18, 0.2)
      box('screen', end + 0.12, end + 0.46, y + 0.05, y + 0.26, -0.185, -0.18)
    }
  },
  bin(box, long, disc) {
    disc('black', 0.23, 0, 0.74, 12)
    disc('black', 0.21, 0.74, 0.86, 12)
    disc('black', 0.14, 0.86, 0.95, 12)
  },
  'wheeled bins'(box) {
    ;['black', 'bin'].forEach((c, i) => {
      const x = i * 0.56 - 0.54
      box(c, x + 0.03, x + 0.49, 0.06, 0.92, -0.24, 0.26)
      box(c, x, x + 0.52, 0.92, 0.99, -0.28, 0.3)
    })
  },
  'low screen'(box) {
    box('black', -0.55, 0.55, 0.45, 1.05, -0.04, 0.04)
    box('screen', -0.51, 0.51, 0.49, 1.01, -0.044, -0.04)
    box('dark', -0.4, 0.4, 0, 0.45, -0.16, 0.16)
  },
  'striped bench'(box) {
    box('panel', -0.5, 0.5, 0, 0.34, -0.26, 0.28)
    for (let i = 0; i < 12; i++)
      box(i % 2 ? 'dark' : 'cork', -0.5 + i / 12, -0.5 + (i + 1) / 12, 0.34, 0.46, -0.28, 0.28)
  },
  // These hang on a wall behind them, at z = 0.
  screen(box) {
    box('black', -0.74, 0.74, 1.12, 1.96, -0.06, -0.02)
    box('screen', -0.71, 0.71, 1.15, 1.93, -0.063, -0.06)
  },
  whiteboard(box, long) {
    const h = long / 2
    box('steel', -h - 0.03, h + 0.03, 0.87, 2.03, -0.012, 0)
    box('tiles', -h, h, 0.9, 2, -0.015, -0.012)
    box('steel', -h, h, 0.86, 0.88, -0.07, -0.01)
  },
  sockets(box) {
    for (const x of [-1, 0, 1]) box('tiles', x * 0.9 - 0.06, x * 0.9 + 0.06, 0.36, 0.46, -0.01, 0)
  },
  exit(box, long, disc, word) {
    box('white', -0.2, 0.2, 2.36, 2.58, -0.07, 0)
    word('EXIT', 0, 2.47, -0.072, 0.38, 0.6)
  },
}

// Square blue seats with steel feet, long metres across.
function soft(box, long, c) {
  const h = long / 2,
    n = Math.max(1, Math.round((long - 0.3) / 0.62)),
    w = (long - 0.2) / n
  box(c, -h, h, 0.13, 0.3, -0.41, 0.42)
  for (let i = 0; i < n; i++) {
    const x = -h + 0.1 + w * i
    box(c, x + 0.008, x + w - 0.008, 0.3, 0.44, -0.41, 0.24)
    box(c, x + 0.008, x + w - 0.008, 0.44, 0.8, 0.2, 0.36)
  }
  box(c, -h, h, 0.3, 0.74, 0.36, 0.42)
  for (const k of [-1, 1]) {
    box(c, k > 0 ? h - 0.1 : -h, k > 0 ? h : -h + 0.1, 0.3, 0.62, -0.41, 0.42)
    for (const z of [-0.36, 0.36])
      box('steel', k * (h - 0.06) - 0.02, k * (h - 0.06) + 0.02, 0, 0.13, z - 0.02, z + 0.02)
  }
}
// Chairs with arms, on four thin legs.
function stackable(box, seat, back) {
  box(seat, -0.23, 0.23, 0.43, 0.48, -0.24, 0.2)
  box(back, -0.22, 0.22, 0.6, 0.87, 0.23, 0.26)
  for (const x of [-0.25, 0.25]) {
    box('steel', x - 0.012, x + 0.012, 0, 0.66, -0.22, -0.196)
    box('steel', x - 0.012, x + 0.012, 0, 0.84, 0.236, 0.26)
    box('black', x - 0.022, x + 0.022, 0.65, 0.68, -0.22, 0.24)
  }
}

// Every triangle of the inside, in the plan's own metres. words lists what to paint on the sheet and where.
export function buildInside(inn, breathe) {
  const table = inn.table,
    out = { position: [], normal: [], uv: [], color: [], lit: [] },
    glass = { position: [], normal: [] },
    words = [],
    [wx, wy, ww, wh] = SHEET.white,
    blank = [(wx + ww / 2) / SHEET.wide, 1 - (wy + wh / 2) / SHEET.high],
    onFloor = (x, z) => [(x * SHEET.metre) / SHEET.wide, 1 - ((z - SHEET.z) * SHEET.metre) / SHEET.high]
  // The corners of a piece of a patch, left to right and bottom to top.
  const onPatch = (name, a = 0, b = 1, c = 0, d = 1) => {
    const [x, y, w, h] = SHEET[name],
      u = k => (x + 2 + (w - 4) * k) / SHEET.wide,
      v = k => 1 - (y + 2 + (h - 4) * (1 - k)) / SHEET.high
    return [[u(a), v(c)], [u(b), v(c)], [u(b), v(d)], [u(a), v(d)]] // prettier-ignore
  }

  /* ----- Light ----- */
  // Only what is really solid stops it.
  const dark = inn.solids.filter(s => ['white', 'concrete', 'panel'].includes(s.look)),
    upper = inn.rooms.filter(r => r.base),
    decks = upper.flatMap(r => r.parts),
    slab = upper[0]?.base - 0.3
  const clear = (x, y, z, p, q, r) => {
    for (const { r: block, low, high } of dark) {
      const t = hit(block, x, z, p - x, r - z)
      if (t >= 0.98) continue
      const at = y + (q - y) * t
      if (at >= low && at < high) return false
    }
    // Through the floor upstairs?
    if (y < slab === q < slab) return true
    const t = (slab - y) / (q - y),
      [ax, az] = [x + (p - x) * t, z + (r - z) * t]
    return !decks.some(d => within(d, ax, az))
  }
  const lamps = inn.rooms.flatMap(r => [
    ...r.lights.map(([x, z, w, l]) => ({ x, z, y: r.high - 0.45, power: 21 * w * l })),
    ...(r.domes ?? []).map(([x, z]) => ({ x, z, y: r.high - 1.2, power: 13 })),
  ])
  // Every pane is one spot: [x, y, z, which way the light comes in, how much].
  const panes = []
  for (const g of table.glass)
    for (let a = g.from + 1.2; a < g.to; a += 2.4)
      for (const y of [1.2, 3.6, 6])
        panes.push(g.face === 'e' ? [g.at - 0.1, y, a, 1, 0, 5.4] : [a, y, g.at - 0.1, 0, 1, 5.4])
  for (const [way, at, a, b, y0, y1] of table.windows ?? []) {
    const [mid, y, much] = [(a + b) / 2, (y0 + y1) / 2, (b - a) * (y1 - y0) * 1.2]
    panes.push(
      { s: [mid, y, at + 0.1, 0, -1, much], n: [mid, y, at - 0.1, 0, 1, much], e: [at + 0.1, y, mid, -1, 0, much] }[
        way
      ],
    )
  }
  // The light that lands on a spot facing one way. 1 is about as bright as white paper in a bright room.
  function light(x, y, z, nx, ny, nz) {
    let lamp = 0,
      day = 0
    // Start a little way off the surface, so it is not in its own way.
    const ox = x + nx * 0.03,
      oy = y + ny * 0.03,
      oz = z + nz * 0.03
    for (const l of lamps) {
      const dx = l.x - x,
        dy = l.y + 0.35 - y,
        dz = l.z - z,
        d2 = dx * dx + dy * dy + dz * dz
      if (d2 > 100) continue
      const d = Math.sqrt(d2),
        // Some of it comes off the walls and floor, so even what faces away gets a share.
        facing = 0.16 + 0.84 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d)
      const e = (l.power * facing * (Math.max(0, dy) / d + 0.25)) / (Math.PI * d2 + 1.2)
      if (e > 0.002 && clear(ox, oy, oz, l.x, l.y, l.z)) lamp += e
    }
    for (const [px, py, pz, inx, inz, much] of panes) {
      const dx = px - x,
        dy = py - y,
        dz = pz - z,
        d2 = dx * dx + dy * dy + dz * dz
      if (d2 > 330) continue
      const d = Math.sqrt(d2),
        facing = 0.12 + 0.88 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d),
        from = Math.max(0, (dx * inx + dz * inz) / d),
        e = (much * facing * from) / (Math.PI * d2 + 1.5)
      if (e > 0.002 && clear(ox, oy, oz, px, py, pz)) day += e
    }
    const all = 0.3 + (lamp * 1) / (1 + lamp * 0.25) + day / (1 + day * 0.35)
    return [all * (1 + 0.02 * lamp), all, all * (0.95 + Math.min(0.12, day * 0.1))]
  }
  const near = (x, y, z) => {
    let best = 1
    for (const {
      r: [x0, x1, z0, z1],
      low,
      high,
    } of dark) {
      if (y < low - 0.1 || y > high) continue
      const d = Math.hypot(x - Math.max(x0, Math.min(x1, x)), z - Math.max(z0, Math.min(z1, z)))
      if (d < best) best = d
    }
    return best
  }

  /* ----- Pieces ----- */
  const push = (points, n, colour, uv, lit) => {
    for (const i of QUAD) {
      out.position.push(...points[i])
      out.normal.push(...n)
      out.uv.push(...(uv ? uv[i] : blank))
      out.color.push(...colour)
      out.lit.push(...lit[i])
    }
  }
  // A wall, floor or ceiling, in squares small enough for the light to vary across it.
  // face is { n, c }, as above.
  const cells = ([a, b, , d], size) => {
    const len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
    return [Math.max(1, Math.ceil(len(a, b) / size - 0.01)), Math.max(1, Math.ceil(len(a, d) / size - 0.01))]
  }
  // patch paints a pattern from the sheet over the whole of it, or with each over every square.
  function sheet({ n, c }, paint, { size = 0.6, floor = false, tone, patch, each, along, foot = 0 } = {}) {
    const [a, b, , d] = c,
      [nu, nv] = cells(c, size),
      memo = new Map(),
      at = (i, j) => [0, 1, 2].map(k => a[k] + ((b[k] - a[k]) * i) / nu + ((d[k] - a[k]) * j) / nv),
      lit = (i, j) => {
        const key = i * 1000 + j
        if (!memo.has(key)) {
          const [x, y, z] = at(i, j),
            // Corners are a little darker.
            corner = n[1]
              ? 0.7 + 0.3 * Math.min(1, near(x, y, z) / 0.55)
              : 0.74 + 0.26 * Math.min(1, Math.max(0, y - foot) / 0.5),
            // A point right in a corner is pulled into the room, or the next wall would hide every lamp from it.
            mx = (at(nu / 2, nv / 2)[0] - x) * 0.04,
            mz = (at(nu / 2, nv / 2)[2] - z) * 0.04
          memo.set(key, [...light(x + mx, y, z + mz, ...n).map(v => v * corner), 0])
        }
        return memo.get(key)
      }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const points = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)],
          k = tone ? tone(i, j) : floor ? 0.62 : 1,
          uv = patch && (each ? onPatch(patch) : onPatch(patch, i / nu, (i + 1) / nu, j / nv, (j + 1) / nv))
        push(
          points,
          n,
          paint.map(v => v * k),
          // along turns the grain to run the long way of a beam.
          floor ? points.map(([x, , z]) => onFloor(x, z)) : along && nu > nv ? [uv[1], uv[2], uv[3], uv[0]] : uv,
          [lit(i, j), lit(i + 1, j), lit(i + 1, j + 1), lit(i, j + 1)],
        )
      }
  }
  // Six samples of the light round a spot, for small things that are not worth more.
  const around = (x, y, z) => FACES.map(([n]) => light(x, y, z, ...n))
  // A thing at (x, z) turned by deg, lit by the light at its middle. glow is how much light it gives off itself, and
  // base is the floor it stands on.
  function thing(x, z, deg, cube, glow = 0, base = 0) {
    cube ??= around(x, base + 0.8, z)
    const a = (deg * Math.PI) / 180,
      cos = Math.cos(a),
      sin = Math.sin(a),
      spot = ([px, py, pz]) => [x + px * cos + pz * sin, base + py, z - px * sin + pz * cos],
      way = ([px, py, pz]) => [px * cos + pz * sin, py, -px * sin + pz * cos],
      shade = n => {
        const mix = [0, 0, 0]
        FACES.forEach(([f], i) => {
          const k = Math.max(0, f[0] * n[0] + f[1] * n[1] + f[2] * n[2]) ** 2
          for (let c = 0; c < 3; c++) mix[c] += cube[i][c] * k
        })
        return mix
      }
    const face = (f, colour, g = glow, uv) => {
      const n = way(f.n),
        l = shade(n)
      push(
        f.c.map(spot),
        n,
        colour,
        uv,
        f.c.map(([, y]) => [...l.map(v => v * (0.72 + 0.28 * Math.min(1, y / 0.45))), g]),
      )
    }
    const box = (colour, x0, x1, y0, y1, z0, z1, g) =>
      boxFaces(x0, x1, y0, y1, z0, z1).forEach(f => {
        // Nobody sees the underside of something on the floor.
        if (f.n[1] < 0 && y0 < 0.02) return
        if (!WOOD.includes(colour)) return face(f, PAINT[colour], g)
        // The grain runs the long way.
        const lying = Math.max(x1 - x0, z1 - z0) > y1 - y0 && colour === 'timber',
          uv = onPatch(colour, 0, Math.min(1, 0.3 + Math.max(x1 - x0, z1 - z0) * 0.3))
        face(f, WHITE, g, lying ? [uv[1], uv[2], uv[3], uv[0]] : uv)
      })
    const disc = (colour, r, y0, y1, N = 20, g) => {
      const at = (i, y, k = r) => [Math.cos((i / N) * Math.PI * 2) * k, y, Math.sin((i / N) * Math.PI * 2) * k]
      for (let i = 0; i < N; i++) {
        const m = ((i + 0.5) / N) * Math.PI * 2
        face(
          { n: [Math.cos(m), 0, Math.sin(m)], c: [at(i + 1, y0), at(i, y0), at(i, y1), at(i + 1, y1)] },
          PAINT[colour],
          g,
        )
        // One piece on top for every two sides.
        if (i % 2) continue
        face({ n: [0, 1, 0], c: [at(i + 2, y1), at(i + 1, y1), at(i, y1), [0, y1, 0]] }, PAINT[colour], g)
        // Nobody sees the underside of something on the floor.
        if (y0 > 0.3) face({ n: [0, -1, 0], c: [at(i, y0), at(i + 1, y0), at(i + 2, y0), [0, y0, 0]] }, PAINT[colour], g) // prettier-ignore
      }
    }
    // Words on a plate, wide metres across, facing -z.
    const word = (text, cx, cy, cz, wide, g = 0) => {
      let w = words.find(w => w.text === text)
      if (!w) {
        const y = words.reduce((s, w) => s + w.high + 8, 0),
          tall = Math.round(SHEET.words[2] * (text.length < 5 ? 0.55 : 0.2))
        words.push((w = { text, x: SHEET.words[0], y, wide: SHEET.words[2], high: tall }))
      }
      const high = (wide * w.high) / w.wide,
        [u0, u1] = [w.x / SHEET.wide, (w.x + w.wide) / SHEET.wide],
        [v0, v1] = [1 - (w.y + w.high) / SHEET.high, 1 - w.y / SHEET.high],
        f = upright('n', cz, cx - wide / 2, cx + wide / 2, cy - high / 2, cy + high / 2)
      face(f, [1, 1, 1], g, [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ])
    }
    return { face, box, disc, word, spot, way, cube }
  }
  const WOOD = ['panel', 'timber'],
    DEG = { n: 0, w: 90, s: 180, e: 270 }
  const pane = (f, spot = p => p, way = n => n) => {
    for (const i of QUAD) {
      glass.position.push(...spot(f.c[i]))
      glass.normal.push(...way(f.n))
    }
  }

  /* ----- The rooms ----- */
  const WHITE = [1, 1, 1],
    WALLS = ['white', 'concrete'],
    stairs = table.stairs,
    doorAt = (x, z) => table.doors.find(d => within(d.gap, x, z)),
    // From where to where you see a wall beside this spot: once for each floor.
    spans = (x, z) => {
      const door = doorAt(x, z)
      const list = door
        ? [[0, door.head ?? HEAD]]
        : [...new Set(inn.floors.map(h => inn.room(x, z, h)))].filter(Boolean).map(r => [r.base ?? 0, r.high])
      return list.filter(([y]) => !dark.some(q => q.low <= y && q.high > y + 0.1 && within(q.r, x, z)))
    },
    // Everywhere a wall might meet something: along x, and along z.
    all = [...inn.rooms.flatMap(r => r.parts), ...inn.gaps, ...inn.solids.map(s => s.r)],
    edges = { 0: all.flatMap(r => [r[0], r[1]]), 2: all.flatMap(r => [r[2], r[3]]) }
  const rooms = function* () {
    for (const r of inn.rooms)
      for (const part of r.parts) {
        floorAndCeiling(r, part)
        yield
      }
    for (const [x0, x1, z0, z1] of inn.gaps) sheet(boxFaces(x0, x1, -1, 0, z0, z1)[4], WHITE, { floor: true })
    for (const s of inn.solids) {
      if (!WALLS.includes(s.look)) continue
      for (const face of boxFaces(s.r[0], s.r[1], 0, 1, s.r[2], s.r[3]).slice(0, 4)) {
        wallFace(s, face)
        yield
      }
    }
    for (const w of table.windows ?? []) smallWindow(...w)
    for (const d of table.doors) {
      overDoorway(d)
      if (!d.hinge) continue
      openDoor(d)
      yield
    }
    for (const door of table.shut) shutDoor(...door)
    yield
    for (const r of inn.rooms) {
      for (const lamp of r.lights) ceilingLamp(r, ...lamp)
      for (const dome of r.domes ?? []) domeLamp(r, ...dome)
    }
    yield
    if (table.beams) timberRoof()
    if (table.duct) roundDuct(table.duct)
    yield
    for (const s of inn.solids) STANDING[s.look]?.(s)
    if (stairs) flight()
    for (const r of upper) edgeOf(r)
    yield
    for (const [colour, x0, x1, z0, z1, y0, y1, glow] of table.trim ?? []) {
      const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2],
        g = thing(cx, cz, 0, around(cx, (y0 + y1) / 2, cz), glow)
      g.box(colour, x0 - cx, x1 - cx, y0, y1, z0 - cz, z1 - cz)
    }
    if (table.blue) sheet(upright(...table.blue), WHITE, { size: 0.8, patch: 'blue' })
    if (table.pinboard) pinboard(...table.pinboard)
    if (table.bell) fireBell(...table.bell)
    yield
    for (const [kind, x, z, deg, long, base] of table.furniture) {
      const g = thing(x, z, deg, undefined, 0, base)
      KINDS[kind](g.box, long, g.disc, g.word, more => thing(x, z, deg + more, g.cube, 0, base).box)
      if (Math.random() < 0.15) yield
    }
    for (const sign of table.signs ?? []) hangingSign(...sign)
    if (table.lamp) outsideLamp(...table.lamp)
    for (const window of table.glass) bigWindow(window)
  }
  function floorAndCeiling(r, part) {
    const [x0, x1, z0, z1] = part,
      { base = 0, high, tiles } = r
    sheet(boxFaces(x0, x1, base - 1, base, z0, z1)[4], base ? PAINT.upper : WHITE, {
      floor: !base,
      size: base ? 1.2 : 0.6,
    })
    const over = boxFaces(x0, x1, high, 9, z0, z1)[5]
    if (!tiles) return sheet(over, WHITE, { size: 1.7, patch: 'planks', each: true })
    sheet(over, PAINT.tiles, { size: 0.6 })
    // The strips between ceiling tiles.
    const g = thing(0, 0, 0, around((x0 + x1) / 2, high - 0.3, (z0 + z1) / 2))
    for (let x = x0 + 0.6; x < x1 - 0.1; x += 0.6)
      g.face(boxFaces(x - 0.006, x + 0.006, high - 0.004, 9, z0, z1)[5], PAINT.grey)
    for (let z = z0 + 0.6; z < z1 - 0.1; z += 0.6)
      g.face(boxFaces(x0, x1, high - 0.004, 9, z - 0.006, z + 0.006)[5], PAINT.grey)
  }
  // A flat stretch of wall with the windows in it left open.
  function stretch(way, at, a, b, y0, y1, look, foot = y0) {
    const holes = (table.windows ?? []).filter(w => w[0] === way && Math.abs(w[1] - at) < 0.02).map(w => w.slice(2, 6))
    // The tower is cast in bands: a smooth one, then one with a pattern standing out of it.
    const bands = look === 'concrete' ? [0, 1.45, 2.85, 4.25, 5.65, 7.3] : [y0, y1]
    for (let i = 0; i + 1 < bands.length; i++) {
      const [low, high] = [Math.max(y0, bands[i]), Math.min(y1, bands[i + 1])]
      if (high - low < 0.01) continue
      const rough = look === 'concrete' && i % 2 && b - a > 0.8
      for (const [p, q, s, t] of holes.length ? cutOut([a, b, low, high], holes) : [[a, b, low, high]])
        sheet(upright(way, at, p, q, s, t), rough ? WHITE : PAINT[look], {
          size: y1 - y0 > 3 ? 1 : 0.6,
          patch: rough && 'relief',
          foot,
        })
    }
  }
  // One side of a wall, on each floor up to the ceiling of the room it faces.
  function wallFace({ r: [x0, x1, z0, z1], look, low, high }, { n }) {
    const alongZ = Boolean(n[0]),
      at = alongZ ? (n[0] > 0 ? x1 : x0) : n[2] > 0 ? z1 : z0,
      way = alongZ ? (n[0] > 0 ? 'e' : 'w') : n[2] > 0 ? 's' : 'n',
      [from, to] = alongZ ? [z0, z1] : [x0, x1],
      meets = edges[alongZ ? 2 : 0].filter(v => v > from && v < to),
      stops = [...new Set([from, ...meets, to])].sort((p, q) => p - q),
      runs = []
    for (let k = 0; k + 1 < stops.length; k++) {
      const [a, b] = [stops[k], stops[k + 1]],
        middle = (a + b) / 2
      if (b - a < 0.005) continue
      for (const [p, q] of spans(...(alongZ ? [at + n[0] * 0.03, middle] : [middle, at + n[2] * 0.03]))) {
        const [y0, y1] = [Math.max(p, low), Math.min(q, high)]
        if (y1 - y0 < 0.01) continue
        // Join stretches with the same ceiling, so there are no more seams than there have to be.
        const last = runs.find(r => r[1] === a && r[2] === y0 && r[3] === y1)
        if (last) last[1] = b
        else runs.push([a, b, y0, y1])
      }
    }
    for (const [a, b, y0, y1] of runs) {
      stretch(way, at, a, b, y0, y1, look)
      if (look === 'white')
        sheet(upright(way, at + (n[0] + n[2]) * 0.008, a, b, y0, y0 + 0.09), PAINT.skirt, { size: 0.9, foot: y0 })
    }
  }
  const alongX = ([x0, x1, z0, z1]) => x1 - x0 > z1 - z0
  // The wall over a doorway.
  function overDoorway({ gap, head = HEAD }) {
    const [x0, x1, z0, z1] = gap
    if (table.glass.some(g => g.door && x1 === g.at)) return
    sheet(boxFaces(x0, x1, head, 9, z0, z1)[5], PAINT.white, { size: 0.6 })
    for (const { n } of FACES.slice(0, 4).map(([n]) => ({ n }))) {
      if (!(alongX(gap) ? n[2] : n[0])) continue
      const out = 0.03,
        x = n[0] ? (n[0] > 0 ? x1 + out : x0 - out) : (x0 + x1) / 2,
        z = n[2] ? (n[2] > 0 ? z1 + out : z0 - out) : (z0 + z1) / 2,
        span = spans(x, z).find(([y0, y1]) => y0 < head && y1 > head),
        way = n[0] ? (n[0] > 0 ? 'e' : 'w') : n[2] > 0 ? 's' : 'n'
      if (!span) continue
      stretch(way, n[0] ? (n[0] > 0 ? x1 : x0) : n[2] > 0 ? z1 : z0, ...(n[0] ? [z0, z1] : [x0, x1]), head, span[1], 'white', 0) // prettier-ignore
    }
  }
  // A window through a solid wall: the sides of the hole, a frame and the glass.
  function smallWindow(way, at, a, b, y0, y1, across, thick) {
    const [mx, mz] = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] }[way],
      far = at - (mx + mz) * thick,
      [p, q] = [Math.min(at, far), Math.max(at, far)],
      size = mz ? [a, b, y0, y1, p, q] : [p, q, y0, y1, a, b],
      day = FACES.map(() => [1.1, 1.15, 1.2]),
      g = thing(0, 0, 0, day),
      // The four sides, seen from inside the hole.
      sides = boxFaces(...size).filter(({ n }) => (mz ? !n[2] : !n[0]))
    for (const { n, c } of sides) g.face({ n: n.map(v => -v), c: [...c].reverse() }, PAINT.white)
    const bar = (u0, u1, v0, v1) => {
      const [d0, d1] = [far + (mx + mz) * 0.02, far + (mx + mz) * 0.07].sort((i, j) => i - j)
      g.box('steel', ...(mz ? [u0, u1, v0, v1, d0, d1] : [d0, d1, v0, v1, u0, u1]))
    }
    for (let i = 0; i <= across; i++) {
      const u = a + 0.025 + ((b - a - 0.05) * i) / across
      bar(u - 0.025, u + 0.025, y0, y1)
    }
    bar(a, b, y0, y0 + 0.05)
    bar(a, b, y1 - 0.05, y1)
    // Upstairs there is sky behind it. The outside has its own pane here.
    pane(upright(way, far + (mx + mz) * 0.04, a, b, y0, y1))
  }
  // A door and its frame. It stands open: a frame with glass in it.
  function openDoor(d) {
    const [x0, x1, z0, z1] = d.gap,
      g = thing(0, 0, 0, around((x0 + x1) / 2, 1.2, (z0 + z1) / 2)),
      c = d.out ? 'steel' : 'navy',
      e = 0.03,
      tall = d.out ? 2.3 : HEAD
    if (alongX(d.gap)) {
      for (const x of [x0, x1]) g.box(c, x - 0.05, x + 0.05, 0, tall, z0 - e, z1 + e)
      g.box(c, x0 - 0.05, x1 + 0.05, tall - 0.05, tall + 0.05, z0 - e, z1 + e)
    } else {
      for (const z of [z0, z1]) g.box(c, x0 - e, x1 + e, 0, tall, z - 0.05, z + 0.05)
      g.box(c, x0 - e, x1 + e, tall - 0.05, tall + 0.05, z0 - 0.05, z1 + 0.05)
    }
    const [hx, hz] = d.hinge,
      dx = d.leaf[0] - hx,
      dz = d.leaf[1] - hz,
      long = Math.hypot(dx, dz),
      deg = (Math.atan2(-dz, dx) * 180) / Math.PI,
      leaf = thing(hx, hz, deg, d.out ? OUTDOORS : around(hx + dx / 2, 1.2, hz + dz / 2)),
      h = tall - 0.05
    leaf.box(c, 0, 0.11, 0.01, h, -0.022, 0.022)
    leaf.box(c, long - 0.11, long, 0.01, h, -0.022, 0.022)
    leaf.box(c, 0.11, long - 0.11, 0.01, 0.26, -0.022, 0.022)
    leaf.box(c, 0.11, long - 0.11, h - 0.12, h, -0.022, 0.022)
    for (const s of [-1, 1]) leaf.box('steel', long - 0.2, long - 0.17, 0.85, 1.25, s * 0.06 - 0.012, s * 0.06 + 0.012)
    pane(upright('s', 0, 0.11, long - 0.11, 0.26, h - 0.12), leaf.spot, leaf.way)
    if (!d.label) return
    const [px, pz, f] = d.plate,
      plate = thing(px, pz, DEG[f])
    plate.box('navy', -0.17, 0.17, 1.46, 1.66, -0.014, 0)
    plate.word(d.label, 0, 1.56, -0.016, 0.33)
  }
  // A door or a lift that never opens.
  function shutDoor(x, z, f, wide, kind) {
    const g = thing(x, z, DEG[f]),
      h = wide / 2,
      lift = kind === 'lift',
      frame = lift ? 'grey' : 'dark'
    for (const s of [-1, 1]) g.box(frame, s * (h + 0.04) - 0.04, s * (h + 0.04) + 0.04, 0, 2.18, -0.05, 0)
    g.box(frame, -h - 0.08, h + 0.08, 2.1, 2.18, -0.05, 0)
    if (lift) {
      g.box('steel', -h, -0.005, 0.01, 2.1, -0.02, 0)
      g.box('steel', 0.005, h, 0.01, 2.1, -0.02, 0)
      g.box('steel', h + 0.2, h + 0.3, 0.95, 1.2, -0.012, 0)
      for (const y of [1.03, 1.12]) g.box('lamp', h + 0.235, h + 0.265, y - 0.015, y + 0.015, -0.018, -0.012, 0.5)
    } else {
      g.box('navy', -h, h, 0.01, 2.1, -0.025, 0)
      g.box('steel', h - 0.16, h - 0.06, 1, 1.03, -0.07, -0.025)
    }
  }
  function ceilingLamp(r, x, z, w, l) {
    thing(x, z, 0, DIM).box('lamp', -w / 2, w / 2, r.high - 0.012, r.high, -l / 2, l / 2, 1.5)
  }
  // A shallow white bowl hung under the beams.
  function domeLamp(r, x, z) {
    const g = thing(x, z, 0, DIM),
      y = r.high - 0.62
    g.disc('steel', 0.27, y, y + 0.025, 10)
    g.disc('lamp', 0.245, y - 0.07, y, 10, 1.1)
    g.box('steel', -0.012, 0.012, y, r.high, -0.012, 0.012)
  }
  // Beams across the whole room, and one along each side to carry them.
  function timberRoof() {
    const high = inn.rooms.find(r => r.domes).high,
      [z0, z1] = [0.2, 11.76]
    for (const x of table.beams)
      for (const f of boxFaces(x - 0.09, x + 0.09, high - 0.4, high, z0, z1))
        if (f.n[1] <= 0 && !f.n[2]) sheet(f, WHITE, { size: 2.2, patch: 'timber', each: true, along: true })
    for (const z of [z0 + 0.09, z1 - 0.09])
      for (const f of boxFaces(0.2, 26, high - 0.62, high - 0.4, z - 0.09, z + 0.09))
        if (f.n[1] <= 0 && !f.n[0]) sheet(f, WHITE, { size: 2.2, patch: 'timber', each: true, along: true })
  }
  function roundDuct({ from, to, z, y, r }) {
    const N = 14,
      M = 8,
      at = (x, i, k = r) => [x, y + Math.cos((i / N) * Math.PI * 2) * k, z + Math.sin((i / N) * Math.PI * 2) * k]
    for (let m = 0; m < M; m++) {
      const [a, b] = [from + ((to - from) * m) / M, from + ((to - from) * (m + 1)) / M],
        g = thing(0, 0, 0, around((a + b) / 2, y - r - 0.1, z))
      for (let i = 0; i < N; i++) {
        const t = ((i + 0.5) / N) * Math.PI * 2
        g.face({ n: [0, Math.cos(t), Math.sin(t)], c: [at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)] }, PAINT.duct)
      }
      g.box('steel', b - 0.02, b + 0.02, y - r - 0.012, y - r + 0.03, z - 0.12, z + 0.12)
    }
    // It ends in a wide mouth by the window.
    const g = thing(0, 0, 0, around(to, y - 0.4, z))
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * Math.PI * 2
      g.face({ n: [0, Math.cos(t), Math.sin(t)], c: [at(to, i), at(to, i + 1), at(to + 0.4, i + 1, r * 1.7), at(to + 0.4, i, r * 1.7)] }, PAINT.tiles) // prettier-ignore
      g.face({ n: [1, 0, 0], c: [at(to + 0.4, i, r * 1.7), at(to + 0.4, i + 1, r * 1.7), [to + 0.4, y, z], [to + 0.4, y, z]] }, PAINT.grey) // prettier-ignore
    }
  }
  // Round, on the north wall.
  function fireBell(x, y, r) {
    const g = thing(x, 0.2, 180, around(x, y, 0.4)),
      at = i => [Math.cos((i / 14) * Math.PI * 2) * r, y + Math.sin((i / 14) * Math.PI * 2) * r, -0.06]
    for (let i = 0; i < 14; i += 2)
      g.face({ n: [0, 0, -1], c: [at(i + 2), at(i + 1), at(i), [0, y, -0.06]] }, PAINT.red)
    g.box('red', -r * 0.7, r * 0.7, y - r * 0.7, y + r * 0.7, -0.059, 0)
  }
  // Paper shapes on a brown board. What the real one says is not copied.
  function pinboard(x0, x1, y0, y1) {
    const [cx, w, h] = [(x0 + x1) / 2, x1 - x0, y1 - y0],
      g = thing(cx, 0.2, 180, around(cx, (y0 + y1) / 2, 0.3)),
      blob = (colour, u, v, r, sides) => {
        const at = i => [w * u + Math.cos((i / sides) * Math.PI * 2) * r, y0 + h * v + Math.sin((i / sides) * Math.PI * 2) * r * 1.1, -0.026] // prettier-ignore
        for (let i = 0; i < sides; i++) g.face({ n: [0, 0, -1], c: [at(i + 1), at(i), at(0), at(0)] }, PAINT[colour])
      }
    g.box('steel', -w / 2 - 0.02, w / 2 + 0.02, y0 - 0.02, y1 + 0.02, -0.015, 0)
    g.box('cork', -w / 2, w / 2, y0, y1, -0.02, -0.015)
    g.box('tiles', -w / 2 + 0.04, w / 2 - 0.04, y1 - 0.24, y1 - 0.04, -0.024, -0.02)
    for (const p of [['lime', 0.3, 0.7, 0.16, 7], ['pink', -0.02, 0.66, 0.15, 14], ['sky', -0.28, 0.72, 0.11, 14], ['yellow', -0.3, 0.52, 0.12, 4], ['sky', 0.3, 0.3, 0.19, 14], ['yellow', -0.32, 0.2, 0.17, 4], ['tiles', 0, 0.36, 0.13, 14], ['pink', -0.06, 0.12, 0.1, 6]]) blob(...p) // prettier-ignore
  }
  // What stands on the floor plan's [x0, x1, z0, z1].
  const roof = Math.max(...inn.rooms.map(r => r.high)),
    STANDING = {
      // Two timbers side by side.
      post({ r: [x0, x1, z0, z1], low, high }) {
        const top = Math.min(high, roof),
          mid = (x0 + x1) / 2
        thing(mid, (z0 + z1) / 2, 0).box('dark', -0.006, 0.006, low, top, (z0 - z1) / 2 + 0.006, (z1 - z0) / 2 - 0.006)
        for (const [a, b] of [
          [x0, mid - 0.004],
          [mid + 0.004, x1],
        ])
          // prettier-ignore
          for (const { n, c } of boxFaces(a, b, low, top, z0, z1).slice(0, 4)) {
            // Not where the two meet.
            if (n[0] && Math.abs(c[0][0] - mid) < 0.01) continue
            sheet({ n, c }, WHITE, { size: 2.45, patch: 'timber', each: true, foot: low })
          }
      },
      panel({ r: [x0, x1, z0, z1], low, high }) {
        const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2]
        for (const f of boxFaces(x0, x1, low, high, z0, z1)) {
          const g = thing(0, 0, 0, around(cx + f.n[0] * (x1 - x0) * 0.6, 1.4, cz + f.n[2] * (z1 - z0) * 0.7))
          g.face(f, WHITE, 0, onPatch('panel'))
        }
      },
      // Glass in dark steel, from the floor to the one above.
      cage({ r: [x0, x1, z0, z1] }) {
        const z = (z0 + z1) / 2,
          top = 3,
          n = 3
        sheet(boxFaces(x0, x1, -1, 0, z0 - 0.06, z1 + 0.06)[4], WHITE, { floor: true })
        for (let i = 0; i <= n; i++) {
          const x = x0 + 0.03 + ((x1 - x0 - 0.06) * i) / n,
            g = thing(x, z, 0, around(x, 1.4, z + 0.3))
          g.box('dark', -0.03, 0.03, 0, top, -0.03, 0.03)
          if (i < n) for (const y of [0.1, 1.02]) g.box('dark', 0, (x1 - x0) / n, y - 0.02, y + 0.02, -0.02, 0.02)
        }
        pane(upright('s', z, x0, x1, 0.1, top))
      },
      // Sheets of glass that hang down over the edge of the floor.
      rail({ r: [x0, x1, z0, z1], low, high }) {
        const long = x1 - x0 > z1 - z0,
          at = long ? (z0 + z1) / 2 : x1,
          [a, b] = long ? [x0, x1] : [z0, z1],
          n = Math.max(1, Math.round((b - a) / 1.6)),
          foot = low ? low - 0.42 : 0.06
        for (let i = 0; i < n; i++) {
          const [p, q] = [a + ((b - a) * i) / n + 0.012, a + ((b - a) * (i + 1)) / n - 0.012]
          pane(upright(long ? 's' : 'e', at, p, q, foot, high))
          for (const u of [p + 0.2, q - 0.2]) {
            const g = thing(long ? u : at, long ? at : u, 0, UPPER)
            for (const y of low ? [low - 0.3, low - 0.12] : [0.12]) g.box('steel', -0.022, 0.022, y - 0.022, y + 0.022, -0.022, 0.022) // prettier-ignore
          }
        }
        const g = thing(0, 0, 0, around(long ? (a + b) / 2 : at + 0.3, high, long ? at : (a + b) / 2))
        g.box('glassy', ...(long ? [a, b, high - 0.04, high, at - 0.02, at + 0.02] : [at - 0.05, at - 0.01, high - 0.04, high, a, b])) // prettier-ignore
      },
    }
  function hangingSign(text, x, z, f, y, wide) {
    const g = thing(x, z, DEG[f], OUTDOORS)
    g.box('black', -wide / 2 - 0.03, wide / 2 + 0.03, y - wide * 0.1 - 0.03, y + wide * 0.1 + 0.03, -0.02, 0)
    g.word(text, 0, y, -0.022, wide)
  }
  function outsideLamp(x, z, y) {
    const g = thing(x, z, 0, OUTDOORS)
    ball(g, 0.13, y)
    g.box('dark', -0.2, 0, y - 0.02, y + 0.02, -0.02, 0.02)
  }
  // The edge of a floor upstairs where it is open to the stairs.
  function edgeOf({ base }) {
    if (!stairs) return
    const { to, side } = stairs
    sheet(upright('n', side[1], to, 9.6, base - 0.6, base), PAINT.white, { size: 1.2, foot: 0 })
    sheet(upright('e', to, ...side, base - 0.3, base), PAINT.white, { size: 1.2, foot: 0 })
  }
  // One of the big windows, with a hole for the door if it has one.
  function bigWindow({ at, from, to, high, door, head, face }) {
    const sheets = door
      ? [
          [from, door[0], 0, high],
          [door[1], to, 0, high],
          [door[0], door[1], head, high],
        ]
      : [[from, to, 0, high]]
    for (const s of sheets) pane(upright(face, at - 0.05, ...s))
    // Over the timber ceiling nobody can see what there is, so there it is a plain wall behind the glass.
    const g = thing(0, 0, 0, OUTDOORS)
    g.face(upright(face, at - 0.24, from, to, roof - 0.02, high), PAINT.unseen)
  }
  // Light where the sums above do not reach: outside the door, upstairs, and on the lamps themselves.
  const OUTDOORS = FACES.map(([n]) => [0.95, 1, 1.08].map(v => v * (0.55 + 0.2 * n[1]))),
    UPPER = FACES.map(([n]) => [1, 0.98, 0.95].map(v => v * (0.62 + 0.18 * n[1] + 0.12 * n[0] + 0.06 * n[2]))),
    DIM = FACES.map(() => [0.8, 0.8, 0.8])
  function ball(g, r, y) {
    const at = (i, j) => {
      const a = (i / 16) * Math.PI * 2,
        b = (j / 10) * Math.PI
      return [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]
    }
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 10; j++) {
        const c = [at(i + 1, j + 1), at(i, j + 1), at(i, j), at(i + 1, j)]
        g.face({ n: at(i + 0.5, j + 0.5), c: c.map(([a, b, d]) => [a * r, y + b * r, d * r]) }, PAINT.lamp, 0.5)
      }
  }
  // Dark steel stairs from `from` up to `to`, with a rail along the wall and glass on the open side.
  function flight() {
    const { from, to, side, rise } = stairs,
      [z0, z1] = side,
      n = 20,
      run = (from - to) / n,
      up = rise / n,
      mid = (z0 + z1) / 2,
      h = (z1 - z0) / 2 - 0.03
    for (let i = 0; i < n; i++) {
      const x = from - run * (i + 0.5),
        y = up * (i + 1),
        g = thing(x, mid, 0, around(x, y + 0.5, mid))
      g.box('dark', -run / 2 - 0.02, run / 2, y - 0.05, y, -h, h)
      g.box('black', -run / 2 - 0.02, -run / 2, y - 0.02, y + up - 0.05, -h, h)
      g.box('grey', run / 2 - 0.04, run / 2 + 0.002, y, y + 0.003, -h, h)
    }
    // Things that slope: boxes between two points, tall metres high.
    const slope = (colour, a, b, z, wide, tall) => {
      const g = thing(0, 0, 0, around((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, mid)),
        at = (p, dy, dz) => [p[0], p[1] + dy, z + dz]
      for (const k of [-1, 1]) {
        const c = [at(b, 0, (k * wide) / 2), at(a, 0, (k * wide) / 2), at(a, tall, (k * wide) / 2), at(b, tall, (k * wide) / 2)] // prettier-ignore
        g.face({ n: [0, 0, k], c: k > 0 ? c : [c[1], c[0], c[3], c[2]] }, PAINT[colour])
      }
      g.face({ n: [0, 1, 0], c: [at(b, tall, wide / 2), at(a, tall, wide / 2), at(a, tall, -wide / 2), at(b, tall, -wide / 2)] }, PAINT[colour]) // prettier-ignore
      g.face({ n: [0, -1, 0], c: [at(b, 0, -wide / 2), at(a, 0, -wide / 2), at(a, 0, wide / 2), at(b, 0, wide / 2)] }, PAINT[colour]) // prettier-ignore
    }
    for (const z of [z0 + 0.03, z1 - 0.03]) slope('black', [from, -0.08], [to, rise - 0.08], z, 0.05, 0.26)
    for (const z of [z0 + 0.36, z1 - 0.05]) slope('steel', [from + 0.1, 0.92], [to, rise + 0.92], z, 0.04, 0.04)
    for (let i = 0; i <= 5; i++) {
      const x = from - ((from - to) * i) / 5,
        g = thing(x, z1 - 0.05, 0, around(x, (rise * i) / 5 + 0.6, mid))
      g.box('dark', -0.018, 0.018, (rise * i) / 5, (rise * i) / 5 + 0.92, -0.018, 0.018)
    }
    const z = z1 - 0.05
    pane({ n: [0, 0, 1], c: [[to, rise + 0.1, z], [from, 0.1, z], [from, 0.9, z], [to, rise + 0.9, z]] }) // prettier-ignore
  }
  return (async () => {
    for (const _ of rooms()) if (breathe) await breathe()
    return { out, glass, words }
  })()
}
