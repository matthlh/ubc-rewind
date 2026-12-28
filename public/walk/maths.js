// Small sums shared by people, the crowd, rides and shoves. No drawing here.
export const TAU = Math.PI * 2
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a, b, k) => a + (b - a) * k
// 0 below a, 1 above b, and an easy curve between.
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
// The same angle, between half a turn left and half a turn right.
export const wrap = a => a - Math.round(a / TAU) * TAU
// Quicker than Math.hypot, which guards against numbers far bigger than a campus.
export const length = (x, z) => Math.sqrt(x * x + z * z)

// Metres between two things on the map.
export const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// Is this spot in the box?
export const within = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1
// [x, y, x, y] as [[x, y], [x, y]], which is how the campus files keep their lines.
export const pairs = flat => {
  const out = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]])
  return out
}

/* ---------- Chance you can repeat ---------- */
export const mix = (a, b = 0, c = 0) => {
  let h =
    Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^
    Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^
    Math.imul(c + 0x165667b1, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}
export const chance = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
// From 0 to 1, the same for the same n. Scenery stands where this says, so changing it moves things.
export const seeded = (n, shift = 0) => {
  const v = Math.sin(n * 127.1 + shift) * 43758.5453
  return v - Math.floor(v)
}
// Which way something is, in words. North is -z.
export const compass = (dx, dz) =>
  ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][
    Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8
  ]
