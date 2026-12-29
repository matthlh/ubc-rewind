// Buildings you can walk into: where the floor is, what stops you and where you can sit. inside-data.js has the tables.
// No drawing here, so tests can run it.
import { INSIDES } from './inside-data.js'
import { within } from '../engine/maths.js'

const TALL = 1.7, // how much of you there is to bump into something above you
  STEP = 0.35, // how far above your feet a floor can be and still be the one you are on
  DOOR = 2.25 // how high a doorway is
const RAMP = 1.5, // metres of paving outside a door that climb from the ground to the floor
  EDGE = 0.45 // and how much of it slopes at the sides
const smooth = t => {
  const k = Math.max(0, Math.min(1, t))
  return k * k * (3 - 2 * k)
}

// How big each piece of furniture is: half its width and half its depth, how high its top is, and how high you sit on it.
// solid is how it stops you, as circles: [across, along, radius]. A top is something you can jump up onto.
const row = (half, r) => {
  const n = Math.ceil(half / r)
  return Array.from({ length: n + 1 }, (_, i) => [-half + r + ((half - r) * 2 * i) / n, 0, r])
}
export const PIECES = {
  'long table': { wide: 1.6, deep: 0.5, top: 0.74, solid: long => row(long / 2, 0.4) },
  'round table': { wide: 0.55, deep: 0.55, top: 0.74, solid: () => [[0, 0, 0.42]] },
  desk: { wide: 0.44, deep: 0.3, top: 0.74, solid: () => row(0.44, 0.26) },
  'wide table': { wide: 0.75, deep: 0.75, top: 0.74, solid: () => [[0, 0, 0.6]] },
  'low table': { wide: 0.75, deep: 0.38, top: 0.42, solid: long => row(long / 2, 0.32) },
  bar: { wide: 2.6, deep: 0.3, top: 1.08, solid: long => row(long / 2, 0.28) },
  kitchen: { wide: 2.6, deep: 0.3, top: 0.92, solid: long => row(long / 2, 0.28) },
  bin: { wide: 0.23, deep: 0.23, top: 0.95, solid: () => [[0, 0, 0.23]] },
  'wheeled bins': { wide: 0.55, deep: 0.28, top: 1, solid: () => row(0.55, 0.26) },
  'low screen': { wide: 0.6, deep: 0.16, top: 1.05, solid: () => row(0.6, 0.16) },
  chair: { wide: 0.3, deep: 0.3, seat: 0.47 },
  stool: { wide: 0.22, deep: 0.22, seat: 0.76 },
  'plum chair': { wide: 0.27, deep: 0.27, seat: 0.46 },
  'navy chair': { wide: 0.27, deep: 0.27, seat: 0.46 },
  armchair: { wide: 0.42, deep: 0.42, seat: 0.43 },
  'black armchair': { wide: 0.42, deep: 0.42, seat: 0.43 },
  sofa: { wide: 0.85, deep: 0.42, seat: 0.43, top: 0.43, solid: long => row(long / 2, 0.3), room: 0.62 },
  'striped bench': { wide: 0.5, deep: 0.28, seat: 0.46, top: 0.46, solid: () => row(0.5, 0.24) },
}

