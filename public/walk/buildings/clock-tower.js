// The Ladner Clock Tower: a thin square concrete tower with a flat top, a clock near the top, an open level of upright
// slots under the clock, and a strip of small coloured panels up each edge of each side.
//
// Its outline, its height and the dark flat top come from the campus map and the height scan. The rest is read off
// descriptions of two photographs of one side (docs/BUILDING.md has the links): five slots to a side, the panels being
// yellow, blue and green, and the head being a little wider than the shaft. Guessed: every size and height below the
// top, the order and number of the panels, how far down they run, and that the other three sides are the same.
// Nothing is drawn behind the slots: you see through that level to the sky.
//
// The clock faces are not drawn here. clockTower() in campus.js hangs one on each of the four walls of `base`. That
// clock does not tell the time: it shows the time on your own device when campus loaded, and its hands never move.
//
// along and across are metres from the middle of the tower, square to its sides. Heights are the world's own.
import { made, rect, sides, TEXTURE } from './kit.js'
import { KIND } from './roof.js'

export const place = (e, s) => [-84.01 + 0.886 * e + 0.4635 * s, -204.67 - 0.4635 * e + 0.886 * s]

// The map has it 4.03 m by 4.11 m. The head, where the clocks hang, is that size.
export const base = rect(-2, 2, -2.04, 2.04)
// The shaft is set in a little.
const SHAFT = rect(-1.95, 1.95, -1.99, 1.99)
// TOP is the scanned roof. The clocks are 4 m below it and 2.9 m across, so the solid head ends just under them.
const TOP = 121.65,
  HEAD = 115.7,
  SLOTS = 112.5,
  // Where the coloured strips start, above the door.
  PANELS = 91,
  PIER = 0.35,
  FIN = 0.3
const concrete = made(TEXTURE.board, [0.86, 0.83, 0.78]),
  GREY = [0.5, 0.49, 0.46],
  COLOURS = [
    [0.85, 0.66, 0.12],
    [0.14, 0.32, 0.66],
    [0.2, 0.5, 0.28],
  ]

export function build(kit) {
  const upright = (ring, y0, y1) => {
    for (const [a, b] of sides(ring)) kit.wall(a, b, y0, y1, concrete)
  }
  upright(SHAFT, Math.min(...SHAFT.map(p => kit.ground(...p))) - 0.5, SLOTS)
  kit.lid(SHAFT, SLOTS, GREY)
  kit.lid(base, HEAD, GREY, { down: true })
  upright(base, HEAD, TOP)
  kit.lid(base, TOP, [0.3, 0.3, 0.3], { kind: KIND.gravel })

  for (const [a, b] of sides(SHAFT)) {
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]),
      d = [(b[0] - a[0]) / run, (b[1] - a[1]) / run],
      // n points out of the tower.
      n = [-d[1], d[0]],
      at = (t, out) => [a[0] + d[0] * t + n[0] * out, a[1] + d[1] * t + n[1] * out],
      post = (t0, t1) => upright([at(t0, 0), at(t1, 0), at(t1, -PIER), at(t0, -PIER)], SLOTS, HEAD)
    // The open level: a pier at the corner, then four fins with five slots between them.
    const slot = (run - PIER * 2 - FIN * 4) / 5
    post(0, PIER)
    for (let i = 0; i < 4; i++) post(PIER + slot + i * (slot + FIN), PIER + (i + 1) * (slot + FIN))
    // A strip of coloured panels just inside each edge.
    for (const [k, t] of [0.12, run - 0.34].entries())
      for (let y = PANELS, i = k; y + 0.5 < SLOTS; y += 0.5, i++)
        kit.strip(at(t, 0.02), at(t + 0.22, 0.02), y + 0.03, y + 0.47, COLOURS[i % 3])
  }
}
