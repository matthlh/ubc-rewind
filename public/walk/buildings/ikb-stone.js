// The stonework of the Irving K. Barber Learning Centre's old library: its two kinds of stone, and the pieces its walls
// are put together from. ikb.js and ikb-entrance.js both build with these.
import { between, made, sides, TEXTURE } from './kit.js'

const GRANITE = [0.37, 0.37, 0.365],
  DRESSED = [0.57, 0.595, 0.6]
export const stone = made(TEXTURE.granite, GRANITE, { seed: 0.4 }),
  // The smooth, paler stone that is cut to shape around the windows and along the tops of the walls.
  dressed = made(TEXTURE.panel, DRESSED, { seed: 0.4, accent: [0, 0, 0, 7] }),
  // Leaded lights between stone mullions. The bay and storey are the size of one light.
  lights = (bay, storey) =>
    made(TEXTURE.panel, DRESSED, {
      win: [0.98, 0.98, 0.01, 0.015],
      ...{ kind: 7, bay, storey, frame: 0.027, glass: [0.245, 0.28, 0.255], seed: 0.4 },
    })
const DARK = [0.05, 0.075, 0.085]
export const CUT = [0.36, 0.37, 0.39],
  // Dressed stone as one plain colour, for small pieces.
  CAP = [0.21, 0.21, 0.2],
  // The darker squares in a panel of stone squares.
  SQUARE = [0.2, 0.21, 0.23]
// How wide the jambs, head and sill are round a small window.
export const SLIM = [0.2, 0.25, 0.15]

export const foot = (kit, a, b) => Math.min(kit.ground(...a), kit.ground(...b)) - 0.5
export const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k]
export function block(kit, ring, y0, y1, style, top = CUT) {
  for (const [a, b] of sides(ring)) kit.wall(a, b, y0 ?? foot(kit, a, b), y1, style)
  kit.lid(ring, y1, top)
}
// A window in its frame of dressed stone: the opening, then the two jambs, the head and the sill. A doorway has no sill.
// more is anything else to say about the opening, such as how deep it is set.
export const framed = (s0, s1, y0, y1, look, [jamb, head, sill] = [0.3, 0.3, 0.2], more = {}) =>
  [
    { s0, s1, y0, y1, look, ...more },
    { s0: s0 - jamb, s1: s0, y0: y0 - sill, y1: y1 + head, look: dressed },
    { s0: s1, s1: s1 + jamb, y0: y0 - sill, y1: y1 + head, look: dressed },
    { s0, s1, y0: y1, y1: y1 + head, look: dressed },
    { s0, s1, y0: y0 - sill, y1: y0, look: dressed },
  ].filter(piece => piece.y1 > piece.y0)

// How high a pointed arch is, x metres from its middle. half is half its width, spring is where its sides stop and top
// is its point.
export const arch =
  ({ half, spring, top }) =>
  x => {
    // The arch flattens towards the middle but still comes to a point.
    const t = Math.abs(x) / half
    return top - (top - spring) * t * (0.56 + 0.44 * t)
  }
// Places across an arch from one side to the other, close enough together to look curved.
export const across = (half, n = 12) => Array.from({ length: n + 1 }, (_, i) => -half + (2 * half * i) / n)

// Where things are on the wall from a to b: s metres along it, back metres behind its face, y high.
const within = (a, b) => {
  const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
    out = [-(b[1] - a[1]) / run, (b[0] - a[0]) / run]
  return (s, back, y) => [...add(between(a, b, s / run), out, -back), y]
}