export class Indoors {
  constructor(table) {
    this.table = table
    const [ex, ez] = table.east,
      l = Math.hypot(ex, ez)
    this.ex = ex / l
    this.ez = ez / l
    this.y = table.floor
    // How far a body's yaw is off when it faces the plan's north.
    this.turn = Math.atan2(-this.ez, this.ex)
    this.rooms = Object.entries(table.rooms).map(([id, r]) => ({ id, ...r }))
    this.floors = [...new Set(this.rooms.map(r => r.base ?? 0))]
    this.gaps = table.doors.map(d => d.gap)
    this.exits = table.doors.filter(d => d.out)
    this.solids = table.walls.flatMap(([x0, x1, z0, z1, look, low = 0, high = Infinity]) =>
      cutOut([x0, x1, z0, z1], low ? [] : this.gaps).map(r => ({ r, look, low, high })),
    )
    // What is left of a wall over a door. You never reach it, but a ball does.
    this.lintels = table.doors.flatMap(({ gap, head = DOOR }) =>
      table.walls
        .filter(([, , , , , low]) => !low)
        .map(([x0, x1, z0, z1, , , high = Infinity]) => ({ r: overlap(gap, [x0, x1, z0, z1]), low: head, high }))
        .filter(({ r }) => r),
    )
    this.reach = grow(bounds(table.outline), RAMP + 0.1)
    this.walls = this.solids.flatMap(({ r, low }) => (low ? [] : this.sides(r)))
    // Short sides first, so that the end of a wall turns you aside before its face throws you back.
    this.walls.sort((p, q) => p.len - q.len)
    this.box = this.spread(this.reach)
    this.furniture = table.furniture.map(([kind, x, z, deg, size, base = 0]) => {
      const at = this.out(x, z)
      return { kind, x: at[0], z: at[1], px: x, pz: z, turn: (deg * Math.PI) / 180 + this.turn, deg, size, base }
    })
    this.seats = this.furniture
      .filter(f => PIECES[f.kind]?.seat)
      .flatMap(f => {
        const { seat, room } = PIECES[f.kind],
          n = room ? Math.max(1, Math.round((f.size - 0.3) / room)) : 1
        return Array.from({ length: n }, (_, i) => {
          const along = (i - (n - 1) / 2) * (room ?? 0)
          return {
            x: f.x + along * Math.cos(f.turn),
            z: f.z - along * Math.sin(f.turn),
            ...{ turn: f.turn, high: seat, base: f.base },
          }
        })
      })
    // Furniture upstairs. What stands on the ground floor is in the way of everyone, see furnish. This is not.
    this.stands = this.furniture
      .filter(f => f.base && PIECES[f.kind]?.solid)
      .flatMap(f =>
        round(f).map(([x, z, r]) => ({ at: this.plan(x, z), r, low: f.base, high: f.base + PIECES[f.kind].top })),
      )
  }
  // From the plan to the campus and back.
  out(x, z) {
    const [ax, az] = this.table.at
    return [ax + x * this.ex - z * this.ez, az + x * this.ez + z * this.ex]
  }
  plan(wx, wz) {
    const dx = wx - this.table.at[0],
      dz = wz - this.table.at[1]
    return [dx * this.ex + dz * this.ez, dz * this.ex - dx * this.ez]
  }
  way(x, z) {
    return [x * this.ex - z * this.ez, x * this.ez + z * this.ex]
  }
  spread([x0, x1, z0, z1]) {
    const all = [this.out(x0, z0), this.out(x1, z0), this.out(x1, z1), this.out(x0, z1)],
      xs = all.map(p => p[0]),
      zs = all.map(p => p[1])
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  }
  // The four sides of a solid block as walls like the ones in campus.js, without those buried in the next block.
  sides([x0, x1, z0, z1]) {
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2
    return [
      [x0, z0, x1, z0, 0, -1, mx, z0 - 0.03],
      [x1, z1, x0, z1, 0, 1, mx, z1 + 0.03],
      [x1, z0, x1, z1, 1, 0, x1 + 0.03, mz],
      [x0, z1, x0, z0, -1, 0, x0 - 0.03, mz],
    ]
      .filter(([ax, az, bx, bz, nx, nz]) => {
        const buried = t => this.solid(ax + (bx - ax) * t + nx * 0.03, az + (bz - az) * t + nz * 0.03, [x0, x1, z0, z1])
        return !(buried(0.02) && buried(0.5) && buried(0.98))
      })
      .map(([ax, az, bx, bz, nx, nz]) => {
        const [p, q, r, s] = [...this.out(ax, az), ...this.out(bx, bz)],
          [wx, wz] = this.way(nx, nz),
          flip = (r - p) * wz - (s - q) * wx < 0,
          a = { x: p, y: q },
          b = { x: r, y: s }
        return {
          a: flip ? b : a,
          b: flip ? a : b,
          len: Math.hypot(bx - ax, bz - az),
          nx: wx,
          nz: wz,
          // Your own steps go by whole blocks, which is steadier in a doorway. See push.
          block: true,
        }
      })
  }
  // Is this spot in a wall, for someone whose feet are h over the ground floor?
  solid(x, z, but, h = 0) {
    for (const { r, low, high } of this.solids)
      if (h >= low && h < high && !(but && r.every((v, i) => v === but[i])) && within(r, x, z)) return true
    return false
  }
  // How far y, a height on the campus, is over the ground floor. Leave it out and you mean the ground floor.
  over(y) {
    return y === undefined ? 0 : Math.max(0, y - this.y)
  }
  near(wx, wz) {
    const [x0, x1, z0, z1] = this.box
    return wx > x0 && wx < x1 && wz > z0 && wz < z1
  }
  // Which room a spot in the plan is in, or null. A doorway counts as the room it is cut from.
  // h is how high over the ground floor you mean.
  room(x, z, h = 0) {
    let best = null
    for (const r of this.rooms)
      if ((r.base ?? 0) <= h + STEP && (r.base ?? 0) >= (best?.base ?? 0) && r.parts.some(p => within(p, x, z)))
        best = r
    return best
  }
  // Somewhere indoors you can be, at this height. With no height, on any floor.
  open(wx, wz, y) {
    if (!this.near(wx, wz)) return false
    const [x, z] = this.plan(wx, wz),
      free = h => (this.room(x, z, h) !== null || this.gaps.some(g => within(g, x, z))) && !this.solid(x, z, null, h)
    return y === undefined ? this.floors.some(h => free(h)) : free(this.over(y))
  }
  // Is this under the building's own floor, and not out on the grass?
  covers(x, z) {
    return this.table.outline.some(r => within(r, x, z))
  }
  // Inside a wall, or behind one where nobody can go.
  shut(wx, wz) {
    return this.covers(...this.plan(wx, wz)) && !this.open(wx, wz)
  }
  // How high the stairs or the floor upstairs are here, for you to stand on, or -Infinity.
  perch(wx, wz) {
    if (!this.near(wx, wz)) return -Infinity
    const [x, z] = this.plan(wx, wz),
      { stairs } = this.table
    if (stairs && within([stairs.to, stairs.from, ...stairs.side], x, z))
      return this.y + (stairs.rise * (stairs.from - x)) / (stairs.from - stairs.to)
    const up = this.rooms.find(r => r.base && r.parts.some(p => within(p, x, z)))
    return up ? this.y + up.base : -Infinity
  }
  // The floor, or the ramp up to a door. ground is how high the land is here. y is for something already up there, such as a
  // ball. Without it this is the ground floor.
  floorAt(wx, wz, ground, y) {
    if (!this.near(wx, wz)) return ground
    const [x, z] = this.plan(wx, wz)
    if (this.covers(x, z)) {
      const up = y > this.y ? this.perch(wx, wz) : -Infinity
      return up > this.y && y > up - STEP ? up : this.y
    }
    let k = 0
    for (const e of this.exits) {
      const [x0, x1, z0, z1] = e.gap,
        far = x - x1
      if (far < 0 || far > RAMP) continue
      const aside = Math.max(z0 - z, z - z1, 0)
      k = Math.max(k, smooth((RAMP - far) / (RAMP - 0.3)) * smooth(1 - aside / EDGE))
    }
    return ground + (this.y - ground) * k
  }
  // How high the ceiling is, or Infinity outdoors.
  lid(wx, wz, y) {
    if (!this.near(wx, wz)) return Infinity
    const [x, z] = this.plan(wx, wz),
      h = this.over(y),
      door = this.table.doors.find(d => within(d.gap, x, z))
    if (door && h < 3) return this.y + (door.head ?? DOOR)
    const room = this.room(x, z, h)
    return room ? this.y + room.high : Infinity
  }
  // How high a camera may go, with some room under the ceiling. y is where your feet are.
  headroom(wx, wz, y) {
    const lid = this.lid(wx, wz, y)
    return (lid < Infinity ? lid : this.y + this.over(y) + 2.8) - 0.2
  }
  // Trees that stand so near that their leaves would come through a wall take a step back.
  clear(trees) {
    for (const tree of trees) {
      const [x, z] = this.plan(tree[0], tree[1]),
        room = Math.min(3.5, tree[2] * 0.45)
      if (!within(grow(this.reach, room), x, z)) continue
      const spots = this.table.outline.map(([x0, x1, z0, z1]) => [
          Math.min(x1, Math.max(x0, x)),
          Math.min(z1, Math.max(z0, z)),
        ]),
        away = ([p, q]) => Math.hypot(x - p, z - q),
        [p, q] = spots.reduce((a, b) => (away(b) < away(a) ? b : a)),
        far = away([p, q])
      if (far && far < room) [tree[0], tree[1]] = this.out(p + ((x - p) * room) / far, q + ((z - q) * room) / far)
    }
  }
  // The outlines the ground is cut away under, as corners on the campus.
  holes() {
    const ramp = this.exits.map(({ gap: [, x1, z0, z1] }) => [x1 - 0.1, x1 + RAMP, z0 - EDGE, z1 + EDGE])
    return [...this.table.outline, ...ramp].map(([x0, x1, z0, z1]) => [
      this.out(x0, z0),
      this.out(x1, z0),
      this.out(x1, z1),
      this.out(x0, z1),
    ])
  }
  // The ways in, like the doors buildCampus finds for the other buildings.
  doors() {
    const [nx, nz] = this.way(1, 0),
      facing = (x, z0, z1) => {
        const [a, b] = [this.out(x, z1), this.out(x, z0)].map(([x, y]) => ({ x, y }))
        return { a, b, len: z1 - z0, nx, nz }
      }
    return this.exits.map(({ gap: [, x1, z0, z1], main }) => {
      const [x, z] = this.out(x1, (z0 + z1) / 2),
        whole = this.table.outline[0]
      return {
        ...{ x, z, nx, nz, y: this.y, main: Boolean(main) },
        wall: main ? facing(x1, z0, z1) : facing(x1, 0, whole[3]),
      }
    })
  }
  // Where the building's name hangs, in the same form.
  nameplate() {
    const { x, z, from, to } = this.table.name,
      [nx, nz] = this.way(1, 0),
      [a, b] = [this.out(x, to), this.out(x, from)].map(([x, y]) => ({ x, y })),
      [wx, wz] = this.out(x, z)
    return { x: wx, z: wz, nx, nz, y: this.y, main: true, wall: { a, b, len: to - from, nx, nz } }
  }
  // Move someone out of the walls. True if it had to.
  push(pos, radius) {
    if (!this.near(pos.x, pos.z)) return false
    let [x, z] = this.plan(pos.x, pos.z),
      moved = false
    // A limb or a ball is only where it is. Someone standing reaches from a step up to the top of their head.
    const h = this.over(pos.y),
      [foot, head] = 'ox' in pos ? [h, h] : [h + 0.3, h + TALL],
      inWay = this.solids.filter(s => s.low < head && (s.high > foot || (s.look === 'rail' && s.low <= h + 0.01)))
    for (let pass = 0; pass < 3; pass++) {
      let clear = true
      for (const {
        r: [x0, x1, z0, z1],
      } of inWay) {
        const cx = Math.max(x0, Math.min(x1, x)),
          cz = Math.max(z0, Math.min(z1, z)),
          dx = x - cx,
          dz = z - cz,
          d = Math.hypot(dx, dz)
        if (d >= radius) continue
        clear = false
        if (d > 1e-6) {
          x = cx + (dx / d) * radius
          z = cz + (dz / d) * radius
          continue
        }
        // In the block itself: out by the shortest way.
        const ways = [x - x0, x1 - x, z - z0, z1 - z],
          i = ways.indexOf(Math.min(...ways))
        if (i === 0) x = x0 - radius
        else if (i === 1) x = x1 + radius
        else if (i === 2) z = z0 - radius
        else z = z1 + radius
      }
      for (const s of this.stands) {
        const dx = x - s.at[0],
          dz = z - s.at[1],
          d = Math.hypot(dx, dz) || 0.001,
          far = s.r + radius * 0.6
        if (d >= far || s.low >= head || s.high <= foot) continue
        clear = false
        x = s.at[0] + (dx / d) * far
        z = s.at[1] + (dz / d) * far
      }
      if (clear) break
      moved = true
    }
    if (moved) [pos.x, pos.z] = this.out(x, z)
    return moved
  }
  // Stops something small and quick, such as a ball, where it meets a wall on its way from (ox, oz). Walls are thinner than a
  // ball flies in a step, so only looking where it ends up would let it through. Gives the way the wall faces, or null.
  stop(p, radius) {
    if (!this.near(p.x, p.z)) return null
    const from = this.plan(p.ox ?? p.x, p.oz ?? p.z),
      to = this.plan(p.x, p.z),
      h = this.over(p.y)
    let first = 1,
      face = null
    for (const { r, look, low, high } of [...this.solids, ...this.lintels]) {
      // A ball goes over the railing. Someone falling about does not.
      if (h < low - radius || (h > high + radius && !(p.body && look === 'rail'))) continue
      const m = met([r[0] - radius, r[1] + radius, r[2] - radius, r[3] + radius], from, to)
      if (!m || m.t >= first) continue
      first = m.t
      face = m.face
    }
    if (!face) return null
    const at = [0, 1].map(i => from[i] + (to[i] - from[i]) * first + face[i] * 0.001)
    ;[p.x, p.z] = this.out(...at)
    const [nx, nz] = this.way(...face)
    return [nx, 0, nz]
  }
  // How far you can see from here before something solid, up to most. Posts and railings can be looked past. y is where your
  // feet are.
  sight(wx, wz, dx, dz, most, y) {
    const [x, z] = this.plan(wx, wz),
      vx = dx * this.ex + dz * this.ez,
      vz = dz * this.ex - dx * this.ez
    const h = this.over(y)
    let best = most
    for (const { r, look, low, high } of this.solids) {
      if (look === 'post' || look === 'rail' || low > h + 1.9 || high < h + 0.6) continue
      const t = hit(r, x, z, vx, vz)
      if (t < best) best = t
    }
    return best
  }
  // The nearest free seat you could reach, or null. taken(x, z) says if someone is there.
  seat(wx, wz, reach, taken = () => false, y) {
    const h = this.over(y)
    let best = null,
      far = reach
    for (const s of this.seats) {
      const d = Math.hypot(s.x - wx, s.z - wz)
      if (d < far && Math.abs(s.base - h) < 0.6 && !taken(s.x, s.z)) {
        far = d
        best = s
      }
    }
    return best && { ...best, d: far }
  }
  // How high someone sitting at this spot sits. 0 is on the floor.
  seatAt(wx, wz, y) {
    if (!this.near(wx, wz)) return 0
    const h = this.over(y)
    return this.seats.find(s => Math.abs(s.base - h) < 0.6 && Math.hypot(s.x - wx, s.z - wz) < 0.3)?.high ?? 0
  }
}

