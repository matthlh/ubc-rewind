// How far the map goes, and how you are turned back. docs/BUILDING.md says why it stops where it does.
import { inRing, nearRing } from '../engine/lines.js'

// [x, z] in metres, clockwise from the north beach. Out at sea it is only a backstop: the water stops you long before it.
export const EDGE = [
  [-760, -1010],
  [-175, -1010],
  [-60, -985],
  [40, -1090],
  [170, -1165],
  [330, -1200],
  [640, -1190],
  [800, -1080],
  [900, -1040],
  [985, -930],
  [960, -800],
  [930, -600],
  [990, -420],
  [1090, -260],
  [1190, -170],
  [1330, -90],
  [1390, 80],
  [1400, 270],
  [1545, 350],
  [1545, 440],
  [1440, 510],
  [1420, 640],
  [1500, 740],
  [1540, 860],
  [1530, 1010],
  [1620, 1080],
  [1660, 1300],
  [1700, 1420],
  [1700, 1640],
  [1640, 1780],
  [1800, 1840],
  [1850, 2060],
  [1840, 2330],
  [1760, 2480],
  [1530, 2490],
  [1340, 2350],
  [1170, 2205],
  [930, 2030],
  [680, 1890],
  [430, 1740],
  [250, 1640],
  [150, 1625],
  [-60, 1620],
  [-420, 1200],
  [-420, 900],
  [-900, 740],
  [-900, 300],
  [-1000, 0],
  [-900, -450],
]
export const onMap = (x, z) => inRing(EDGE, x, z)

// You slow down over the last stretch, so it feels like losing interest and not like a wall.
export const FADE = 24,
  STOP = 3
// How far you are from the edge: positive on the map, negative past it. (ox, oz) points outward.
export function room(x, z) {
  const n = nearRing(EDGE, x, z),
    on = onMap(x, z),
    k = (on ? 1 : -1) / (n.d || 1)
  return { d: on ? n.d : -n.d, ox: (n.x - x) * k, oz: (n.z - z) * k }
}
// Takes the outward part off a speed, more of it the nearer you are. Sideways and back in are never touched.
export function turnBack(x, z, v) {
  const { d, ox, oz } = room(x, z)
  if (d > FADE) return d
  const out = v.vx * ox + v.vz * oz
  if (out > 0) {
    const lose = out * (1 - Math.max(0, (d - STOP) / (FADE - STOP)))
    v.vx -= ox * lose
    v.vz -= oz * lose
  }
  return d
}
// What is really out there, for the line people see when they get to the end.
export function beyond(x, z) {
  if (x < 0 && z < -850) return 'The beach carries on to Spanish Banks, but the map ends here.'
  if (x < -600 && z > 500) return 'The breakwater carries on out to sea, but the map ends here.'
  if (x < 330 && z > 1450) return 'The beach trail is closed past here, and the map ends too.'
  if (x > 1100 && z > -260 && z < 340) return 'The golf course is next, but the map ends here.'
  return 'Pacific Spirit Regional Park carries on, but the map ends here.'
}

// The scanned ground ends at z = -1300, just past the last houses in the north. Trees stand in front of that, close
// together, so nobody sees it. They are the only trees on the map that are not from a survey or a scan. [x, z, height, kind]
export function screen(trees) {
  const out = [],
    kinds = trees.filter(([, z]) => z < -1200)
  for (let i = 0; i < 260; i++) {
    const x = 60 + i * 2.6,
      z = -1296 + ((i * 7) % 5) * 7 + Math.sin(i * 12.9) * 2.5,
      [, , h, kind] = kinds[(i * 31) % kinds.length] ?? [0, 0, 18, 2]
    if (!kinds.some(t => Math.hypot(t[0] - x, t[1] - z) < 5)) out.push([x, z, Math.max(14, h), kind])
  }
  return out
}

// May your feet go from one spot to another? Not up or down a cliff, and only up to your knees into the sea. The rule is the
// same both ways, apart from the sea, so wherever you can get to you can also get back from.
const STEEP = 1.5,
  KNEES = 0.15
export function footing(land, from, to) {
  const went = Math.hypot(to.x - from.x, to.z - from.z),
    y = land.at(to.x, to.z),
    rise = y - land.at(from.x, from.z)
  return went <= 0.001 || !(Math.abs(rise) / went > STEEP || (rise < 0 && y < KNEES))
}
