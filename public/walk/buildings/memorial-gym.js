// The War Memorial Gymnasium: one tall flat-roofed hall, with a lower wing along its south-west end. The outline, the
// height of each roof, the two sloping ends of the wing's roof and the raised piece on the main roof come from the
// campus map and the height scan. The white walls, the tall glass in bays over the top half of a long side, the row of
// small windows below it and the roof reaching out over it are read off two photographs, and their sizes are guessed
// (docs/BUILDING.md has the links and says what is real). It is a war memorial: the model has no lettering and no
// inscription.
//
// along is metres along the hall from the corner where the wing's side starts, towards the north-east end, and across
// is metres towards the south-east side. Heights are the world's own.
import { glazed, made, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [313.6 + 0.883 * e + 0.4695 * s, -151.3 - 0.4695 * e + 0.883 * s]

const rect = (s0, s1) => [
  [0.3, s0],
  [63.9, s0],
  [63.9, s1],
  [0.3, s1],
]
const HALL = rect(0, 55),
  // The wing, round its three outer sides. Its roof slopes down over the last 3 m at each end.
  WING = [
    [0.3, 12.2],
    [-9.8, 12.2],
    [-9.8, 15.2],
    [-9.8, 21.5],
    [-12.7, 21.5],
    [-12.7, 33.4],
    [-9.8, 33.4],
    [-9.8, 39.7],
    [-9.8, 42.8],
    [0.3, 42.8],
  ]
export const base = [...HALL.slice(0, 3), HALL[3], ...[...WING].reverse()]

const FLOOR = 88.84,
  ROOF = 105.22,
  LOW = 99.46,
  EAVE = 98.3,
  UNIT = 105.8,
  // The tall glass takes about the top half of a long side, in about nine bays between slim white piers.
  SILL = FLOOR + 8.2,
  HEAD = ROOF - 0.7,
  BAYS = 9,
  PIER = 0.45,
  // How far the roof reaches out over the long sides. Guessed.
  OVER = 2,
  // About where the 25 mapped steps beside the wing would reach, at 0.16 m a step.
  DECK = FLOOR + 4,
  WHITE = [1.5, 1.5, 1.5],
  // The dark grey that the satellite pictures give these roofs.
  GREY = [0.1, 0.1, 0.1]
// The top of the wing's wall, by how far across.
const eave = ([, s]) =>
  s < 15.2 ? EAVE + ((s - 12.2) / 3) * (LOW - EAVE) : s > 39.7 ? EAVE + ((42.8 - s) / 3.1) * (LOW - EAVE) : LOW

const plain = made(TEXTURE.panel, WHITE),
  // The same wide windows the gym had before it was modelled by hand, kept for the wing's other sides.
  ribbon = made(TEXTURE.panel, WHITE, { win: [0.97, 0.8, 0.14, 0.12], bay: 5.2, storey: 5, frame: 0.6 }),
  // One row of small, nearly square windows low in the long sides.
  small = made(TEXTURE.panel, WHITE, { win: [0.34, 0.16, 0.22, 0.15], bay: 3.5, storey: 8.2, frame: 0.6 }),
  // Many small panes.
  tall = made(TEXTURE.panel, WHITE, {
    win: [0.94, 0.96, 0.02, 0.1],
    ...{ kind: 4, bay: 1.25, storey: 1.25, frame: 0.8, glass: [0.8, 0.95, 1] },
  }),
  // Two tall pale panels over a dark ground floor, at the end of the wing.
  pale = made(TEXTURE.panel, WHITE, {
    win: [0.9, 0.94, 0.03, 0.05],
    ...{ kind: 4, bay: 5, storey: 6, frame: 0.8, glass: [1.5, 1.6, 1.6] },
  }),
  entry = glazed({ bay: 1.6, storey: 4, frame: 0.3 }),
  plinth = made(TEXTURE.concrete, [0.9, 0.9, 0.9])

export function build(kit) {
  const foot = (a, b) => kit.wall(a, b, Math.min(kit.ground(...a), kit.ground(...b)) - 0.5, FLOOR + 0.1, plinth)

  for (const [a, b] of sides(HALL)) {
    foot(a, b)
    if (a[0] === b[0]) {
      // The two ends are plain.
      kit.wall(a, b, FLOOR + 0.1, ROOF + 0.1, plain)
      continue
    }
    kit.wall(a, b, FLOOR + 0.1, SILL, small)
    const bay = (Math.abs(b[0] - a[0]) - PIER) / BAYS,
      glass = i => ({ s0: PIER + i * bay, s1: (i + 1) * bay, y0: SILL, y1: HEAD, look: tall })
    kit.facade(a, b, SILL, ROOF, plain, [...Array(BAYS).keys()].map(glass))
  }
  // The roof is a thin slab that reaches out over the long sides, thinner towards its edge.
  const [w, e] = [HALL[0][0], HALL[1][0]],
    facing = (points, way) => {
      // Turn the piece round if it came out inside out.
      const f = kit.start(points).flat,
        t = kit.turn(way)
      kit.face(f[0] * t[0] + f[1] * t[1] + f[2] * t[2] < 0 ? [...points].reverse() : points, WHITE)
    }
  kit.lid(rect(-OVER, 55 + OVER), ROOF, GREY, { kind: KIND.gravel })
  for (const [s, out] of [
    [0, -1],
    [55, 1],
  ]) {
    const edge = s + out * OVER,
      thick = ROOF - 0.7,
      thin = ROOF - 0.15
    facing([[w, edge, thin], [e, edge, thin], [e, edge, ROOF], [w, edge, ROOF]], [0, out, 0]) // prettier-ignore
    facing([[w, s, thick], [e, s, thick], [e, edge, thin], [w, edge, thin]], [0, out, -3]) // prettier-ignore
    // prettier-ignore
    for (const [x, way] of [[w, -1], [e, 1]])
      facing([[x, s, thick], [x, edge, thin], [x, edge, ROOF], [x, s, ROOF]], [way, 0, 0])
  }
  // A piece of the main roof that the scan has sloping from 105.3 up to 106.3, drawn as a flat box at the middle of
  // that. What it is, is not known.
  kit.box(5.5, 13, 16.5, 33.5, ROOF, UNIT, GREY, { kind: KIND.gravel, under: null })

  for (const [a, b] of sides(WING)) {
    // The side against the hall has no wall of its own.
    if (a[0] > 0 && b[0] > 0) continue
    foot(a, b)
    // The end of the wing with a main door in it, on the south-east.
    const door = a[1] === 42.8 && b[1] === 42.8
    const split = door ? DECK : FLOOR + 5
    kit.wall(a, b, FLOOR + 0.1, split, door ? entry : ribbon)
    kit.wall(a, b, split, [eave(a), eave(b)], door ? pale : plain)
  }
  const roof = (ring, y) => kit.lid(ring, y, GREY, { kind: KIND.gravel })
  roof(WING.slice(3, 7), LOW)
  roof([WING[0], WING[1], WING[2], [0.3, 15.2]], (e, s) => eave([e, s]))
  roof([[0.3, 39.7], WING[7], WING[8], WING[9]], (e, s) => eave([e, s]))
  roof([[0.3, 15.2], WING[2], WING[7], [0.3, 39.7]], LOW)
}