// Where a straight move from a to b goes into a block, as a share of the way, and which side it hits. Null if it misses, or
// if it began inside.
export function met([x0, x1, z0, z1], a, b) {
  let near = -Infinity,
    far = 1,
    face = null
  for (const [i, low, high] of [
    [0, x0, x1],
    [1, z0, z1],
  ]) {
    const go = b[i] - a[i]
    if (Math.abs(go) < 1e-9) {
      if (a[i] <= low || a[i] >= high) return null
      continue
    }
    const into = ((go > 0 ? low : high) - a[i]) / go
    if (into > near) {
      near = into
      face = i ? [0, -Math.sign(go)] : [-Math.sign(go), 0]
    }
    far = Math.min(far, ((go > 0 ? high : low) - a[i]) / go)
  }
  return near >= 0 && near < far ? { t: near, face } : null
}
// Where a line from (x, z) going (vx, vz) meets a block, in lengths of (vx, vz).
export function hit([x0, x1, z0, z1], x, z, vx, vz) {
  let near = 0,
    far = Infinity
  for (const [a, b, p, v] of [
    [x0, x1, x, vx],
    [z0, z1, z, vz],
  ]) {
    if (Math.abs(v) < 1e-9) {
      if (p < a || p > b) return Infinity
      continue
    }
    const s = (a - p) / v,
      t = (b - p) / v
    near = Math.max(near, Math.min(s, t))
    far = Math.min(far, Math.max(s, t))
  }
  return near <= far ? near : Infinity
}
const overlap = ([a, b, c, d], [e, f, g, h]) => {
  const r = [Math.max(a, e), Math.min(b, f), Math.max(c, g), Math.min(d, h)]
  return r[1] - r[0] > 0.01 && r[3] - r[2] > 0.01 ? r : null
}
// The circles a piece of furniture stops you with, on the campus.
const round = f => {
  const p = PIECES[f.kind],
    cos = Math.cos(f.turn),
    sin = Math.sin(f.turn)
  return p.solid(f.size ?? p.wide * 2).map(([a, c, r]) => [f.x + a * cos + c * sin, f.z - a * sin + c * cos, r])
}
const bounds = list => [
  Math.min(...list.map(r => r[0])),
  Math.max(...list.map(r => r[1])),
  Math.min(...list.map(r => r[2])),
  Math.max(...list.map(r => r[3])),
]
const grow = ([x0, x1, z0, z1], by) => [x0 - by, x1 + by, z0 - by, z1 + by]
// What is left of a rectangle with others cut out of it, as rectangles.
export function cutOut(rect, holes) {
  let left = [rect]
  for (const [a, b, c, d] of holes)
    left = left.flatMap(r => {
      const [x0, x1, z0, z1] = r,
        [i, j, k, l] = [Math.max(a, x0), Math.min(b, x1), Math.max(c, z0), Math.min(d, z1)]
      if (j - i < 0.01 || l - k < 0.01) return [r]
      return [
        [x0, i, z0, z1],
        [j, x1, z0, z1],
        [i, j, z0, k],
        [i, j, l, z1],
      ].filter(([p, q, s, t]) => q - p > 0.01 && t - s > 0.01)
    })
  return left
}

