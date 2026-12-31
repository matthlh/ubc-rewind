// What the hand-built buildings (nest.js, totem-house.js) are put together from. Everything goes into the same lists as
// the other buildings' walls and roofs, so a hand-built one gets the same photo textures, windows and far shadows and
// costs no extra draw calls. Only clear glass is a mesh of its own.
import * as THREE from 'three'
import { QUAD } from '../engine/maths.js'
import { KIND } from './roof.js'

// The photo textures that facade.js has, and how many metres of wall one copy covers.
// granite is a photograph of the old library's own wall, the Irving K. Barber Learning Centre's.
export const TEXTURE = { board: 0, concrete: 1, brick: 2, darkBrick: 3, stone: 4, panel: 5, cedar: 6, granite: 7 }
const SIZE = [3.2, 3, 2.2, 1.5, 2.6, 3, 2.4, 3.8]
const NOTHING = [0, 0, 0, 0]

const area = ring =>
  ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length]
    return s + p[0] * q[1] - q[0] * p[1]
  }, 0) / 2
// The sides of an outline, each from left to right as seen from outside.
export function sides(ring) {
  const r = area(ring) < 0 ? ring : [...ring].reverse()
  return r.map((a, i) => [a, r[(i + 1) % r.length]])
}
export const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const pair = y => (Array.isArray(y) ? y : [y, y])

// What a wall is made of: a texture and a tint. Give it win [width, height, sill, how deep] to get windows, one per bay
// and storey, drawn like every other building's. kind 0 has blinds, 1 has dark panels at each floor, 4 staggers windows,
// 6 is one reflective pane per cell and 7 adds lead strips. The last number of accent selects the surface treatment
// in facade.js. 5 draws precast joints, 6 lights the face at night,
// 7 draws dressed stone courses, 8 is framed door glass and 9 is the glazed East Mall lobby.
export const made = (texture, tint, more = {}) => ({
  texture,
  tint,
  win: NOTHING,
  kind: 0,
  bay: 3,
  storey: 4,
  glass: [0.9, 1, 1.05],
  frame: 0.4,
  accent: NOTHING,
  seed: 0.37,
  ...more,
})
export const glazed = (more = {}) =>
  made(TEXTURE.panel, [0.3, 0.3, 0.3], { win: [0.985, 0.97, 0.015, 0.08], kind: 4, bay: 1.6, ...more })

export class Kit {
  // place turns the building's own (along, across) metres into the world's (x, z).
  constructor({ wall, roof, shade, glass, land, b, place }) {
    Object.assign(this, { walls: wall, roofs: roof, shades: shade, panes: glass, land, b, place })
    this.year = [b.year]
    this.top = [b.height + 6]
  }
  spot([u, v, y]) {
    const [x, z] = this.place(u, v)
    return [x, y, z]
  }
  ground(u, v) {
    return this.land.at(...this.place(u, v))
  }
  turn([u, v, y]) {
    const [x0, z0] = this.place(0, 0),
      [x, z] = this.place(u, v)
    return [x - x0, y, z - z0]
  }
  // Corners go anticlockwise as you look at the front: bottom left, bottom right, top right, top left.
  start(points) {
    const corners = points.map(p => this.spot(p)),
      [a, b] = corners,
      last = corners.at(-1),
      p = b.map((v, i) => v - a[i]),
      q = last.map((v, i) => v - a[i]),
      n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      l = Math.hypot(...n) || 1
    return { corners, order: points.length === 3 ? [0, 1, 2] : QUAD, flat: n.map(v => v / l) }
  }

