// Draws the buildings you can walk into from their tables in inside-data.js. The outside goes in with the rest of campus.
// The inside is one mesh with its light worked out once, here, from the lamps and the windows. Only sums and lists of
// triangles: inside.js turns them into meshes.
import { QUAD } from '../engine/maths.js'
import { cutOut, hit } from './inside-logic.js'

const HEAD = 2.2 // top of a doorway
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
}
const PAINT = {
  white: linear(0xe9e8e3),
  green: linear(0xb4c22c),
  grey: linear(0xa9a8a4),
  tiles: linear(0xf1f1ee),
  deck: linear(0xe2e3e0),
  timber: linear(0xc08a4e),
  navy: linear(0x2f4672),
  dark: linear(0x25282b),
  black: linear(0x16181a),
  steel: linear(0xb9bdc0),
  oak: linear(0xc9a878),
  table: linear(0xc4c5c3),
  olive: linear(0x97a03a),
  blue: linear(0x3b5f9a),
  cork: linear(0xb58a5c),
  slab: linear(0xb7b2a8),
  lamp: linear(0xfff6e4),
  screen: linear(0x0e1114),
  skirt: linear(0x55595c),
  red: linear(0xc8281e),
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
  stacker(box) {
    box('olive', -0.22, 0.22, 0.43, 0.47, -0.22, 0.2)
    box('black', -0.21, 0.21, 0.4, 0.43, -0.21, 0.19)
    box('black', -0.21, 0.21, 0.62, 0.86, 0.22, 0.25)
    for (const x of [-0.22, 0.22]) {
      box('steel', x - 0.011, x + 0.011, 0, 0.42, -0.2, -0.178)
      box('steel', x - 0.011, x + 0.011, 0, 0.86, 0.222, 0.244)
      box('steel', x - 0.011, x + 0.011, 0.39, 0.41, -0.2, 0.24)
    }
  },
  armchair(box) {
    box('blue', -0.4, 0.4, 0.12, 0.43, -0.4, 0.3)
    box('blue', -0.4, 0.4, 0.43, 0.8, 0.24, 0.42)
    for (const s of [-1, 1]) box('blue', s > 0 ? 0.32 : -0.42, s > 0 ? 0.42 : -0.32, 0.12, 0.6, -0.4, 0.42)
    for (const x of [-0.34, 0.34]) for (const z of [-0.34, 0.34]) box('steel', x - 0.02, x + 0.02, 0, 0.12, z - 0.02, z + 0.02) // prettier-ignore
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
  'round table'(box, long, disc) {
    disc('table', 0.55, 0.71, 0.74)
    box('black', -0.035, 0.035, 0.05, 0.71, -0.035, 0.035)
    box('black', -0.4, 0.4, 0, 0.05, -0.03, 0.03)
    box('black', -0.03, 0.03, 0, 0.05, -0.4, 0.4)
  },
  desk(box) {
    box('oak', -0.44, 0.44, 0.71, 0.74, -0.3, 0.3)
    for (const x of [-0.42, 0.42]) box('steel', x - 0.015, x + 0.015, 0, 0.71, -0.26, 0.26)
    box('steel', -0.44, -0.42, 0.74, 1.1, -0.3, 0.2)
    box('steel', 0.42, 0.44, 0.74, 1.1, -0.3, 0.2)
  },
  counter(box, long) {
    const h = long / 2
    box('oak', -h, h, 0.88, 0.92, -0.3, 0.3)
    for (const x of [-h + 0.05, 0, h - 0.05]) box('white', x - 0.02, x + 0.02, 0, 0.88, -0.3, 0.18)
  },
  printer(box) {
    box('white', -0.31, 0.31, 0.05, 0.86, -0.32, 0.32)
    for (const y of [0.18, 0.36, 0.54]) box('grey', -0.27, 0.27, y, y + 0.14, -0.335, -0.32)
    box('black', -0.31, 0.31, 0.86, 0.94, -0.24, 0.32)
    box('white', -0.31, 0.31, 0.94, 1.12, -0.28, 0.32)
    box('screen', -0.28, 0.02, 1.12, 1.15, -0.3, -0.16)
  },
  bins(box) {
    ;['steel', 'grey', 'steel'].forEach((c, i) => {
      box(c, -0.45 + i * 0.3 + 0.01, -0.15 + i * 0.3 - 0.01, 0, 0.86, -0.2, 0.2)
      box('dark', -0.45 + i * 0.3 + 0.01, -0.15 + i * 0.3 - 0.01, 0.86, 0.9, -0.2, 0.2)
    })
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
    box('dark', -0.2, 0.2, 2.36, 2.58, -0.07, 0)
    word('EXIT', 0, 2.47, -0.072, 0.38, 1)
  },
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

  /* ----- Light ----- */
  // Only what is really solid stops it.
  const dark = inn.solids.filter(s => !['glass', 'post', 'rope', 'boards', 'stairs'].includes(s.look)).map(s => s.r)
  const clear = (x, z, p, q) => {
    for (const r of dark) if (hit(r, x, z, p - x, q - z) < 0.98) return false
    return true
  }
  const lamps = inn.rooms.flatMap(r => r.lights.map(([x, z, w, l]) => ({ x, z, y: r.high - 0.45, power: 21 * w * l })))
  const panes = []
  for (const g of table.glass)
    for (let a = g.from + 0.6; a < g.to; a += 1.2)
      for (const y of [0.7, 2]) panes.push(g.face === 'e' ? [g.at - 0.1, y, a, 1, 0] : [a, y, g.at - 0.1, 0, 1])
  // The light that lands on a spot facing one way. 1 is about as bright as white paper in a bright room.
  function light(x, y, z, nx, ny, nz) {
    let lamp = 0,
      day = 0
    // Start a little way off the surface, so it is not in its own way.
    const ox = x + nx * 0.03,
      oz = z + nz * 0.03
    for (const l of lamps) {
      const dx = l.x - x,
        dy = Math.max(0.3, l.y + 0.35 - y),
        dz = l.z - z,
        d2 = dx * dx + dy * dy + dz * dz
      if (d2 > 90) continue
      const d = Math.sqrt(d2),
        // Some of it comes off the walls and floor, so even what faces away gets a share.
        facing = 0.16 + 0.84 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d)
      const e = (l.power * facing * (dy / d + 0.25)) / (Math.PI * d2 + 1.2)
      if (e > 0.002 && clear(ox, oz, l.x, l.z)) lamp += e
    }
    for (const [px, py, pz, inx, inz] of panes) {
      const dx = px - x,
        dy = py - y,
        dz = pz - z,
        d2 = dx * dx + dy * dy + dz * dz
      if (d2 > 120) continue
      const d = Math.sqrt(d2),
        facing = 0.12 + 0.88 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d),
        from = Math.max(0, (dx * inx + dz * inz) / d),
        e = (2.3 * facing * from) / (Math.PI * d2 + 1.5)
      if (e > 0.002 && clear(ox, oz, px, pz)) day += e
    }
    const all = 0.3 + (lamp * 1) / (1 + lamp * 0.25) + day / (1 + day * 0.35)
    return [all * (1 + 0.02 * lamp), all, all * (0.95 + Math.min(0.12, day * 0.1))]
  }
  const near = (x, z) => {
    let best = 1
    for (const [x0, x1, z0, z1] of dark) {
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
  function sheet({ n, c }, paint, { size = 0.6, floor = false, tone } = {}) {
    const [a, b, , d] = c,
      [nu, nv] = cells(c, size),
      memo = new Map(),
      at = (i, j) => [0, 1, 2].map(k => a[k] + ((b[k] - a[k]) * i) / nu + ((d[k] - a[k]) * j) / nv),
      lit = (i, j) => {
        const key = i * 1000 + j
        if (!memo.has(key)) {
          const [x, y, z] = at(i, j),
            // Corners are a little darker.
            corner = n[1] ? 0.7 + 0.3 * Math.min(1, near(x, z) / 0.55) : 0.74 + 0.26 * Math.min(1, y / 0.5),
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
          k = tone ? tone(i, j) : 1
        push(
          points,
          n,
          paint.map(v => v * k),
          floor && points.map(([x, , z]) => onFloor(x, z)),
          [lit(i, j), lit(i + 1, j), lit(i + 1, j + 1), lit(i, j + 1)],
        )
      }
  }
  // Six samples of the light round a spot, for small things that are not worth more.
  const around = (x, y, z) => FACES.map(([n]) => light(x, y, z, ...n))
  // A thing at (x, z) turned by deg, lit by the light at its middle. glow is how much light it gives off itself.
  function thing(x, z, deg, cube = around(x, 0.8, z), glow = 0) {
    const a = (deg * Math.PI) / 180,
      cos = Math.cos(a),
      sin = Math.sin(a),
      spot = ([px, py, pz]) => [x + px * cos + pz * sin, py, z - px * sin + pz * cos],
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
        if (!(f.n[1] < 0 && y0 < 0.02)) face(f, PAINT[colour], g)
      })
    const disc = (colour, r, y0, y1) => {
      const N = 24,
        at = (i, y, k = r) => [Math.cos((i / N) * Math.PI * 2) * k, y, Math.sin((i / N) * Math.PI * 2) * k]
      for (let i = 0; i < N; i++) {
        const m = ((i + 0.5) / N) * Math.PI * 2
        face(
          { n: [Math.cos(m), 0, Math.sin(m)], c: [at(i + 1, y0), at(i, y0), at(i, y1), at(i + 1, y1)] },
          PAINT[colour],
        )
        face({ n: [0, 1, 0], c: [at(i + 1, y1), at(i, y1), [0, y1, 0], [0, y1, 0]] }, PAINT[colour])
        face({ n: [0, -1, 0], c: [at(i, y0), at(i + 1, y0), [0, y0, 0], [0, y0, 0]] }, PAINT[colour])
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
  const DEG = { n: 0, w: 90, s: 180, e: 270 }
  const pane = (f, spot = p => p, way = n => n) => {
    for (const i of QUAD) {
      glass.position.push(...spot(f.c[i]))
      glass.normal.push(...way(f.n))
    }
  }

  /* ----- The rooms ----- */
  const highAt = (x, z) =>
      inn.gaps.some(g => x > g[0] && x < g[1] && z > g[2] && z < g[3]) ? HEAD : (inn.room(x, z)?.high ?? 0),
    stairs = table.stairs,
    // Everywhere a wall might meet something: along x, and along z.
    all = [...inn.rooms.flatMap(r => r.parts), ...inn.gaps, ...inn.solids.map(s => s.r)],
    edges = { 0: all.flatMap(r => [r[0], r[1]]), 2: all.flatMap(r => [r[2], r[3]]) },
    hole = stairs && [stairs.to, stairs.from - 1.3, ...stairs.side],
    WHITE = [1, 1, 1]
  const rooms = function* () {
    for (const r of inn.rooms)
      for (const part of r.parts) {
        floorAndCeiling(r, part)
        yield
      }
    for (const [x0, x1, z0, z1] of inn.gaps) sheet(boxFaces(x0, x1, -1, 0, z0, z1)[4], WHITE, { floor: true })
    for (const { r, look } of inn.solids) {
      if (!['white', 'green', 'grey'].includes(look)) continue
      for (const face of boxFaces(r[0], r[1], 0, 1, r[2], r[3]).slice(0, 4)) wallFace(r, face, look)
      yield
    }
    for (const d of table.doors) {
      overDoorway(d)
      if (!d.hinge) continue
      openDoor(d)
      yield
    }
    for (const door of table.shut) shutDoor(...door)
    yield
    for (const r of inn.rooms) for (const lamp of r.lights) ceilingLamp(r, ...lamp)
    for (const raft of table.rafts ?? []) hangingCeiling(...raft)
    for (const [x0, x1, z0, z1] of table.beams ?? [])
      for (const f of boxFaces(x0, x1, 2.92, 3.3, z0, z1)) if (f.n[1] <= 0) sheet(f, PAINT.timber, { size: 0.7 })
    yield
    for (const { r, look } of inn.solids) STANDING[look]?.(...r)
    if (stairs) flight()
    yield
    for (const [kind, x, z, deg, long] of table.furniture) {
      const g = thing(x, z, deg)
      KINDS[kind](g.box, long, g.disc, g.word, more => thing(x, z, deg + more, g.cube).box)
      if (Math.random() < 0.15) yield
    }
    for (const sign of table.signs ?? []) hangingSign(...sign)
    if (table.lamp) outsideLamp(...table.lamp)
    for (const block of table.upstairs ?? []) upstairs(...block)
    for (const window of table.glass) bigWindow(window)
  }
  function floorAndCeiling(r, part) {
    const [x0, x1, z0, z1] = part
    sheet(boxFaces(x0, x1, -1, 0, z0, z1)[4], WHITE, { floor: true, size: 0.45 })
    for (const [a, b, c, d] of hole ? cutOut(part, [hole]) : [part])
      sheet(boxFaces(a, b, r.high, 9, c, d)[5], PAINT[r.tiles ? 'tiles' : 'deck'], {
        size: r.tiles ? 0.6 : 0.5,
        tone: r.tiles ? undefined : i => (i % 2 ? 0.86 : 1),
      })
    if (!r.tiles) return
    // The strips between ceiling tiles.
    const g = thing(0, 0, 0, around((x0 + x1) / 2, r.high - 0.3, (z0 + z1) / 2))
    for (let x = x0 + 0.6; x < x1 - 0.1; x += 0.6)
      g.face(boxFaces(x - 0.006, x + 0.006, r.high - 0.004, 9, z0, z1)[5], PAINT.grey)
    for (let z = z0 + 0.6; z < z1 - 0.1; z += 0.6)
      g.face(boxFaces(x0, x1, r.high - 0.004, 9, z - 0.006, z + 0.006)[5], PAINT.grey)
  }
  // One side of a wall, each stretch up to the ceiling of the room it faces.
  function wallFace([x0, x1, z0, z1], { n }, look) {
    const alongZ = Boolean(n[0]),
      at = alongZ ? (n[0] > 0 ? x1 : x0) : n[2] > 0 ? z1 : z0,
      way = alongZ ? (n[0] > 0 ? 'e' : 'w') : n[2] > 0 ? 's' : 'n',
      [from, to] = alongZ ? [z0, z1] : [x0, x1],
      meets = edges[alongZ ? 2 : 0].filter(v => v > from && v < to),
      stops = [...new Set([from, ...meets, to])].sort((p, q) => p - q)
    // How high the wall goes there. 0 where nobody can see it.
    const topAt = middle => {
      const [x, z] = alongZ ? [at + n[0] * 0.03, middle] : [middle, at + n[2] * 0.03]
      if (dark.some(q => within(q, x, z))) return 0
      return hole && within(hole, x, z) ? 3.6 : highAt(x, z)
    }
    // Join stretches with the same ceiling, so there are no more seams than there have to be.
    const runs = []
    for (let k = 0; k + 1 < stops.length; k++) {
      const [a, b] = [stops[k], stops[k + 1]]
      if (b - a < 0.005) continue
      const top = topAt((a + b) / 2)
      if (!top) continue
      const last = runs.at(-1)
      if (last && last[1] === a && last[2] === top) last[1] = b
      else runs.push([a, b, top])
    }
    for (const [a, b, top] of runs) {
      sheet(upright(way, at, a, b, 0, top), PAINT[look], { size: 0.55 })
      sheet(upright(way, at + (n[0] + n[2]) * 0.008, a, b, 0, 0.09), PAINT.skirt, { size: 0.55 })
    }
  }
  const alongX = ([x0, x1, z0, z1]) => x1 - x0 > z1 - z0
  // The wall over a doorway.
  function overDoorway({ gap }) {
    const [x0, x1, z0, z1] = gap
    if (table.glass.some(g => g.door && x1 === g.at)) return
    for (const f of boxFaces(x0, x1, HEAD, 3.3, z0, z1)) {
      const under = f.n[1] < 0,
        side = !f.n[1] && (alongX(gap) ? f.n[2] : f.n[0])
      if (under) sheet(f, PAINT.white, { size: 0.55 })
      if (!side) continue
      const top = highAt((x0 + x1) / 2 + f.n[0] * (x1 - x0), (z0 + z1) / 2 + f.n[2] * (z1 - z0))
      if (top > HEAD) sheet({ n: f.n, c: f.c.map(([x, y, z]) => [x, Math.min(y, top), z]) }, PAINT.white, { size: 0.55 }) // prettier-ignore
    }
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
    const over = (table.rafts ?? []).some(([a, b]) => a === x && b === z),
      y = over ? 2.82 : r.high,
      g = thing(x, z, 0, DIM)
    if (r.tiles || over) return g.box('lamp', -w / 2, w / 2, y - 0.012, y, -l / 2, l / 2, 1.5)
    // Hung on wires from the open ceiling.
    g.box('white', -w / 2, w / 2, y - 0.34, y - 0.28, -l / 2, l / 2)
    g.box('lamp', -w / 2 + 0.02, w / 2 - 0.02, y - 0.35, y - 0.34, -l / 2 + 0.02, l / 2 - 0.02, 1.5)
    for (const s of [-1, 1]) g.box('dark', -0.004, 0.004, y - 0.28, y, s * l * 0.4 - 0.004, s * l * 0.4 + 0.004)
  }
  // A square of tiles hung under the open ceiling.
  function hangingCeiling(x, z, w, l) {
    sheet(boxFaces(x - w / 2, x + w / 2, 2.82, 3, z - l / 2, z + l / 2)[5], PAINT.tiles, {
      size: 0.6,
      tone: (i, j) => 0.97 + 0.03 * ((i + j) % 2),
    })
    const g = thing(x, z, 0, around(x, 2.7, z))
    g.box('tiles', -w / 2, w / 2, 2.822, 2.86, -l / 2, l / 2)
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.box('dark', a * w * 0.4 - 0.004, a * w * 0.4 + 0.004, 2.86, 3.3, b * l * 0.4 - 0.004, b * l * 0.4 + 0.004) // prettier-ignore
  }
  // Posts, the boards between them and the rope at the stairs. Each stands on the floor plan's [x0, x1, z0, z1].
  const STANDING = {
    post(x0, x1, z0, z1) {
      const [cx, cz, w, l] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0],
        g = thing(cx, cz, 0, around(cx, 1.6, cz)),
        top = Math.min(3.3, inn.room(cx, cz)?.high ?? 3.3)
      for (const s of [-1, 1]) {
        g.box('timber', s * (w / 2 - 0.065) - 0.065, s * (w / 2 - 0.065) + 0.065, 0.12, top, -l / 2, l / 2)
        g.box('black', s * (w / 2 - 0.065) - 0.07, s * (w / 2 - 0.065) + 0.07, 0, 0.14, -l / 2 - 0.005, l / 2 + 0.005)
      }
    },
    boards(x0, x1, z0, z1) {
      const [cx, cz, h] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2],
        g = thing(cx, cz, 0, around(cx, 1.4, cz))
      for (const s of [-1, 1]) {
        g.box('steel', s * (h - 0.03) - 0.02, s * (h - 0.03) + 0.02, 0, 2.05, -0.02, 0.02)
        g.box('steel', s * (h - 0.03) - 0.03, s * (h - 0.03) + 0.03, 0, 0.04, -0.2, 0.2)
      }
      g.box('steel', -h, h, 0.72, 2.06, -0.03, 0.03)
      g.box('tiles', -h + 0.04, h - 0.04, 0.76, 2.02, 0.03, 0.033)
      g.box('cork', -h + 0.04, h - 0.04, 0.76, 2.02, -0.033, -0.03)
    },
    rope(x0, x1, z0, z1) {
      const [cx, cz, l] = [(x0 + x1) / 2, (z0 + z1) / 2, z1 - z0],
        g = thing(cx, cz, 0, around(cx, 0.8, cz))
      for (const z of [-l / 2 + 0.16, l / 2 - 0.16]) {
        g.box('black', -0.035, 0.035, 0.02, 0.98, z - 0.035, z + 0.035)
        g.box('black', -0.12, 0.12, 0, 0.03, z - 0.12, z + 0.12)
      }
      g.box('blue', -0.004, 0.004, 0.86, 0.91, -l / 2 + 0.16, l / 2 - 0.16)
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
  function upstairs(colour, x0, x1, z0, z1, y0, y1) {
    const g = thing(0, 0, 0, UPPER)
    for (const f of boxFaces(x0, x1, y0, y1, z0, z1)) {
      const isCeilingBelow = f.n[1] < 0 && y0 === 3.3 // that has its own drawing
      if (!isCeilingBelow) g.face(f, PAINT[colour])
    }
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
  // One odd-shaped piece of white wall, lit at its corners.
  function wallOf(c, n) {
    push(
      c,
      n,
      PAINT.white,
      null,
      c.map(([x, y, z]) => [...light(x, Math.min(y, 3), z, ...n).map(v => v * (y < 0.1 ? 0.76 : 1)), 0]),
    )
  }
  // The stairs climb from `from` to `to`, with a half wall beside them.
  function flight() {
    const { from, to, side, rise } = stairs,
      [z0, z1] = side,
      n = 21,
      run = (from - to) / (n - 1),
      up = rise / n
    const inner = z1 - 0.12
    for (let i = 0; i < n - 1; i++) {
      const x1 = from - run * i,
        x0 = x1 - run,
        y = up * (i + 1),
        g = thing(
          (x0 + x1) / 2,
          (z0 + inner) / 2,
          0,
          y < 2.2 ? around((x0 + x1) / 2, y + 0.4, (z0 + inner) / 2) : UPPER,
        )
      g.face(boxFaces(-run / 2, run / 2, y - up, y, (z0 - inner) / 2, (inner - z0) / 2)[4], PAINT.slab)
      g.face(boxFaces(-run / 2, run / 2, y - up, y, (z0 - inner) / 2, (inner - z0) / 2)[2], PAINT.grey)
      g.box('dark', run / 2 - 0.04, run / 2 + 0.004, y, y + 0.004, (z0 - inner) / 2, (inner - z0) / 2)
    }
    // The half wall: a sloping top over a flat side, in pieces.
    const line = x => 0.95 + ((from - x) / (from - to)) * rise,
      N = 12
    for (let i = 0; i < N; i++) {
      const b = from - ((from - to) * i) / N,
        a = from - ((from - to) * (i + 1)) / N,
        mid = around((a + b) / 2, 1.2, z1 + 0.05),
        g = thing(0, 0, 0, mid),
        [ya, yb] = [line(a), line(b)],
        // Upstairs it goes on, but the ceiling hides it.
        cut = y => Math.min(y, 4.55)
      wallOf([[a, 0, z1], [b, 0, z1], [b, cut(yb), z1], [a, cut(ya), z1]], [0, 0, 1]) // prettier-ignore
      g.face({ n: [0, 0, -1], c: [[b, 0, inner], [a, 0, inner], [a, cut(ya), inner], [b, cut(yb), inner]] }, PAINT.white) // prettier-ignore
      for (const [y, c] of [[0.03, 'timber']])
        g.face({ n: [0, 1, 0], c: [[a, cut(ya) + y, z1 + 0.02], [b, cut(yb) + y, z1 + 0.02], [b, cut(yb) + y, inner - 0.02], [a, cut(ya) + y, inner - 0.02]] }, PAINT[c]) // prettier-ignore
      g.face({ n: [0, 0, 1], c: [[a, cut(ya) - 0.02, z1 + 0.02], [b, cut(yb) - 0.02, z1 + 0.02], [b, cut(yb) + 0.03, z1 + 0.02], [a, cut(ya) + 0.03, z1 + 0.02]] }, PAINT.timber) // prettier-ignore
    }
    const e = thing(0, 0, 0, around(from + 0.2, 0.6, z1))
    e.face({ n: [1, 0, 0], c: [[from, 0, z1], [from, 0, inner], [from, 0.95, inner], [from, 0.95, z1]] }, PAINT.white) // prettier-ignore
    // The edges of the floor above, round the opening.
    const u = thing(0, 0, 0, UPPER),
      [h0, h1] = [hole[0], hole[1]]
    u.face({ n: [0, 0, -1], c: [[h1, 3.3, z1], [h0, 3.3, z1], [h0, 3.6, z1], [h1, 3.6, z1]] }, PAINT.white) // prettier-ignore
    u.face({ n: [-1, 0, 0], c: [[h1, 3.3, z0], [h1, 3.3, z1], [h1, 3.6, z1], [h1, 3.6, z0]] }, PAINT.white) // prettier-ignore
  }
  return (async () => {
    for (const _ of rooms()) if (breathe) await breathe()
    return { out, glass, words }
  })()
}