// Cuts the ground away under a floor. position, normal and index are the ground's triangles, and holes are lists of corners.
export function cutGround({ position, normal, index }, holes) {
  if (!holes.length) return { position, normal, index }
  const xs = holes.flat().map(p => p[0]),
    zs = holes.flat().map(p => p[1]),
    [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
    keep = [],
    more = [],
    extra = index.length / 3
  let gone = 0
  let cut = []
  for (let t = 0; t < extra; t++) {
    const p = [0, 1, 2].map(k => index[t * 3 + k] * 3),
      x = p.map(i => position[i]),
      z = p.map(i => position[i + 2])
    if (Math.max(...x) < x0 || Math.min(...x) > x1 || Math.max(...z) < z0 || Math.min(...z) > z1) continue
    cut.push(p.map(i => [...position.slice(i, i + 3), ...normal.slice(i, i + 3)]))
    keep.push(t)
    gone++
  }
  for (const hole of holes) cut = cut.flatMap(tri => outside(tri, hole))
  const points = position.length / 3
  cut.forEach(tri => more.push(...tri))
  const p = new Float32Array(position.length + more.length * 3),
    n = new Float32Array(p.length),
    out = new Uint32Array(index.length - gone * 3 + more.length)
  p.set(position)
  n.set(normal)
  more.forEach((v, i) => {
    p.set(v.slice(0, 3), (points + i) * 3)
    n.set(v.slice(3), (points + i) * 3)
  })
  const drop = new Set(keep)
  let k = 0
  for (let t = 0; t < extra; t++) if (!drop.has(t)) for (let c = 0; c < 3; c++) out[k++] = index[t * 3 + c]
  for (let i = 0; i < more.length; i++) out[k++] = points + i
  return { position: p, normal: n, index: out }
}
// A triangle without the part inside a shape with corners all bending the same way, as triangles.
function outside(tri, hole) {
  const mid = hole.reduce(([x, z], p) => [x + p[0] / hole.length, z + p[1] / hole.length], [0, 0]),
    out = []
  // It may only be close by. Then leave it whole.
  let rest = tri
  const sides = hole.map((a, i) => {
      const b = hole[(i + 1) % hole.length],
        nx = b[1] - a[1],
        nz = a[0] - b[0],
        way = Math.sign((mid[0] - a[0]) * nx + (mid[1] - a[1]) * nz)
      return v => ((v[0] - a[0]) * nx + (v[2] - a[1]) * nz) * way
    }),
    fans = []
  for (const side of sides) {
    const [inner, outer] = split(rest, side)
    if (outer.length > 2) fans.push(outer)
    rest = inner
    if (rest.length < 3) return [tri]
  }
  for (const f of fans) for (let i = 1; i + 1 < f.length; i++) out.push([f[0], f[i], f[i + 1]])
  return out.filter(([a, b, c]) => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) > 1e-5)
}
function split(poly, side) {
  const inner = [],
    outer = []
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length],
      p = side(a),
      q = side(b)
    if (p >= 0) inner.push(a)
    if (p <= 0) outer.push(a)
    if ((p > 0 && q < 0) || (p < 0 && q > 0)) {
      const m = a.map((v, k) => v + ((b[k] - v) * p) / (p - q))
      inner.push(m)
      outer.push(m)
    }
  })
  return [inner, outer]
}

export const indoors = id => (INSIDES[id] ? new Indoors(INSIDES[id]) : null)
// The floors go into the land, so that whoever asks how high the ground is gets the floor: you, balls, friends, everyone.
export function layFloors(land, buildings) {
  land.floors = buildings.flatMap(b => b.indoors ?? [])
}
// Puts the furniture you bump into, and can climb on, in the way.
export function furnish(walls, b) {
  const { furniture, y, table } = b.indoors
  // The doors that stand open outside.
  for (const { hinge, leaf, out } of table.doors)
    if (out)
      for (const k of [0.35, 0.65, 0.95])
        walls.block(...b.indoors.out(hinge[0] + (leaf[0] - hinge[0]) * k, hinge[1] + (leaf[1] - hinge[1]) * k), 0.05)
  for (const f of furniture) {
    const p = PIECES[f.kind]
    if (!p?.solid || f.base) continue
    for (const [x, z, r] of round(f)) walls.block(x, z, r, y + p.top)
    walls.tops.add({ x: f.x, z: f.z, turn: f.turn, wide: (f.size ?? p.wide * 2) / 2, long: p.deep, high: p.top })
  }
}
