// The west-facing terrace on the modern south wing. The retaining wall, glass and silver
// door frames are visible from the lawn. The depth is estimated from the path and ground scan.
import { between, glazed, made, rect, TEXTURE } from './kit.js'
import { stone, dressed, foot } from './ikb-stone.js'
import { railPosts } from './ikb-entrance.js'

const [NORTH, CORNER, SOUTH] = [21.4, 40.4, 48.7],
  [BAY, BACK, EDGE, LEVEL] = [22.2, 20.8, 26.4, 88.22]
// The oblique view shows a handrail at the end of the glass. The riser count is an estimate.
const [STAIR, COUNT, RUN, RISE] = [46.3, 7, 0.34, 0.17]
// The path slopes away from the wall. The outer side needs a low step to meet it.
// Leave room for two people on the 1.8 m path centred at w = 23.6.
const OPEN = 24.7,
  PATH = SOUTH + 2.1,
  DROP = 0.32
const threshold = w => LEVEL - DROP * Math.max(0, (w - BAY) / (OPEN - BAY))
const paving = made(TEXTURE.concrete, [0.67, 0.67, 0.65]),
  silver = [0.53, 0.57, 0.58],
  steel = [0.17, 0.22, 0.23],
  pane = glazed({ kind: 6, bay: 2.8, storey: 2.6, frame: 0.09, glass: [0.2, 0.37, 0.45] }),
  door = glazed({ kind: 6, bay: 1, storey: 2.4, frame: 0.09, glass: [0.076, 0.125, 0.14] })

// The south end is open to the paved path that leads to the two mapped flights of steps.
const edges = [
  [
    [NORTH, BAY],
    [NORTH, EDGE],
  ],
  [
    [NORTH, EDGE],
    [STAIR, EDGE],
  ],
  [
    [SOUTH, EDGE],
    [SOUTH, OPEN],
  ],
]
const rails = [STAIR, SOUTH].map(s => [
  [s, EDGE],
  [s, EDGE + RUN * COUNT],
])
export const posts = [...edges, ...rails].flatMap(([a, b]) => railPosts(a, b))
export function floor(s, w) {
  if (s > SOUTH && s <= PATH && w >= BACK && w <= OPEN) return threshold(w)
  if (s >= STAIR && s <= SOUTH && w > EDGE && w <= EDGE + COUNT * RUN) return LEVEL - RISE * Math.ceil((w - EDGE) / RUN)
  if (s >= NORTH && s <= SOUTH && w >= (s < CORNER ? BAY : BACK) && w <= EDGE) return LEVEL
}

export function terrace(kit) {
  kit.boards(
    [
      [NORTH, BAY],
      [CORNER, BAY],
      [CORNER, BACK],
      [SOUTH, BACK],
      [SOUTH, EDGE],
      [NORTH, EDGE],
    ],
    LEVEL,
    paving,
    false,
  )
  for (const [a, b] of edges) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.9)
    kit.wall(a, b, foot(kit, a, b), LEVEL - 0.47, stone)
    kit.wall(a, b, LEVEL - 0.47, LEVEL, dressed)
    kit.clear(a, b, LEVEL + 0.02, LEVEL + 1.1, [0.32, 0.58, 0.59, 0.28])
    kit.bar([...a, LEVEL + 1.12], [...b, LEVEL + 1.12], 0.066, 0.07, silver)
    for (let i = 0; i < n; i++) {
      const p = between(a, b, (i + 0.5) / n)
      kit.bar([...p, LEVEL], [...p, LEVEL + 0.69], 0.07, 0.07, steel)
    }
  }
  for (let k = 0; k < COUNT; k++) {
    const v = EDGE + k * RUN,
      y = LEVEL - (k + 1) * RISE
    kit.boards(rect(STAIR, SOUTH, v, v + RUN), y, paving, false)
    kit.wall([STAIR, v], [SOUTH, v], y, y + RISE, dressed)
    kit.wall([STAIR, v + RUN], [STAIR, v], 86.4, y, stone)
    kit.wall([SOUTH, v], [SOUTH, v + RUN], 86.4, y, stone)
  }
  const end = EDGE + RUN * COUNT
  kit.wall([STAIR, end], [SOUTH, end], 86.4, LEVEL - COUNT * RISE, dressed)
  for (const [a, b] of rails) {
    kit.bar([...a, LEVEL + 0.96], [...b, LEVEL + 0.96 - COUNT * RISE], 0.055, 0.055, steel)
    for (const t of [0, 0.5, 1]) {
      const p = between(a, b, t),
        y = LEVEL - COUNT * RISE * t
      kit.bar([...p, y - 0.2], [...p, y + 0.96], 0.045, 0.045, steel)
    }
  }
  // The low edge at the opening meets sloping ground.
  kit.boards(rect(SOUTH, PATH, BACK, BAY), LEVEL, paving, false)
  const slope = rect(SOUTH, PATH, BAY, OPEN).reverse()
  kit.panel(
    slope.map(([s, w]) => [s, w, threshold(w)]),
    paving,
    slope.map(([s, w]) => [s + 40, w + 40]),
  )
  const low = threshold(OPEN)
  kit.panel(
    [
      [SOUTH, OPEN, low],
      [SOUTH, BAY, LEVEL],
      [SOUTH, OPEN, LEVEL],
    ],
    dressed,
    [
      [0, 30],
      [OPEN - BAY, 30 + DROP],
      [0, 30 + DROP],
    ],
  )
  kit.wall([SOUTH, OPEN], [PATH, OPEN], 87.4, low, dressed)
  kit.wall([PATH, OPEN], [PATH, BAY], 87.4, [low, LEVEL], dressed)
  kit.wall([PATH, BAY], [PATH, BACK], 87.4, LEVEL, dressed)
  frame(kit, 43.6, BACK, 1)
}

// A shallow projecting sill separates the fine screen above from a continuous band of glass.
export function terraceFront(kit, top) {
  const a = [NORTH, BAY],
    b = [CORNER, BAY]
  kit.wall(a, b, LEVEL, LEVEL + 2.38, pane)
  kit.wall(a, b, LEVEL + 2.38, top, pane)
  kit.box(NORTH, CORNER, BAY, BAY + 0.045, LEVEL + 2.35, LEVEL + 2.43, silver)
  kit.box(NORTH, CORNER, BAY, BAY + 0.51, top - 0.25, top, silver)
  kit.box(NORTH, CORNER, BAY, BAY + 0.06, top - 0.89, top - 0.83, steel)
  for (const s of [28.05, 33.9]) frame(kit, s, BAY, 2)
}

function frame(kit, centre, w, leaves) {
  const half = leaves * 0.48,
    head = LEVEL + 2.35
  kit.wall([centre - half, w + 0.07], [centre + half, w + 0.07], LEVEL, head, door)
  kit.box(centre - half - 0.045, centre + half + 0.045, w + 0.076, w + 0.16, head, head + 0.09, silver)
  for (let i = 0; i <= leaves; i++) {
    const s = centre - half + 0.96 * i
    kit.box(s - 0.04, s + 0.04, w + 0.076, w + 0.16, LEVEL, head, silver)
  }
  kit.strip([centre - half, w + 0.1], [centre + half, w + 0.1], LEVEL, LEVEL + 0.2, silver)
  for (const d of leaves === 2 ? [-0.09, 0.09] : [0.38])
    kit.bar([centre + d, w + 0.17, LEVEL + 0.9], [centre + d, w + 0.17, LEVEL + 1.29], 0.037, 0.05, steel)
}
