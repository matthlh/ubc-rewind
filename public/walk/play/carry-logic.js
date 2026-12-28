// Where people start, where the E stands, and where it may be carried. The walk and the server both use these.
import { room } from '../art/quiet.js'

// The engineers' cairn: its place, how tall it is, and how much room it takes up. It stands on the three-sided concrete base
// UBC surveyed, turned the same way, with one corner pointing east.
export const HOME = { x: 133.4, z: 364.77, turn: -Math.PI / 2 }
export const TALL = 2.44
export const WIDE = 1.2
export const STAY = 300 // seconds it stands somewhere before it is back home
export const DRIES = 150 // seconds a coat of paint lasts before the engineers are back
export const PACE = 1.7 // m/s, carried
export const PLACES = 6 // room for this many pairs of hands
const HANDS = 1.5 // metres from its middle to someone carrying it

// How many people it takes, when this many are walking around: never more than half of them, never more than 4.
// On your own, simulated students come and help.
export const need = people => (people < 2 ? 1 : Math.max(2, Math.min(4, Math.ceil(people / 2))))
export function place(e, i) {
  const a = e.turn + (i * Math.PI * 2) / PLACES
  return { x: e.x + Math.sin(a) * HANDS, z: e.z + Math.cos(a) * HANDS, yaw: a }
}

// Is this on its flat top? It has three sides, and your feet may hang over a little.
export function onTop(e, x, z, over = 0.14) {
  const cos = Math.cos(e.turn),
    sin = Math.sin(e.turn),
    dx = (x - e.x) * cos - (z - e.z) * sin,
    dz = (x - e.x) * sin + (z - e.z) * cos
  return [0, 1, 2].every(k => dx * Math.sin(k * 2.0944) + dz * Math.cos(k * 2.0944) < 0.3 + over)
}

/* ---------- Starting on top of it ---------- */
// Three on top, then rings on the grass around it.
export const STARTS = [
  // One in each corner of the top, which has its first corner facing away from you.
  ...[0, 1, 2].map(i => ({ x: -Math.sin(i * 2.094) * 0.31, z: -Math.cos(i * 2.094) * 0.31, top: true })),
  ...[
    [2.4, 7],
    [3.6, 11],
    [4.8, 15],
    [6, 19],
    [7.2, 22],
  ].flatMap(([r, n], k) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + (k % 2) / 2) * Math.PI * 2) / n
      return { x: Math.sin(a) * r, z: Math.cos(a) * r, top: false }
    }),
  ),
]
const SPACE = 0.45
// The first start nobody is standing in. taken is [{ x, z }], open(x, z) says whether there is room on the grass there.
export function start(e, taken, open = () => true) {
  const cos = Math.cos(e.turn ?? 0),
    sin = Math.sin(e.turn ?? 0)
  const free = STARTS.map(s => ({ x: e.x + s.x * cos + s.z * sin, z: e.z - s.x * sin + s.z * cos, top: s.top })).filter(
    s => (s.top || open(s.x, s.z)) && taken.every(t => Math.hypot(t.x - s.x, t.z - s.z) > SPACE),
  )
  return free[0] ?? { x: e.x, z: e.z, top: true }
}

/* ---------- Paths ---------- */
// The lines people walk along, from campuses/<id>.paths.json, sorted into squares so looking near a point is quick.
const CELL = 16
export class Ways {
  constructor({ nodes, edges }) {
    this.cells = new Map()
    for (let i = 0; i < edges.length; i += 4) {
      const [a, b, w] = [edges[i] * 2, edges[i + 1] * 2, edges[i + 2]],
        e = [nodes[a] / 10, nodes[a + 1] / 10, nodes[b] / 10, nodes[b + 1] / 10, w / 20],
        pad = e[4] + 3
      for (let x = Math.floor((Math.min(e[0], e[2]) - pad) / CELL); x <= (Math.max(e[0], e[2]) + pad) / CELL; x++)
        for (let z = Math.floor((Math.min(e[1], e[3]) - pad) / CELL); z <= (Math.max(e[1], e[3]) + pad) / CELL; z++) {
          const k = `${x},${z}`
          if (!this.cells.has(k)) this.cells.set(k, [])
          this.cells.get(k).push(e)
        }
    }
  }
  // Metres from here to the edge of the nearest path. Below 0 is on it, and past 3 it stops counting.
  gap(x, z) {
    let least = 3
    for (const [ax, az, bx, bz, half] of this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const dx = bx - ax,
        dz = bz - az,
        t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t) - half)
    }
    return least
  }
}
// It can be carried anywhere but the quiet places, and set down anywhere it is out of everyone's way.
export const passes = (x, z) => room(x, z) > WIDE && Math.abs(x) < 3000 && Math.abs(z) < 3000
export const stands = (x, z, ways) =>
  Math.hypot(x - HOME.x, z - HOME.z) < 0.5 || (passes(x, z) && (!ways || ways.gap(x, z) > WIDE))
