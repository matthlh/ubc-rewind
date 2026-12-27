// Shapes on the map: closed outlines and open lines, as lists of [x, z]. No three.js, so tests and build scripts use it too.
export function inRing(ring, x, z) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i],
      [bx, bz] = ring[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit
  }
  return hit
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
