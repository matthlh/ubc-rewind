// The sums for showing the way: how far, which way, and whether you are there. No drawing here.
import { inside } from '../buildings/campus.js'
import { within, wrap } from '../engine/maths.js'

export const THERE = 15 // metres
export const distance = (from, to) => Math.hypot(to.x - from.x, to.z - from.z)
export const arrived = (from, to) => distance(from, to) <= THERE
// Which way to turn to face it, as your own yaw: 0 is north, and it grows to the left.
export const bearing = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)

/* ---------- Which way to turn to see it ---------- */
const BEHIND = 2.6 // radians off, from which either way is about as far
// Half of what the camera sees from side to side, in radians. fov is from top to bottom, in degrees, as three.js has it.
export const halfView = (fov, aspect) => Math.atan(Math.tan((fov * Math.PI) / 360) * aspect)
// 'left' or 'right' while to is outside the view, else ''. yaw is the way the camera looks, half is halfView(), and was is what
// this said last. It keeps to that while it can, so the arrow does not flicker at the edge or jump sides behind you.
export function turnTo(from, yaw, half, to, was = '') {
  if (distance(from, to) < 1) return ''
  const turn = wrap(bearing(from, to) - yaw),
    off = Math.abs(turn)
  if (off <= (was ? half * 0.85 : half)) return ''
  if (was && off > BEHIND) return was
  return turn > 0 ? 'left' : 'right'
}

// In steps, so the number doesn't flicker while you walk.
export function sayFar(metres) {
  if (metres < 100) return `${Math.max(5, Math.round(metres / 5) * 5)} m`
  if (metres < 995) return `${Math.round(metres / 10) * 10} m`
  return `${(metres / 1000).toFixed(1)} km`
}

// Just outside a building's main door, or its longest wall if it has no door. The middle of a big building is far from
// anywhere you can stand, so you would never arrive.
export function doorstep(b) {
  const door = b.doors?.find(d => d.main) ?? b.doors?.[0]
  if (door) return { x: door.x + door.nx * 2, z: door.z + door.nz * 2 }
  const spots = [...b.walls]
    .sort((v, w) => w.len - v.len)
    .map(w => ({ x: (w.a.x + w.b.x) / 2 + w.nx * 2, z: (w.a.y + w.b.y) / 2 + w.nz * 2 }))
  // Rows of townhouses stand close, so the longest wall may face the next one.
  return spots.find(({ x, z }) => !inside(b, x, z)) ?? spots[0]
}
// Somewhere you can get to: a spot in a building becomes its doorstep.
export function reachable({ x, z }, buildings) {
  const b = buildings.find(b => within(b.box, x, z) && inside(b, x, z))
  return b ? doorstep(b) : { x, z }
}

// On a round map, r wide from its middle (cx, cy): where a line from you to a point off the map meets its rim.
export function toEdge(you, point, cx, cy, r) {
  const dx = point[0] - you[0],
    dy = point[1] - you[1],
    long = Math.hypot(dx, dy) || 1,
    [ux, uy] = [dx / long, dy / long],
    [ox, oy] = [you[0] - cx, you[1] - cy],
    along = ox * ux + oy * uy,
    t = -along + Math.sqrt(Math.max(0, along * along - ox * ox - oy * oy + r * r))
  return [you[0] + ux * t, you[1] + uy * t]
}
