// IKB's modern wings. The bay screens sit outside the glazing. At the southeast corner you see
// the stairs behind the glass from both streets. These are views into the building, not playable rooms.
import { between, glazed, made, rect, TEXTURE } from './kit.js'
import { add, foot } from './ikb-stone.js'

const SILVER = [0.42, 0.47, 0.47],
  EDGE = [0.15, 0.19, 0.2],
  FRAME = [0.35, 0.27, 0.19],
  BLACK = [0.025, 0.033, 0.035]
const darkGlass = glazed({ kind: 6, bay: 1.56, storey: 3.2, frame: 0.08, glass: [0.215, 0.265, 0.245] })

// Slender projecting fins and a shadowed band at each slab. The south wing has a wider undivided bay.
export function fins(kit, a, b, out, low, top, shades, panes) {
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]),
    columns = Math.round(span / panes.bay),
    at = (i, d) => add(between(a, b, i / columns), out, d),
    rows = Math.round((top - low) / panes.storey)
  for (let i = 0; i <= columns; i++) {
    const p = at(i, 0.025),
      q = at(i, shades ? 0.36 : 0.18)
    kit.strip(p, q, low, top, EDGE)
    const along = [(b[0] - a[0]) / span, (b[1] - a[1]) / span]
    kit.strip(add(q, along, -0.033), add(q, along, 0.033), low, top, SILVER)
  }
  for (let i = 0; i < rows; i++) {
    const y = low + ((top - low) * i) / rows,
      slab = i % (shades ? 2 : 3) === 0
    if (slab) kit.strip(at(0, 0.026), at(columns, 0.026), y, y + 0.27, EDGE)
    if (shades) {
      const p = at(0, 0.036),
        q = at(columns, 0.036),
        d = slab ? 0.49 : 0.32
      kit.face(
        [
          [...p, y],
          [...q, y],
          [...at(columns, d), y],
          [...at(0, d), y],
        ],
        SILVER,
      )
      kit.strip(at(0, d), at(columns, d), y - 0.035, y + 0.04, SILVER)
    }
  }
}

// The three pairs of glass doors form a single entry in the campus door data.
export function eastDoors(kit, { north, south, step: w, front, under }) {
  const centre = -0.1,
    ground = kit.ground(centre, w - 0.8),
    a = [south, w],
    b = [north, w],
    // Keep one view of the lobby across the wall and all three pairs of doors.
    lobby = start => ({ ...darkGlass, accent: [centre - start, ground, 0, 9] })
  kit.wall(a, b, foot(kit, a, b), ground + 3.32, lobby(south))
  kit.wall(a, b, ground + 3.32, under, lobby(south))
  kit.box(north, south, w - 0.105, w - 0.02, ground + 3.23, ground + 3.39, SILVER)
  for (let i = 0; i <= 10; i++) {
    const s = between(a, b, i / 10)[0]
    kit.strip([s + 0.024, front], [s - 0.024, front], under - 0.075, under, BLACK)
    kit.lid(rect(s - 0.024, s + 0.024, front, w), under - 0.075, EDGE, { down: true })
    if (i % 2 === 1)
      kit.lid(rect(s - 0.074, s + 0.074, w - 0.9, w - 0.75), under - 0.085, [1, 0.84, 0.52], { down: true })
  }
  for (const x of [centre - 2.88, centre, centre + 2.88]) {
    const y = kit.ground(x, w - 0.8) - 0.035,
      head = y + 2.54
    for (const way of [-1, 1]) {
      const s = x + way * 1.04
      kit.box(s - 0.077, s + 0.077, w - 0.26, w - 0.012, y, head, FRAME)
      const handle = x + way * 0.112
      kit.box(handle - 0.015, handle + 0.015, w - 0.187, w - 0.128, y + 0.58, y + 1.81, SILVER)
      for (const h of [0.6, 1.78])
        kit.box(handle - 0.016, handle + 0.016, w - 0.136, w - 0.046, y + h, y + h + 0.028, EDGE)
    }
    kit.box(x - 1.12, x + 1.12, w - 0.265, w - 0.013, head, head + 0.13, FRAME)
    kit.strip([x + 0.97, w - 0.08], [x - 0.97, w - 0.08], y, y + 0.19, FRAME)
    kit.strip([x + 0.038, w - 0.085], [x - 0.038, w - 0.085], y + 0.19, head, FRAME)
    kit.wall([x + 0.966, w - 0.06], [x - 0.966, w - 0.06], y + 0.19, head, lobby(x + 0.966))
  }
  // Short glass canopies on either side of the suspended front.
  for (const [start, stop] of [
    [north - 7.2, north],
    [south, south + 7.1],
  ]) {
    kit.pane(rect(start, stop, w - 1.35, w).map(p => [...p, 89.6]))
    kit.bar([start, w - 1.35, 89.6], [stop, w - 1.35, 89.6], 0.07, 0.09, SILVER)
    for (let i = 0; i <= 4; i++) {
      const s = start + ((stop - start) * i) / 4
      kit.bar([s, w, 89.45], [s, w - 1.35, 89.56], 0.09, 0.08, SILVER)
    }
  }
  for (const x of [south, north]) {
    kit.box(x - 0.16, x + 0.16, front - 0.075, w + 0.02, under - 0.035, under + 14.1, SILVER)
  }
}

