// How a ride moves, and where parked ones stand. No three.js here, so Node can test it.
import { wrap } from '../engine/maths.js'

// Speeds are m/s. Running is 10.8 (pace.js), so every ride has to beat that on W alone, or there is no point getting on.
// easy is what W gives you, top is with Shift, fast is the most any hill gives you, crawl is what you keep on any hill, foot down.
// push and power limit how hard you can accelerate, and ramp is how soon your legs or the motor come in, per second.
// roll and drag slow you when you coast. tight is the smallest turning circle, grip is how hard you may corner, and quick is
// how soon the bars answer. throws is the speed at which riding into someone has you off as well.
//   bike     fastest on the flat, rolls far, climbs well with Shift
//   scooter  first off the line and turns on the spot, but the motor has one speed and drags when you let go
//   board    slowest to get going and wide in a turn, rolls furthest, and is the quickest thing down a hill
export const KINDS = {
  bike: {
    name: 'bike',
    easy: 12.4,
    top: 14.8,
    fast: 18,
    crawl: 3,
    push: 3.9,
    easyPower: 18,
    power: 30,
    ramp: 7,
    roll: 0.17,
    drag: 0.0046,
    brake: 9,
    tight: 1.8,
    grip: 8,
    quick: 7.5,
    rough: 0.62,
    throws: 13.2,
    wheel: 0.34,
    front: 0.78,
    back: 0.3,
    hop: 2.6,
    skids: true,
  },
  scooter: {
    name: 'e-scooter',
    easy: 12,
    top: 12,
    fast: 13.6,
    crawl: 3.2,
    push: 4.4,
    easyPower: 30,
    power: 30,
    ramp: 12,
    roll: 0.6,
    drag: 0.0105,
    brake: 8,
    tight: 1.4,
    grip: 7,
    quick: 9,
    rough: 0.5,
    throws: 13.2,
    wheel: 0.11,
    front: 0.52,
    back: 0.5,
    hop: 1.9,
    skids: true,
  },
  board: {
    name: 'longboard',
    easy: 11.8,
    top: 13,
    fast: 18,
    crawl: 2.4,
    push: 2.25,
    easyPower: 16.5,
    power: 24,
    ramp: 5,
    roll: 0.12,
    drag: 0.0036,
    brake: 6.8,
    tight: 2.2,
    grip: 6.4,
    quick: 5,
    rough: 0.36,
    throws: 12.6,
    wheel: 0.036,
    front: 0.36,
    back: 0.36,
    hop: 3.1,
    skids: false,
    kicks: true,
  },
}
// How loud the wind in your ears is at v m/s, before the volume all ride sounds share.
export const windLoud = v => 0.07 * Math.min(1, v / 12) ** 2
// How far round the pedals go for each metre, in radians. Legs keep a pace they like and the gears do the rest: about 60 turns
// a minute at 5 m/s, 85 at 12 and 90 flat out.
export const pedalling = v => 6.283185 / (2.4 + 0.5 * Math.max(0, v))
// How hard a longboarder's foot pushes at each point of a stroke, 1 on average: down at 0, off the ground by KICK, then riding.
export const KICK = 0.55
const shove = at => 0.35 + (at < KICK ? 0.65 * (2 / KICK) * Math.sin((Math.PI * at) / KICK) ** 2 : 0)
const G = 9.81,
  H = 1 / 120

// Fresh off the stand: standing still with a foot down.
export const newRide = (yaw = 0) => ({
  v: 0,
  yaw,
  rate: 0,
  lean: 0,
  foot: true,
  rest: false,
  skid: false,
  stroke: 0, // how far through a push you are, 0 with both feet on the board
  effort: 0,
  dx: 0,
  dz: 0,
  went: 0,
  drive: 0,
})