  /* ---- textured walls ---- */
  // Any flat piece with a photo texture on it. at gives each corner's place on the texture in metres, and grid is
  // [bay, storey, height, length] for the windows.
  panel(points, s, at, grid = [1, 1, 1, 1], normals = null) {
    const w = this.walls,
      { corners, order, flat } = this.start(points)
    for (const i of order) {
      w.position.push(...corners[i])
      w.normal.push(...(normals ? this.turn(normals[i]) : flat))
      w.aM.push(...at[i])
      w.aWall.push(...grid)
      w.aWin.push(...s.win)
      w.aLook.push(s.texture, s.size ?? SIZE[s.texture], s.kind, s.seed)
      w.aTint.push(...s.tint)
      w.aGlass.push(...s.glass, s.frame)
      w.aAccent.push(...s.accent)
      w.aYear.push(...this.year)
      w.aTop.push(...this.top)
    }
  }
  // An upright wall from a to b, left to right as seen from outside. y0 and y1 are heights, or a pair for sloping edges.
  // from is how far along a longer wall this piece starts, so the bricks carry on.
  wall(a, b, y0, y1, s, { from = 0, foot } = {}) {
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [p0, q0] = pair(y0),
      [p1, q1] = pair(y1),
      low = Math.min(p0, q0),
      tall = Math.max(p1, q1) - low
    if (run < 0.01 || tall < 0.01) return
    const holes = s.win[0] > 0,
      // The shader darkens the bottom metre of a wall as if rain had splashed it. Walls up in the air start above that.
      base = foot ?? (holes ? 0 : low - this.b.floor + 21.5),
      m = holes ? 0 : from
    this.panel(
      [
        [...a, p0],
        [...b, q0],
        [...b, q1],
        [...a, p1],
      ],
      s,
      [
        [m, base + p0 - low],
        [m + run, base + q0 - low],
        [m + run, base + q1 - low],
        [m, base + p1 - low],
      ],
      [run / Math.max(1, Math.round(run / s.bay)), tall / Math.max(1, Math.round(tall / s.storey)), tall + 0.5, run],
    )
  }
  // A wall with things set into it: each hole is { s0, s1, y0, y1, look }, s being metres from a. A hole with no look is
  // left open, for whoever calls this to build something in.
  facade(a, b, y0, y1, s, holes = []) {
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
      cuts = [0, run, ...holes.flatMap(h => [h.s0, h.s1])]
        .sort((p, q) => p - q)
        .filter((v, i, l) => !i || v - l[i - 1] > 0.004),
      foot = y0 - this.b.floor + 21.5
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [s0, s1] = [cuts[i], cuts[i + 1]],
        mid = (s0 + s1) / 2,
        p = between(a, b, s0 / run),
        q = between(a, b, s1 / run)
      let y = y0
      for (const h of holes.filter(h => h.s0 < mid && h.s1 > mid).sort((m, n) => m.y0 - n.y0)) {
        if (h.y0 > y) this.wall(p, q, y, h.y0, s, { from: s0, foot: foot + y - y0 })
        y = h.y1
      }
      if (y < y1) this.wall(p, q, y, y1, s, { from: s0, foot: foot + y - y0 })
    }
    for (const h of holes)
      if (h.look) this.wall(between(a, b, h.s0 / run), between(a, b, h.s1 / run), h.y0, h.y1, h.look)
  }
  // A flat ceiling or floor with a photo texture, such as boards.
  boards(ring, y, s, down = true) {
    for (const t of this.cut(ring, down))
      this.panel(
        t.map(p => [...p, y]),
        s,
        t.map(p => [p[0] + 40, p[1] + 40]),
      )
  }
  // A round post, straight or leaning, through points [along, across, height, radius].
  tube(path, s, n = 12) {
    let m = 30
    for (let k = 0; k + 1 < path.length; k++) {
      const p = path[k],
        q = path[k + 1],
        len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]),
        on = (c, t) => [c[0] + Math.cos(t) * c[3], c[1] + Math.sin(t) * c[3], c[2]],
        out = t => [Math.cos(t), Math.sin(t), 0]
      for (let i = 0; i < n; i++) {
        // e is the left edge as you look at it from outside.
        const [f, e] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]
        this.panel(
          [on(p, e), on(p, f), on(q, f), on(q, e)],
          s,
          [
            [30 - e * p[3], m],
            [30 - f * p[3], m],
            [30 - f * p[3], m + len],
            [30 - e * p[3], m + len],
          ],
          undefined,
          [out(e), out(f), out(f), out(e)],
        )
      }
      m += len
    }
  }

  /* ---- plain painted or metal pieces ---- */
  // kind is one from roof.js. Metal has a seam every 0.45 m along the first number of at.
  face(points, color, { kind = KIND.plain, at = null, normals = null } = {}) {
    const r = this.roofs,
      { corners, order, flat } = this.start(points)
    for (const i of order) {
      r.position.push(...corners[i])
      r.normal.push(...(normals ? this.turn(normals[i]) : flat))
      r.uv.push(...(at ? at[i] : [points[i][0], points[i][1]]))
      r.color.push(...color)
      r.aRoof.push(kind, 0.4)
      r.aYear.push(...this.year)
      r.aTop.push(...this.top)
    }
  }
  cut(ring, down) {
    return THREE.ShapeUtils.triangulateShape(
      ring.map(p => new THREE.Vector2(...p)),
      [],
    ).map(f => {
      const [p, q, r] = f.map(i => ring[i]),
        turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
      return turn > 0 === down ? [p, q, r] : [p, r, q]
    })
  }
  // A lid on an outline, at one height or at y(along, across). down makes it a ceiling.
  lid(ring, y, color, { down = false, ...more } = {}) {
    for (const t of this.cut(ring, down))
      this.face(
        t.map(p => [...p, typeof y === 'function' ? y(...p) : y]),
        color,
        more,
      )
  }
  strip(a, b, y0, y1, color, more) {
    const [p0, q0] = pair(y0),
      [p1, q1] = pair(y1)
    this.face(
      [
        [...a, p0],
        [...b, q0],
        [...b, q1],
        [...a, p1],
      ],
      color,
      more,
    )
  }
  // A flat slab: its edge all the way round, a top and an underside.
  slab(ring, y0, y1, color, { top = color, under = color, kind } = {}) {
    for (const [a, b] of sides(ring)) this.strip(a, b, y0, y1, color)
    if (top) this.lid(ring, y1, top, { kind })
    if (under) this.lid(ring, y0, under, { down: true })
  }
  box(u0, u1, v0, v1, y0, y1, color, more) {
    this.slab(rect(u0, u1, v0, v1), y0, y1, color, more)
  }
  // The thin metal edge along the top of a wall, and the back of the wall behind it.
  cap(ring, y, color) {
    for (const [a, b] of sides(ring)) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l],
        out = (p, d) => [p[0] + n[0] * d, p[1] + n[1] * d],
        [p, q, r, s] = [out(a, 0.07), out(b, 0.07), out(b, -0.3), out(a, -0.3)]
      this.strip(p, q, y - 0.2, y + 0.06, color)
      this.face(
        [p, q, r, s].map(c => [...c, y + 0.06]),
        color,
      )
      this.strip(r, s, y - 0.7, y + 0.06, color)
    }
  }
  // A square bar between two points, wide across and tall up.
  bar(p, q, wide, tall, color) {
    const d = q.map((v, i) => v - p[i]),
      l = Math.hypot(...d),
      n = d.map(v => v / l),
      flat = Math.hypot(n[0], n[1]),
      side = flat < 1e-4 ? [1, 0, 0] : [-n[1] / flat, n[0] / flat, 0],
      up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]]
    const at = (c, i, j) => c.map((v, k) => v + side[k] * i * wide * 0.5 + up[k] * j * tall * 0.5)
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    const facing = (points, way) => {
      // Turn the piece round if it came out inside out.
      const { flat: f } = this.start(points),
        w = this.turn(way)
      this.face(f[0] * w[0] + f[1] * w[1] + f[2] * w[2] < 0 ? [...points].reverse() : points, color)
    }
    ring.forEach(([i, j], k) => {
      const [m, o] = ring[(k + 1) % 4],
        way = side.map((v, c) => v * (i + m) + up[c] * (j + o))
      facing([at(p, i, j), at(p, m, o), at(q, m, o), at(q, i, j)], way)
    })
    facing(
      ring.map(([i, j]) => at(p, i, j)),
      n.map(v => -v),
    )
    facing(
      ring.map(([i, j]) => at(q, i, j)),
      n,
    )
  }

  /* ---- clear glass ---- */
  pane(points, tint = [1, 1, 1, 0.2]) {
    const g = this.panes,
      { corners, order, flat } = this.start(points)
    for (const i of order) {
      g.position.push(...corners[i])
      g.normal.push(...flat)
      g.color.push(...tint)
      g.aYear.push(...this.year)
      g.aTop.push(...this.top)
    }
  }
  clear(a, b, y0, y1, tint) {
    const [p0, q0] = pair(y0),
      [p1, q1] = pair(y1)
    this.pane(
      [
        [...a, p0],
        [...b, q0],
        [...b, q1],
        [...a, p1],
      ],
      tint,
    )
  }

  // Soft shade drawn onto a flat piece, for where the sun gives none. dark is how dark each corner is, and it fades
  // between them: 1 is as dark as the line where walls meet the ground, and 1.5 is nearly black. Stand it a few
  // centimetres off the wall it is on.
  shadow(points, dark) {
    const s = this.shades,
      corners = points.map(p => this.spot(p)),
      // Cut the piece in two from the corner that stands out, so a mirrored piece fades the mirrored way.
      order = Math.abs(dark[0] - dark[2]) >= Math.abs(dark[1] - dark[3]) ? QUAD : [1, 2, 3, 1, 3, 0]
    for (const i of order) {
      s.position.push(...corners[i])
      s.alpha.push(dark[i])
      s.aYear.push(...this.year)
    }
  }
  // The soft dark line where walls meet the ground.
  grounded(ring) {
    for (const [a, b] of sides(ring)) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l],
        at = (p, k) => {
          const [u, v] = [p[0] + n[0] * k, p[1] + n[1] * k]
          return [u, v, this.ground(u, v) + 0.04]
        }
      this.shadow([at(a, 0), at(b, 0), at(b, 2.4), at(a, 2.4)], [1, 1, 0, 0])
    }
  }
}
export const rect = (u0, u1, v0, v1) => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]
