// The flat tops you can jump up onto: benches, bins, low walls, logs and parked cars. you.js asks for them through
// game.perches. No drawing here, so tests can run it.
const CELL = 8

// Where (x, z) is on a thing that is turned by turn: across it, then along it.
export function onto({ x, z, turn }, px, pz) {
  const dx = px - x,
    dz = pz - z,
    cos = Math.cos(turn),
    sin = Math.sin(turn)
  return [dx * cos - dz * sin, dx * sin + dz * cos]
}
export class Tops {
  constructor() {
    this.cells = new Map()
  }
  // wide and long are from its middle to its edges. high is how far the top is off the ground: a number, or a function of
  // the place on it if it is not flat.
  add(thing) {
    const r = Math.hypot(thing.wide, thing.long)
    for (let i = Math.floor((thing.x - r) / CELL); i <= Math.floor((thing.x + r) / CELL); i++)
      for (let j = Math.floor((thing.z - r) / CELL); j <= Math.floor((thing.z + r) / CELL); j++) {
        const k = `${i},${j}`
        if (!this.cells.has(k)) this.cells.set(k, [])
        this.cells.get(k).push(thing)
      }
  }
  // How far off the ground the highest top is here, or 0.
  at(x, z) {
    let best = 0
    for (const t of this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const [a, b] = onto(t, x, z)
      if (Math.abs(a) > t.wide || Math.abs(b) > t.long) continue
      const high = typeof t.high === 'number' ? t.high : t.high(a, b)
      if (high > best) best = high
    }
    return best
  }
}
// How solid a post with this top is to someone whose feet are at y: 1 beside it, 0 once they are up on it. It closes in
// bit by bit as they drop past the edge, so stepping off never throws them.
export const solidTo = (top, y) =>
  top === undefined || y === undefined ? 1 : Math.max(0, Math.min(1, (top - 0.05 - y) / 0.3))