// One frame. input: { gas 0..1, brake 0..1, turn -1..1 (left is +), sprint, rough, slope (rise over run, straight ahead), air }.
// Cut into tiny steps, so a slow machine and a fast one ride the same.
export function ride(s, input, k, dt) {
  const n = Math.max(1, Math.ceil(dt / H - 1e-6)),
    h = dt / n
  s.dx = s.dz = s.went = s.drive = 0
  for (let i = 0; i < n; i++) tick(s, input, k, h)
  return s
}
function tick(s, input, k, h) {
  const { gas = 0, brake = 0, air = false } = input,
    was = s.v
  s.effort += (gas - s.effort) * (1 - Math.exp(-h * k.ramp))
  // A push that has begun is finished, even if you let go of the key.
  if (k.kicks && s.stroke && (brake || air)) s.stroke = 0
  if (!air) {
    roll(s, input, k, h)
    steer(s, input, k, h)
  }
  s.yaw += s.rate * h
  const mean = (was + s.v) / 2
  s.dx -= Math.sin(s.yaw) * mean * h
  s.dz -= Math.cos(s.yaw) * mean * h
  s.went += mean * h
  s.lean += (Math.atan((s.v * s.rate) / G) - s.lean) * (1 - Math.exp(-h * 14))
}
// Wheels on the ground: how fast it goes now.
function roll(s, input, k, h) {
  const { brake = 0 } = input
  if (brake && s.v <= 0 && (s.rest || s.v < 0)) {
    // Walk it backwards.
    s.v = Math.max(-0.9, s.v - 1.6 * h)
    s.foot = true
  } else if (s.v < 0) s.v = Math.min(0, s.v + 4 * h)
  else rollForward(s, input, k, h)
  if (!s.v) {
    s.skid = false
    if (!brake) s.rest = true
  } else if (s.v > 0) s.rest = false
}
function rollForward(s, input, k, h) {
  const { gas = 0, brake = 0, rough = false, slope = 0 } = input,
    was = s.v,
    pull = -G * Math.max(-0.3, Math.min(0.3, slope)),
    drag = k.roll + k.drag * s.v * s.v + (rough ? 0.9 : 0)
  if (gas) s.foot = false
  if (brake) s.skid = k.skids && (s.skid ? s.v > 1.2 : brake > 0.8 && s.v > 7.5)
  else s.skid = false
  const a = brake ? pull - drag - k.brake * brake : pedal(s, input, k, h, pull, drag)
  // Standing still, friction or a foot holds you until the hill is steeper than that.
  if (!(s.foot && !s.v) && (s.v > 0 || a > 0)) s.v = Math.max(0, Math.min(k.fast, s.v + a * h))
  if (!s.v && !gas && (was > 0 || brake)) s.foot = true
}
// How much you speed up when you are not braking. pull: from the hill. drag: from the air and the ground.
function pedal(s, { gas = 0, sprint = false, rough = false }, k, h, pull, drag) {
  // Half a thumb's push asks for a slower ride, not only a slower start.
  const limit = (sprint ? k.top : k.easy) * (rough ? k.rough : 1) * (0.4 + 0.6 * gas),
    kick = k.kicks && (gas || s.stroke) ? nextKick(s, limit, sprint, h) : 1
  if (!gas) return pull - drag
  const strength = s.effort * kick * Math.min(k.push, (sprint ? k.power : k.easyPower) / Math.max(0.5, s.v)),
    push = Math.max(0, Math.min(drag - pull + (limit - s.v) * 2.5, strength))
  s.drive = Math.max(s.drive, push)
  // Too steep to ride: you walk it up, and never stand there spinning.
  const walk = Math.min(k.push, (k.crawl * (0.4 + 0.6 * gas) - s.v) * 2.5) * s.effort
  return Math.max(push + (pull - drag), walk)
}
// A longboard goes in shoves, one foot at a time: quick ones to get going, slow ones to stay there.
function nextKick(s, limit, sprint, h) {
  const needs = Math.max(0, Math.min(1, (limit - s.v) / 2))
  if (s.stroke || s.v < limit - 0.02) s.stroke += h * (0.5 + 0.4 * needs + (sprint ? 0.2 : 0))
  if (s.stroke >= 1) s.stroke = 0
  return shove(s.stroke)
}
// Faster means wider turns. Nearly stopped, you shuffle it round with your feet.
function steer(s, { turn = 0 }, k, h) {
  const speed = Math.abs(s.v),
    most = Math.max(Math.min(speed / k.tight, k.grip / Math.max(speed, 0.1)), 1.15 * (1 - speed))
  s.rate += (turn * most * (s.skid ? 1.25 : 1) - s.rate) * (1 - Math.exp((-h * k.quick) / (1 + speed * 0.06)))
}

