// Shapes on the map: closed outlines and open lines, as lists of [x, z]. No three.js, so tests and build scripts use it too.
import { addTo } from './maths.js'

// Is the edge from a to b to the right of this spot? Cross an odd number of a shape's edges and you started inside it.
export const crosses = (ax, az, bx, bz, x, z) => az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax
export function inRing(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (crosses(ring[i][0], ring[i][1], ring[j][0], ring[j][1], x, z)) inside = !inside
  return inside
}
// The same for a flat outline: [x, z, x, z, ...].
export function inFlatRing(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
    if (crosses(ring[i], ring[i + 1], ring[j], ring[j + 1], x, z)) inside = !inside
  return inside
}
// The same for an outline and its holes, made of { x, y } points.
export function inShape(rings, x, z) {
  let inside = false
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      if (crosses(ring[i].x, ring[i].y, ring[j].x, ring[j].y, x, z)) inside = !inside
  return inside
}

// For asking about the same shapes many times. Takes a list of [kind, outer ring, ...holes] with flat rings, and gives back
// a function that says if a spot is on any of them. Edges are kept in strips 16 m tall, so only the few level with the spot
// are looked at.
const STRIP = 16
export function shapeFinder(shapes) {
  const strips = new Map()
  for (const [, ...rings] of shapes) for (const [strip, edges] of stripsOf(rings)) addTo(strips, strip, edges)
  return (x, z) => strips.get(Math.floor(z / STRIP))?.some(edges => oddCrossings(edges, x, z)) ?? false
}
function stripsOf(rings) {
  const strips = new Map()
  for (const ring of rings)
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ax, az, bx, bz] = [ring[i], ring[i + 1], ring[j], ring[j + 1]]
      if (az === bz) continue
      const last = Math.floor(Math.max(az, bz) / STRIP)
      for (let strip = Math.floor(Math.min(az, bz) / STRIP); strip <= last; strip++)
        addTo(strips, strip, ax, az, bx, bz)
    }
  return strips
}
function oddCrossings(edges, x, z) {
  let odd = false
  for (let i = 0; i < edges.length; i += 4)
    if (crosses(edges[i], edges[i + 1], edges[i + 2], edges[i + 3], x, z)) odd = !odd
  return odd
}

// The nearest spot on one straight piece: how far, how far along it from 0 to 1, and where.
export function onto(ax, az, bx, bz, x, z) {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))),
    px = ax + dx * t,
    pz = az + dz * t
  return { d: Math.hypot(x - px, z - pz), t, x: px, z: pz }
}
export function nearRing(ring, x, z) {
  let best = null
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length],
      n = onto(ax, az, bx, bz, x, z)
    if (!best || n.d < best.d) best = n
  })
  return best
}
export const toRing = (ring, x, z) => nearRing(ring, x, z).d
