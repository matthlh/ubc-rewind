// The oldest block of the Chemistry Building, the long one that faces Main Mall. Only this block is by hand: the later
// wings are still drawn from their scanned roofs, like any other building.
// From the campus map: where the front stands, the entrance bay in the middle of it, 13.9 m wide and 0.85 m forward, and
// the main door in the middle of the bay. From the height scan: the flat roof, and the bay being half a metre higher.
// From three photographs that were described to us, not seen by whoever wrote this: grey stone with paler stone trim,
// three storeys of windows with smaller ones on top, a wooden door in a pale stone surround with a hood over it, a band
// between the second and third storeys, and small raised blocks along the top of the wall. The photographs do not say
// which side they show. Guessed: how far apart the windows and the blocks are, and every size not named above.
//
// along is metres back from the front of the entrance bay, and across is metres south along Main Mall from the middle of
// the bay. Heights are the world's own.
import { made, rect, sides, TEXTURE } from './kit.js'
import { roofing } from './roof.js'

const [X0, Z0, EAST, SOUTH] = [-44.711, -43.565, 0.87945, 0.47598]
export const place = (u, v) => [X0 + EAST * u + SOUTH * v, Z0 - SOUTH * u + EAST * v]
const back = ({ x, y }) => [(x - X0) * EAST - (y - Z0) * SOUTH, (x - X0) * SOUTH + (y - Z0) * EAST]
// The block's roof is the one big flat piece of the scan on the Main Mall side.
export const rest = p => !(p.size > 900 && p.box[0] < -50)

const ROOF = 105.6,
  LIP = 0.45, // how far a wall stands up past a flat roof, as on every other building
  STEP = 0.85, // how far back the wall is from the front of the bay
  BAY = 6.93, // half the width of the bay
  END = 29.85, // half the length of the front under this roof
  OUT = 0.1, // the bay is drawn this far forward, so the scan's own wall for the roof over it stays hidden behind
  SILL = 91, // the top of the plinth
  MID = 100.6, // where the top storey starts
  HEAD = 105.4, // the foot of the pale stone along the top
  BAY_TOP = 106.6, // the scan has the roof over the bay at 106.15
  DOOR = 1.3, // half the width of the doorway
  DOOR_TOP = 93.7
const GRANITE = [1.62, 1.58, 1.5],
  STONE = [0.6, 0.58, 0.53],
  front = made(TEXTURE.stone, GRANITE, { win: [0.68, 0.62, 0.2, 0.26], frame: 0.1, bay: 3.3, storey: 4.8 }),
  // The top storey has smaller windows.
  upper = made(TEXTURE.stone, GRANITE, { win: [0.6, 0.42, 0.3, 0.26], frame: 0.1, bay: 3.3, storey: 4.8 }),
  // The other sides keep the windows the whole building had before.
  other = made(TEXTURE.stone, GRANITE, { win: [0.6, 0.62, 0.2, 0.26], frame: 0.1, bay: 4.4, storey: 4.2 }),
  plain = made(TEXTURE.stone, GRANITE),
  door = made(TEXTURE.board, [0.34, 0.25, 0.18])

const within = (ring, x, z) => {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]]
    if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