// You meant to move by (dx, dz) and moved by (gx, gz) instead. Which way were you pushed, and how hard did you hit?
export function bump(s, dx, dz, gx, gz) {
  const ox = gx - dx,
    oz = gz - dz,
    off = Math.hypot(ox, oz)
  if (off < 1e-3) return 0
  const nx = ox / off,
    nz = oz / off,
    into = Math.sin(s.yaw) * nx + Math.cos(s.yaw) * nz
  return Math.max(0, into * s.v)
}
// Scrape along what you hit: lose the speed that went into it and turn a little to run beside it.
export function scrape(s, dx, dz, gx, gz) {
  const off = Math.hypot(gx - dx, gz - dz)
  if (off < 1e-3 || s.v <= 0) return
  const nx = (gx - dx) / off,
    nz = (gz - dz) / off,
    fx = -Math.sin(s.yaw),
    fz = -Math.cos(s.yaw),
    into = -(fx * nx + fz * nz)
  if (into <= 0) return
  const tx = fx + nx * into,
    tz = fz + nz * into,
    along = Math.hypot(tx, tz)
  s.v *= Math.max(0, along - 0.08)
  if (along > 0.15) {
    const want = Math.atan2(-tx, -tz),
      d = wrap(want - s.yaw)
    s.yaw += d * 0.25
  }
}

/* ---------- Where parked ones stand ---------- */
// Whole-number hashing, so every browser agrees on every bike.
const hash = (x, z, salt = 0) => {
  let a =
    (Math.imul(Math.round(x * 10), 73856093) ^
      Math.imul(Math.round(z * 10), 19349663) ^
      Math.imul(salt + 1, 83492791)) >>>
    0
  a = Math.imul(a ^ (a >>> 15), 1 | a)
  a ^= a + Math.imul(a ^ (a >>> 7), 61 | a)
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296
}
// Bike frame colours. Plain dark ones are the most common, as on any real rack.
export const PAINTS = [
  0x15181b, 0x23262a, 0x8d9499, 0x1f4068, 0x7c1f22, 0x1d5a4c, 0xd8d3c4, 0x5c7f93, 0xb5651d, 0x46325c,
]
export const DECKS = [0xc98f4e, 0xa9643a, 0xd9b27a, 0x7c4a2c]

