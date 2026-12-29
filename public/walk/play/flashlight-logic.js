// Where a flashlight is, where it points, and whose are drawn. No drawing here.

// Someone else's flashlight is not drawn further off than this, in metres.
export const FAR = 90

// Dark enough that you would want one. light is game.daylight.
export const dark = light => Boolean(light?.night && !light.bright)
// Which way a look goes, as a direction.
export const aimed = (yaw, pitch) => [
  -Math.sin(yaw) * Math.cos(pitch),
  Math.sin(pitch),
  -Math.cos(yaw) * Math.cos(pitch),
]
// Where the right hand holds it, for someone with their feet at x, y, z.
export const held = (x, y, z, yaw) => {
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  return [x + c * 0.26 - s * 0.38, y + 1.2, z - s * 0.26 - c * 0.38]
}
// The people to draw a beam for, nearest first. on: ids with theirs on. people: id to { body }.
export function seen(on, people, me, most) {
  const near = []
  for (const id of on) {
    const p = people.get(id)
    if (!p?.body.visible) continue
    const { x, z } = p.body.position,
      d = Math.hypot(x - me.x, z - me.z)
    if (d < FAR) near.push([d, p])
  }
  return near
    .sort((a, b) => a[0] - b[0])
    .slice(0, most)
    .map(n => n[1])
}