/* ---------- Shade ---------- */
// The game's sun never moves and faces the stone front almost square on, so very little on it throws a shadow that
// shows. The shade is drawn on instead, where photographs show it: in the window recesses, under the hoods and the
// copings, and where the blocks meet the hall. How dark and how wide each piece is, is judged by eye.
// How dark each corner of a piece is, from the bottom left round to the top left. The last two are dark at one bottom
// corner only.
const FADE = {
  ...{ top: [0, 0, 1, 1], bottom: [1, 1, 0, 0], left: [1, 0, 0, 1], right: [0, 1, 1, 0], all: [1, 1, 1, 1] },
  ...{ leftFoot: [1, 0, 0, 0], rightFoot: [0, 1, 0, 0] },
}
// Shade on the wall from a to b, from s0 to s1 metres along it and from y0 up to y1, fading the way that is named in
// FADE. dark is how dark it gets: kit.shadow says what the numbers mean. behind is how far back from the wall's face it
// is, for shade on the glass of a window.
export function shade(kit, a, b, s0, s1, y0, y1, fade, dark, behind = 0) {
  const at = within(a, b),
    back = behind - 0.03
  kit.shadow(
    [at(s0, back, y0), at(s1, back, y0), at(s1, back, y1), at(s0, back, y1)],
    FADE[fade].map(v => v * dark),
  )
}

/* ---------- Openings ---------- */
// A flat piece of stone that does not face west or east: a sill, the underside of a head, a slope, a side.
export const flat = (kit, points, style = dressed) =>
  kit.panel(
    points,
    style,
    points.map(p => [p[0] + p[2] + 60, p[1] + 60]),
  )
// A piece of any shape on a wall that faces west.
export const upright = (kit, points, style = dressed) =>
  kit.panel(
    points,
    style,
    points.map(p => [p[0] + 60, p[2]]),
  )
// The stone round the inside of an opening that is deep metres deep: its two sides, its sill and its head. An opening
// with a pointed top gives spring, the height its sides stop at, and its head follows the arch.
export function lining(kit, a, b, h, deep) {
  const at = within(a, b),
    side = h.spring ?? h.y1,
    wall = (s, from, to) => kit.wall(at(s, from, 0).slice(0, 2), at(s, to, 0).slice(0, 2), h.y0, side, dressed)
  wall(h.s0, 0, deep)
  wall(h.s1, deep, 0)
  flat(kit, [at(h.s0, 0, h.y0), at(h.s1, 0, h.y0), at(h.s1, deep, h.y0), at(h.s0, deep, h.y0)])
  if (h.spring === undefined)
    return flat(kit, [at(h.s0, deep, h.y1), at(h.s1, deep, h.y1), at(h.s1, 0, h.y1), at(h.s0, 0, h.y1)])
  const mid = (h.s0 + h.s1) / 2,
    half = (h.s1 - h.s0) / 2,
    top = arch({ half, spring: h.spring, top: h.y1 }),
    xs = across(half)
  for (let i = 0; i + 1 < xs.length; i++) {
    const [p, q] = [xs[i], xs[i + 1]]
    flat(kit, [at(mid + p, deep, top(p)), at(mid + q, deep, top(q)), at(mid + q, 0, top(q)), at(mid + p, 0, top(p))])
  }
}
// A window set back into the wall from a to b: its glass, the stone round the inside of the opening, the stone bars
// between its lights, and the shade of the recess on the glass. It has one light for each bay and storey of its glass.
const [BAR, PROUD] = [0.105, 0.05]
function recess(kit, a, b, h) {
  const at = within(a, b),
    deep = h.deep ?? 0.35,
    flatAt = (s, back) => at(s, back, 0).slice(0, 2),
    side = h.spring ?? h.y1,
    mid = (h.s0 + h.s1) / 2,
    top = h.spring === undefined ? () => h.y1 : arch({ half: (h.s1 - h.s0) / 2, spring: h.spring, top: h.y1 }),
    cols = Math.max(1, Math.round((h.s1 - h.s0) / h.look.bay)),
    rows = Math.max(1, Math.round((h.y1 - h.y0) / h.look.storey))
  kit.wall(flatAt(h.s0, deep), flatAt(h.s1, deep), h.y0, h.y1, h.look)
  lining(kit, a, b, h, deep)
  for (let i = 1; i < cols; i++) {
    const s = h.s0 + ((h.s1 - h.s0) * i) / cols,
      [left, right] = [s - BAR / 2, s + BAR / 2],
      y1 = h.tracery ? h.spring : top(s - mid)
    kit.wall(flatAt(left, PROUD), flatAt(right, PROUD), h.y0, y1, dressed)
    kit.wall(flatAt(left, deep), flatAt(left, PROUD), h.y0, y1, dressed)
    kit.wall(flatAt(right, PROUD), flatAt(right, deep), h.y0, y1, dressed)
  }
  for (let j = 1; j < rows; j++) {
    const y = h.y0 + (((h.tracery ? side : h.y1) - h.y0) * j) / rows,
      [low, high] = [y - BAR / 2, y + BAR / 2]
    if (high > side - 0.2) continue
    kit.wall(flatAt(h.s0, PROUD - 0.012), flatAt(h.s1, PROUD - 0.012), low, high, dressed)
    flat(kit, [at(h.s0, deep, low), at(h.s1, deep, low), at(h.s1, PROUD, low), at(h.s0, PROUD, low)])
    flat(kit, [at(h.s0, PROUD, high), at(h.s1, PROUD, high), at(h.s1, deep, high), at(h.s0, deep, high)])
  }
  const edge = Math.min(0.3, (h.s1 - h.s0) / 4)
  if (h.spring === undefined)
    shade(kit, a, b, h.s0, h.s1, h.y1 - Math.min(0.6, (h.y1 - h.y0) / 3), h.y1, 'top', 1.4, deep)
  shade(kit, a, b, h.s0, h.s0 + edge, h.y0, side, 'left', 1.25, deep)
  shade(kit, a, b, h.s1 - edge, h.s1, h.y0, side, 'right', 1.25, deep)
}
// A wall with things set into it, as kit.facade takes them. Each one that is glass is set back into the wall as a real
// window. One with no look is left as an open hole.
export function windowed(kit, a, b, y0, y1, style, holes) {
  const glass = h => h.look?.win[0] > 0
  kit.facade(
    a,
    b,
    y0,
    y1,
    style,
    holes.map(h => (glass(h) ? { ...h, look: null } : h)),
  )
  for (const h of holes.filter(glass)) recess(kit, a, b, h)
}