// The wall this spot is closest to, less than 6 m away, and how far along it that is.
function nearestWall(walls, x, z) {
  let wall = null,
    least = 6,
    t = 0
  for (const v of walls) {
    if (v.len <= 1.6) continue
    const k = Math.max(
        0,
        Math.min(1, ((x - v.a.x) * (v.b.x - v.a.x) + (z - v.a.y) * (v.b.y - v.a.y)) / (v.len * v.len)),
      ),
      d = Math.hypot(x - v.a.x - (v.b.x - v.a.x) * k, z - v.a.y - (v.b.y - v.a.y) * k)
    if (d >= least) continue
    least = d
    wall = v
    t = k * v.len
  }
  return wall && { wall, t }
}
// open(x, z) says if a spot is free of buildings, trees and posts. road(x, z) says if it is where cars drive.
// Doors are world.doors: [x, z, main, building id]. Each entry out is { id, kind, x, z, r, paint, basket, wall, lean }.
// x, z is halfway between its wheels. r is the way it faces, like yaw. lean is how far it tips to its left. wall means it leans upright against a wall that way.
export function layRides({
  racks = [],
  stops = [],
  doors = [],
  buildings = [],
  open = () => true,
  road = () => false,
}) {
  const out = [],
    cells = new Set()
  const put = (kind, x, z, r, extra = {}) => {
    const fx = -Math.sin(r),
      fz = -Math.cos(r),
      half = extra.wall ? 0.3 : 0.85
    for (const [a, b] of [
      [0, 0],
      [half, 0],
      [-half, 0],
      [0, 0.3],
      [0, -0.3],
    ])
      if (!open(x + fx * a - fz * b, z + fz * a + fx * b)) return false
    const c = `${Math.round(x / 0.55)},${Math.round(z / 0.55)}`
    if (cells.has(c)) return false
    cells.add(c)
    out.push({
      id: out.length,
      kind,
      x,
      z,
      r,
      paint: 0,
      basket: false,
      wall: false,
      lean: kind === 'board' ? 0 : 0.08,
      ...extra,
    })
    return true
  }
  for (const [x, z, r, n] of racks) {
    const busy = 0.22 + 0.6 * hash(x, z)
    for (let i = 0; i < n; i++) {
      if (hash(x, z, i + 10) > busy) continue
      const d = (i - (n - 1) / 2) * 0.75 + 0.15,
        a = hash(x, z, i + 50),
        p = hash(x, z, i + 90)
      // Beside its hoop, most facing one way, a few the other.
      const slide = (hash(x, z, i + 130) - 0.5) * 0.24
      put(
        'bike',
        x + Math.cos(r) * d + Math.sin(r) * slide,
        z - Math.sin(r) * d + Math.cos(r) * slide,
        r + (a < 0.3 ? Math.PI : 0) + (p - 0.5) * 0.09,
        {
          paint: PAINTS[Math.floor(p ** 1.35 * PAINTS.length)],
          basket: hash(x, z, i + 170) < 0.3,
          lean: a < 0.3 ? -0.05 : 0.05,
        },
      )
    }
  }
  // Shared scooters gather in short, not quite straight rows.
  const row = (x, z, tx, tz, r, n, seed) => {
    for (let i = 0; i < n; i++) {
      const d = i * 0.62,
        w = (hash(x, z, seed + i) - 0.5) * 0.3,
        px = x + tx * d,
        pz = z + tz * d
      if (!road(px, pz)) put('scooter', px, pz, r + w)
    }
  }
  stops.forEach(([x, z, r]) => {
    if (hash(x, z, 3) > 0.5) return
    const cx = Math.cos(r),
      cz = -Math.sin(r),
      bx = -Math.sin(r),
      bz = -Math.cos(r)
    row(x - cx * 1.4 + bx * 0.9, z - cz * 1.4 + bz * 0.9, -cx, -cz, r, 1 + Math.floor(hash(x, z, 4) * 3), 20)
  })
  const byId = new Map(buildings.map(b => [b.id, b]))
  const besideDoor = ([x, z, , id]) => {
    const b = byId.get(id),
      near = nearestWall(b.walls, x, z)
    if (!near) return
    const { wall: w, t } = near,
      tx = (w.b.x - w.a.x) / w.len,
      tz = (w.b.y - w.a.y) / w.len,
      lived = b.home || b.use === 'Housing' || /Residence|House|Commons/.test(b.name),
      side = hash(x, z, 5) < 0.5 ? -1 : 1
    const at = (along, off) => [w.a.x + tx * along + w.nx * off, w.a.y + tz * along + w.nz * off],
      face = Math.atan2(w.nx, w.nz)
    if (hash(x, z, 6) < (lived ? 0.3 : 0.24))
      row(...at(t + side * 5.1, 1.7), tx * side, tz * side, face, 1 + Math.floor(hash(x, z, 7) * 3.4), 40)
    if (hash(x, z, 8) >= (lived ? 0.3 : 0.16)) return
    // Boards lean on the wall.
    const boards = 1 + Math.floor(hash(x, z, 9) * 1.6)
    for (let i = 0; i < boards; i++) {
      const along = t - side * (1.75 + i * 0.42)
      if (along <= 0.3 || along >= w.len - 0.3) continue
      const paint = DECKS[Math.floor(hash(x, z, 60 + i) * DECKS.length)]
      put('board', ...at(along, 0.36), face, { wall: true, paint })
    }
  }
  for (const door of doors) {
    const [, , main, id] = door
    if (main && byId.get(id)?.area >= 250) besideDoor(door)
  }
  return out
}

/* ---------- Left where someone got off ---------- */
// The same for everyone, so it goes in a message: { kind, from, fall, x, z, yaw } as five numbers. from is one more than its
// place in what layRides gave, or 0 if it came from nowhere. fall: which side it lies on, -1 or 1, or 0 standing.
export const LEFT_MOST = 30 // for everyone together. One more, and the oldest goes back
const NAMES = Object.keys(KINDS)
export const packLeft = ({ kind, from, fall, x, z, yaw }) => [from, NAMES.indexOf(kind) + 3 * (fall + 1), x, z, yaw]
export function unpackLeft([from, code, x, z, yaw]) {
  if (![x, z, yaw].every(Number.isFinite) || !Number.isInteger(from) || from < 0) return null
  if (!Number.isInteger(code) || code < 0 || code > 8) return null
  return { kind: NAMES[code % 3], from, fall: Math.floor(code / 3) - 1, x, z, yaw }
}
