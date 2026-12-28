// A basketball hoop, for a ball: the board, the ring, the arm, the pole and the net, and what counts as a basket.
// No drawing here. Everyone works out a throw for themselves, so the same throw has to go in on every screen.
import { clamp } from '../engine/maths.js'

export const RIM = 3.05, // metres from the ground to the ring
  RING = 0.2286, // metres from its middle to the wire
  WIRE = 0.011,
  NET = 0.44, // how far the net hangs
  POLE = 2.3, // metres the pole stands behind the middle of the ring
  THICK = 0.1, // how thick the pole is
  ARM = 3.4, // how high the arm to the board is
  BOARD = { near: -0.38, far: -0.43, half: 0.9, low: 2.9, high: 3.95 } // metres from the middle of the ring
// Beside the E, facing it. There is no hoop there really: this one is ours.
export const BY_E = { x: 138.3, z: 373.6, turn: 0.5 + Math.PI }
const TINY = 0.02, // metres between the places looked at along the way, so nothing quick passes through
  STEP = 1 / 90

// x and z: under the middle of the ring. turn: which way it faces. y: the ground there.
export const hoopAt = (x, z, turn, y) => ({ x, z, y, turn, fx: Math.sin(turn), fz: Math.cos(turn) })

// From the world to the hoop: a is out from the board, s along it, y up from the ground.
function local(h, p) {
  const dx = p.x - h.x,
    dz = p.z - h.z
  return { a: dx * h.fx + dz * h.fz, s: dx * h.fz - dz * h.fx, y: p.y - h.y }
}
const world = (h, a, s) => [a * h.fx + s * h.fz, a * h.fz - s * h.fx]

function boxed(q, r, a0, a1, s0, s1, y0, y1) {
  const a = clamp(q.a, a0, a1),
    s = clamp(q.s, s0, s1),
    y = clamp(q.y, y0, y1),
    d = Math.hypot(q.a - a, q.s - s, q.y - y)
  if (d >= r) return null
  if (d > 1e-6) return { a: (q.a - a) / d, s: (q.s - s) / d, y: (q.y - y) / d, deep: r - d }
  // Its middle got inside: out through the nearer face.
  const front = q.a > (a0 + a1) / 2
  return { a: front ? 1 : -1, s: 0, y: 0, deep: r + (front ? a1 - q.a : q.a - a0) }
}
// The nearest hard thing a ball at q touches: which way out, how far, and what it was.
function touch(q, r) {
  let best = null
  const keep = (hit, part) => {
    if (hit && !(best && best.deep >= hit.deep)) best = { ...hit, part }
  }
  keep(boxed(q, r, BOARD.far, BOARD.near, -BOARD.half, BOARD.half, BOARD.low, BOARD.high), 'board')
  // The plate that holds the ring, the arm, and the pole.
  keep(boxed(q, r, BOARD.near, -RING, -0.07, 0.07, RIM - 0.05, RIM - WIRE), 'ring')
  keep(boxed(q, r, -POLE, BOARD.far, -0.04, 0.04, ARM - 0.05, ARM + 0.05), 'pole')
  const pole = Math.hypot(q.a + POLE, q.s)
  if (q.y < ARM + 0.1 && pole < THICK + r)
    keep({ a: (q.a + POLE) / (pole || 1), s: q.s / (pole || 1), y: 0, deep: THICK + r - pole }, 'pole')
  const flat = Math.hypot(q.a, q.s) || 1e-6,
    out = flat - RING,
    up = q.y - RIM,
    d = Math.hypot(out, up)
  if (d < r + WIRE && d > 1e-6)
    keep({ a: ((q.a / flat) * out) / d, s: ((q.s / flat) * out) / d, y: up / d, deep: r + WIRE - d }, 'ring')
  return best
}
// How much speed a ball keeps off each, and how much what it rubs along slows it.
const LIVELY = { board: [0.92, 0.97], ring: [0.78, 0.985], pole: [0.7, 0.95] }

// Moves p out of the hoop, like block in items-logic.js: p is a Flight, with where it was a step ago in ox, oy and oz.
// Gives [nx, ny, nz, how much speed it keeps, how much it slides], or null.
export function bounce(h, p, r) {
  const { x, y, z } = p
  if (Math.abs(x - h.x) > 3.5 || Math.abs(z - h.z) > 3.5 || y - h.y > BOARD.high + 1) return null
  const ox = p.ox ?? x,
    oy = p.oy ?? y,
    oz = p.oz ?? z,
    n = Math.max(1, Math.ceil(Math.hypot(x - ox, y - oy, z - oz) / TINY))
  for (let i = 1; i <= n; i++) {
    const k = i / n,
      at = { x: ox + (x - ox) * k, y: oy + (y - oy) * k, z: oz + (z - oz) * k }
    let hit = touch(local(h, at), r)
    if (!hit) continue
    const { part } = hit,
      sum = [0, 0, 0]
    // Between the ring and the board it can touch both at once.
    for (let more = 0; hit && more < 4; more++) {
      const [nx, nz] = world(h, hit.a, hit.s)
      at.x += nx * (hit.deep + 1e-4)
      at.y += hit.y * (hit.deep + 1e-4)
      at.z += nz * (hit.deep + 1e-4)
      sum[0] += nx
      sum[1] += hit.y
      sum[2] += nz
      hit = touch(local(h, at), r)
    }
    const long = Math.hypot(...sum) || 1
    p.x = at.x
    p.y = at.y
    p.z = at.z
    p.hoop = part
    // Nothing balances up there for long: it rolls off the front, or off the side of the arm.
    if (sum[1] / long > 0.3 && Math.hypot(p.vx, p.vy, p.vz) < 0.9)
      [p.vx, p.vz] = part === 'pole' ? world(h, 0, local(h, at).s < 0 ? -0.75 : 0.75) : world(h, 0.75, 0)
    const [lively, slides] = LIVELY[part]
    return [...sum.map(v => v / long), p.kind.bounce * lively, slides]
  }
  return null
}