export function build(kit) {
  const { b } = kit,
    top = b.parts.find(p => !rest(p)),
    foot = (...at) => Math.min(...at.map(p => kit.ground(...p))) - 0.5

  // Small raised blocks along the top of a wall, one over each bay of windows.
  const blocks = (u, v0, v1, y) => {
    const n = Math.round((v1 - v0) / 3.3)
    for (let i = 0; i < n; i++) {
      const v = v0 + ((i + 0.5) * (v1 - v0)) / n
      kit.slab(rect(u, u + 0.3, v - 0.6, v + 0.6), y, y + 0.4, STONE, { under: null })
    }
  }
  const storeys = (p, q, y0) => {
    kit.wall(p, q, y0, SILL, plain)
    kit.wall(p, q, SILL, MID, front)
    kit.wall(p, q, MID, HEAD, upper)
  }
  // The front on Main Mall: a plinth, three storeys of windows, and pale stone along the top.
  for (const [v0, v1] of [
    [-END, -BAY],
    [BAY, END],
  ]) {
    const [p, q] = [
      [STEP, v0],
      [STEP, v1],
    ]
    storeys(p, q, foot(p, q))
    kit.box(STEP, STEP + 0.3, v0, v1, HEAD, ROOF + LIP, STONE)
    blocks(STEP, v0, v1, ROOF + LIP)
  }
  // The entrance bay, with the doorway in the middle of it.
  const at = v => [-OUT, v],
    low = foot(at(-BAY), at(BAY)),
    proud = v => [-OUT - 0.06, v]
  storeys(at(-BAY), at(-DOOR), low)
  storeys(at(DOOR), at(BAY), low)
  kit.wall(at(-DOOR), at(DOOR), low, DOOR_TOP, door)
  kit.wall(at(-DOOR), at(DOOR), DOOR_TOP, SILL + 4.8, plain)
  kit.wall(at(-DOOR), at(DOOR), SILL + 4.8, MID, front)
  kit.wall(at(-DOOR), at(DOOR), MID, HEAD, upper)
  // Pale stone round the doorway, standing a little proud of the wall, and the hood over it.
  kit.strip(proud(-DOOR - 0.45), proud(-DOOR), low, DOOR_TOP, STONE)
  kit.strip(proud(DOOR), proud(DOOR + 0.45), low, DOOR_TOP, STONE)
  kit.strip(proud(-DOOR - 0.45), proud(DOOR + 0.45), DOOR_TOP, DOOR_TOP + 0.45, STONE)
  kit.box(-OUT - 0.45, -OUT, -DOOR - 0.6, DOOR + 0.6, DOOR_TOP + 0.45, DOOR_TOP + 0.7, STONE)
  // The band between the second and third storeys. The real one is small light and dark squares.
  kit.strip(proud(-BAY), proud(BAY), MID - 0.2, MID + 0.15, STONE)
  kit.box(-OUT, 0.2, -BAY, BAY, HEAD, BAY_TOP, STONE)
  blocks(-OUT, -BAY, BAY, BAY_TOP)
  // The two short sides of the bay, and the pale stone carried round them.
  kit.wall([STEP, -BAY], at(-BAY), low, HEAD, plain)
  kit.wall(at(BAY), [STEP, BAY], low, HEAD, plain)
  kit.strip([STEP, -BAY], [0.2, -BAY], HEAD, ROOF + LIP, STONE)
  kit.strip([0.2, BAY], [STEP, BAY], HEAD, ROOF + LIP, STONE)
  // The soft dark line along the foot of the front. The last two corners are inside the building.
  kit.grounded([
    [STEP, -END],
    [STEP, -BAY],
    at(-BAY),
    at(BAY),
    [STEP, BAY],
    [STEP, END],
    [STEP + 1, END],
    [STEP + 1, -END],
  ])

  // The roof, as the scan has it.
  const { kind, color } = roofing(b, top, { roof: [3.6, 3.6, 3.6], pitched: [0.4, 0.4, 0.4] }, false, 0),
    ring = top.rings[0].map(back)
  kit.lid(ring, ROOF, color, { kind })

  // Every other side of that piece of roof, drawn as before: down to the ground, or to a lower roof beside it.
  for (const [p, q] of sides(ring)) {
    if (p[0] < 1.2 && q[0] < 1.2) continue
    const run = Math.hypot(q[0] - p[0], q[1] - p[1]),
      mid = [(p[0] + q[0]) / 2 - ((q[1] - p[1]) / run) * 0.14, (p[1] + q[1]) / 2 + ((q[0] - p[0]) / run) * 0.14],
      [x, z] = place(...mid),
      next = b.parts.find(o => o !== top && within(o.rings[0], x, z) && !o.rings.slice(1).some(h => within(h, x, z)))
    if (!next) {
      const y0 = Math.min(b.low, kit.ground(...p), kit.ground(...q)) - 0.6
      kit.wall(p, q, y0, ROOF + LIP, run > 2.5 ? other : plain)
      continue
    }
    const [f0, f1] = [p, q].map(c => Math.min(ROOF, next.at(...place(...c))))
    if (ROOF - f0 < 0.12 && ROOF - f1 < 0.12) continue
    const drop = ROOF - Math.min(f0, f1)
    kit.wall(p, q, [f0, f1], ROOF + (drop < 1.2 ? 0 : LIP), run > 2.5 && drop > 4 ? other : plain)
  }
}