// Thin glazed canopies with exposed ribs. The face along East Mall continues past the corner.
export function awning(kit) {
  const y = 89.47
  for (const [l, r, u, v] of [
    [
      [54, -26.31],
      [13.8, -26.31],
      [54, -29.12],
      [13.8, -29.12],
    ],
    [
      [54, -12],
      [54, -29.12],
      [55.65, -12],
      [55.65, -29.12],
    ],
  ]) {
    kit.pane([
      [...l, y],
      [...r, y],
      [...v, y],
      [...u, y],
    ])
    kit.bar([...u, y], [...v, y], 0.068, 0.09, EDGE)
    const n = Math.round(Math.hypot(r[0] - l[0], r[1] - l[1]) / 1.6)
    for (let i = 0; i <= n; i++) {
      const near = between(l, r, i / n),
        far = between(u, v, i / n)
      kit.bar([...near, y - 0.1], [...far, y - 0.015], 0.075, 0.1, SILVER)
    }
  }
}

// A return stair behind the large corner panes. The red wall and pale strings show through in the dusk photo.
export function stairwell(kit) {
  const low = 89.9,
    high = 101.6,
    red = made(TEXTURE.panel, [0.73, 0.109, 0.053], { accent: [0.22, 0.045, 0.015, 6] })
  const lobby = glazed({
      kind: 6,
      bay: 2.4,
      storey: 3.9,
      glass: [0.13, 0.16, 0.15],
      frame: 0.14,
      seed: 0.78,
      accent: [0.06, 0.043, 0.023, 6],
    }),
    light = made(TEXTURE.panel, [1.2, 1.18, 1.08], { accent: [1.65, 1.08, 0.48, 6] })
  kit.wall([45, -12], [45, -27], low, high, lobby)
  kit.wall([54, -12], [45, -12], low, high, lobby)
  kit.wall([47.2, -17], [47.2, -22.6], low, high, red)
  kit.wall([51.2, -17.98], [47.2, -17.98], low, high, red)
  kit.lid(rect(45, 54, -27, -12), high, EDGE, { down: true })
  kit.lid(rect(45, 54, -27, -12), low, BLACK)
  for (let i = 0; i < 3; i++) {
    const y = low + i * 3.9
    for (const x of [48.5, 51.8]) kit.boards(rect(x - 0.19, x + 0.19, -26.2, -25.8), y + 3.88, light)
    // The landing edges and tread lines stay visible through the street glazing.
    kit.box(47.2, 53.45, -26.6, -24.6, y, y + 0.22, EDGE)
    kit.box(47.2, 53.45, -19, -16.5, y + 1.95, y + 2.17, EDGE)
    for (const way of [-1, 1]) {
      const x = way < 0 ? 49.2 : 52.15,
        start = way < 0 ? y : y + 1.95
      const from = way < 0 ? -24.6 : -19,
        to = way < 0 ? -19 : -24.6
      kit.bar([x, from, start + 0.1], [x, to, start + 2.05], 2.08, 0.24, SILVER)
      for (let j = 0; j < 11; j++) {
        const z = from + ((to - from) * (j + 0.5)) / 11,
          h = start + (1.95 * (j + 1)) / 11
        kit.lid(rect(x - 1.07, x + 1.07, z - 0.258, z + 0.258), h + 0.235, SILVER)
        kit.strip([x + 1.08, z + 0.25], [x + 1.08, z - 0.25], h + 0.055, h + 0.235, SILVER)
      }
      for (const rise of [0.45, 1.18])
        kit.bar([x + 1, from, start + rise], [x + 1, to, start + 1.95 + rise], 0.04, 0.045, EDGE)
      for (let j = 0; j <= 4; j++) {
        const z = from + ((to - from) * j) / 4,
          h = start + (1.95 * j) / 4
        kit.strip([x + 1, z - 0.022], [x + 1, z + 0.022], h + 0.16, h + 1.2, SILVER)
      }
    }
  }
  for (const [a, b, out, cols] of [
    [[54, -12], [54, -27], [1, 0], 5],
    [[54, -27], [45, -27], [0, -1], 3],
  ]) {
    kit.clear(a, b, low, high, [0.09, 0.32, 0.32, 0.39])
    for (let i = 0; i <= cols; i++) {
      if (i === 0 && out[1] === -1) continue // shared corner post
      const p = between(a, b, i / cols)
      kit.bar([...p, low], [...p, high], 0.1, 0.105, EDGE)
    }
    for (let j = 0; j <= 9; j++) {
      const y = low + ((high - low) * j) / 9
      kit.bar([...add(a, out, 0.08), y], [...add(b, out, 0.08), y], 0.12, 0.085, SILVER)
    }
  }
}