/* ---------- Pieces on a wall that faces west ---------- */
// A flat patch: a dark opening, unless it is given another colour.
export const patch = (kit, s0, s1, w, y0, y1, color = DARK) => kit.strip([s0, w], [s1, w], y0, y1, color)
// A course of dressed stone. The heights can be pairs, for a course that slopes.
export const band = (kit, s0, s1, w, y0, y1) => kit.wall([s0, w + 0.04], [s1, w + 0.04], y0, y1, dressed)
// Two rows of stone squares, dark and pale by turns.
export function checks(kit, s0, w, y0, count, size) {
  for (let i = 0; i < count; i++)
    for (const row of [0, 1])
      if ((i + row) % 2 === 0) {
        const [s, y] = [s0 + i * size, y0 + row * size]
        patch(kit, s, s + size, w + 0.04, y, y + size, SQUARE)
      }
}
// The pointed top of an opening: stone filling the two top corners.
export function pointed(kit, s0, s1, w, spring, top, style = stone) {
  const mid = (s0 + s1) / 2,
    half = (s1 - s0) / 2,
    y = arch({ half, spring, top }),
    xs = across(half)
  for (let i = 0; i + 1 < xs.length; i++) {
    const [p, q] = [xs[i], xs[i + 1]],
      corner = p < 0 ? s0 : s1
    upright(
      kit,
      [
        [corner, w, top + 0.02],
        [mid + p, w, y(p)],
        [mid + q, w, y(q)],
      ],
      style,
    )
  }
}