// Ask after every step of a flight. 'basket' once, as it drops through the ring from above. 'net' when it brushes the net.
export function follow(h, f) {
  const r = f.kind.r,
    y = f.y - h.y,
    was = f.oy - h.y,
    dx = f.x - h.x,
    dz = f.z - h.z,
    flat = Math.hypot(dx, dz)
  if (f.inNet === h && y < RIM - NET - r) f.inNet = null
  if (flat > 1.2 || y > RIM + 2 || y < RIM - NET - 0.6) {
    if (f.rose === h) f.rose = null
    return ''
  }
  if (was < RIM && y >= RIM && flat < RING) f.rose = h // up through it, which is no basket
  if (f.rose === h && flat > RING + 0.05) f.rose = null
  if (was >= RIM && y < RIM && flat < RING && f.rose !== h) f.inNet = h
  const k = (RIM - y) / NET
  if (k <= 0 || k > 1.15) return ''
  if (f.inNet === h) {
    // The net closes round it: it falls straighter, and not too fast.
    f.vx += (-dx * 90 - f.vx * 11) * STEP
    f.vz += (-dz * 90 - f.vz * 11) * STEP
    if (f.vy < -2.8) f.vy += (-2.8 - f.vy) * 9 * STEP
    if (f.scored === h || y > RIM - r * 0.8) return ''
    f.scored = h
    return 'basket'
  }
  // From outside or below the strings only give.
  if (flat > RING * 0.85 + r) return ''
  f.vx *= 0.975
  f.vy *= 0.985
  f.vz *= 0.975
  return Math.hypot(f.vx, f.vy, f.vz) > 0.8 ? 'net' : ''
}

// Shooting. Looking at a hoop and throwing sends the ball up in an arc, as a shot goes, and how long you held says how far:
// half of the meter is about right from anywhere. Hold nearly all of it to throw straight instead. The ball leaves from
// beside your eyes, so it is turned back towards the middle of the ring.
// from: { x, y, z }. v: [x, y, z] in m/s, as thrown. power: 0 to 1. pitch: how far up you look. Gives the speed to use.
const HALF = 0.5,
  STRAIGHT = 0.86
function target(hoops, from, vx, vz) {
  let best = null
  for (const h of hoops) {
    const dx = h.x - from.x,
      dz = h.z - from.z,
      d = Math.hypot(dx, dz)
    if (d < 0.8 || d > 16) continue
    const off = Math.atan2(vx * dz - vz * dx, vx * dx + vz * dz)
    if (Math.abs(off) * d > 0.9 || Math.abs(off) > 0.4 || (best && best.d < d)) continue
    const up = h.y + RIM - from.y
    best = { d, up, high: Math.atan2(up, d), way: Math.atan2(dx, dz) + off * 0.12 }
  }
  return best
}
// Is this a shot, for someone standing at pos, looking this way?
export function shot(hoops, pos, yaw, pitch) {
  const t = target(hoops, { x: pos.x, y: pos.y + 1.5, z: pos.z }, -Math.sin(yaw), -Math.cos(yaw))
  return !!t && Math.abs(pitch - t.high) < 0.5
}
export function aim(hoops, from, v, power, pitch) {
  const fast = Math.hypot(v[0], v[2]),
    best = fast < 1.5 ? null : target(hoops, from, v[0], v[2])
  if (!best) return v
  const { d, up, high, way } = best
  let flat = fast,
    rise = v[1]
  if (power < STRAIGHT && Math.abs(pitch - high) < 0.5) {
    const angle = Math.max(0.86 + high / 2, Math.atan2(rise, fast)),
      off = power - HALF,
      scale = 1.003 + (Math.abs(off) < 0.06 ? off * 0.15 : (off - Math.sign(off) * 0.05) * 0.5)
    // The air slows it a little on the way, so it is thrown as if to somewhere a little further.
    let far = d,
      speed = 0
    for (let i = 0; i < 3; i++) {
      speed = Math.sqrt((9.8 * far * far) / (2 * Math.cos(angle) ** 2 * Math.max(0.2, far * Math.tan(angle) - up)))
      const t = far / (speed * Math.cos(angle))
      far = (d * 0.1 * t) / (1 - Math.exp(-0.1 * t))
    }
    flat = speed * Math.cos(angle) * scale
    rise = speed * Math.sin(angle) * scale
  }
  return [Math.sin(way) * flat, rise, Math.cos(way) * flat]
}
