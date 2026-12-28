// The rules for drawing on campus. The walk and the server both use these, so nobody can get round them.
import { clamp, wrap } from '../engine/maths.js'
import { quiet } from '../art/quiet.js'

export const INKS = ['#d6322b', '#1f5fbf', '#1c2023', '#2f8f4e', '#e2761b', '#8a49b0']
export const LASTS = 240 // seconds until a line is gone
export const REACH = 5 // metres from you to where you draw
export const FULL = 40 // metres of line in a full marker
export const REFILL = 0.2 // metres it gets back every second
export const MOST = 900 // pieces kept for one group. The oldest go first
const GROUND = 9,
  UNIT = 0.005, // metres, the finest step a piece is stored in
  HALF = 499 // steps either way

/* ---------- One piece of a line, as six numbers ---------- */
// [ink and which way the wall faces, x, y, z, second point, third point]. The last two are measured along the surface from
// the first: across and up on a wall, x and z on the ground.
const two = ([u, v]) => {
  const a = clamp(Math.round(u / UNIT), -HALF, HALF) + HALF,
    b = clamp(Math.round(v / UNIT), -HALF, HALF) + HALF
  return Number((a + b / 1000).toFixed(3))
}
const one = p => {
  const a = Math.floor(p + 1e-6)
  return [(a - HALF) * UNIT, (Math.round((p - a) * 1000) - HALF) * UNIT]
}
// wall is the way it faces, as an angle, or null for the ground. points are three { x, y, z } on it.
export function pack(ink, wall, [a, b, c]) {
  const along = p =>
    wall === null ? [p.x - a.x, p.z - a.z] : [(p.x - a.x) * Math.cos(wall) - (p.z - a.z) * Math.sin(wall), p.y - a.y]
  const face = wall === null ? GROUND : (wrap(wall) + Math.PI * 2) % (Math.PI * 2),
    r = v => Math.round(v * 1000) / 1000
  return [r(ink * 10 + face), r(a.x), r(a.y), r(a.z), two(along(b)), two(along(c))]
}
// Back to { ink, wall, points: [[x, y, z], ...] }, or null if it is not a piece at all.
export function unpack(n) {
  if (n?.length !== 6 || !n.every(Number.isFinite) || n[0] < 0) return null
  const ink = Math.floor(n[0] / 10),
    face = n[0] - ink * 10
  if (ink >= INKS.length || (face > Math.PI * 2 + 0.01 && Math.abs(face - GROUND) > 0.001)) return null
  const wall = face > 7 ? null : face,
    points = [[n[1], n[2], n[3]]]
  for (const p of [n[4], n[5]]) {
    if (p < 0 || p >= HALF * 2 + 1) return null
    const [u, v] = one(p)
    points.push(
      wall === null ? [n[1] + u, n[2], n[3] + v] : [n[1] + u * Math.cos(wall), n[2] + v, n[3] - u * Math.sin(wall)],
    )
  }
  return { ink, wall, points }
}
export const long = ({ points: [a, b, c] }) =>
  Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])

/* ---------- What one person may still draw ---------- */
export class Ink {
  constructor(now = 0) {
    this.left = FULL
    this.at = now
  }
  // now is in seconds.
  have(now) {
    this.left = Math.min(FULL, this.left + Math.max(0, now - this.at) * REFILL)
    this.at = now
    return this.left
  }
  use(metres, now) {
    if (this.have(now) < metres) return false
    this.left -= metres
    return true
  }
}
// May someone standing at (x, z) draw this? Says why not.
export function refuse(piece, x, z) {
  if (!piece) return 'broken'
  if (piece.points.some(p => quiet(p[0], p[2]))) return 'quiet'
  if (piece.points.some(p => Math.hypot(p[0] - x, p[2] - z) > REACH + 3)) return 'far'
  return ''
}
