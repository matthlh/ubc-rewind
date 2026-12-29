// Which lamps light which bit of campus, packed into one picture the shaders can read. No drawing here. lamps.js draws with it.
//
// Campus is cut into squares. The first `rows` rows of the picture have one pixel per square: the numbers of the lamps nearest
// its middle, or -1. The rows below have one pixel per lamp: where it is.

// How far a lamp's light goes, in metres.
export const REACH = 19
// The size of a square, in metres, and how many lamps it can name. A pixel has four numbers.
export const CELL = 6,
  NEAREST = 4

// lamps: [x, y, z] of each bulb. Gives { data, wide, high, rows, x0, z0 }: four numbers for each of wide x high pixels, how many
// rows are squares, and the corner the squares start from.
export function lampGrid(lamps) {
  const xs = lamps.map(p => p[0]),
    zs = lamps.map(p => p[2]),
    low = list => (list.length ? Math.floor(Math.min(...list) - REACH) : 0),
    span = (list, from) => (list.length ? Math.ceil((Math.max(...list) + REACH - from) / CELL) : 1),
    x0 = low(xs),
    z0 = low(zs),
    wide = span(xs, x0),
    rows = span(zs, z0),
    high = rows + Math.max(1, Math.ceil(lamps.length / wide)),
    data = new Float32Array(wide * high * 4).fill(-1),
    // From the middle of a square to its corner.
    corner = CELL * Math.SQRT1_2,
    near = Array.from({ length: wide * rows }, () => [])
  lamps.forEach(([x, y, z], n) => {
    data.set([x, y, z, 0], (rows * wide + n) * 4)
    const spread = Math.ceil(REACH / CELL) + 1,
      ci = Math.floor((x - x0) / CELL),
      cj = Math.floor((z - z0) / CELL)
    for (let j = Math.max(0, cj - spread); j <= Math.min(rows - 1, cj + spread); j++)
      for (let i = Math.max(0, ci - spread); i <= Math.min(wide - 1, ci + spread); i++) {
        const d = Math.hypot(x0 + (i + 0.5) * CELL - x, z0 + (j + 0.5) * CELL - z)
        if (d < REACH + corner) near[j * wide + i].push([d, n])
      }
  })
  near.forEach((list, at) => {
    list.sort((a, b) => a[0] - b[0])
    list.slice(0, NEAREST).forEach(([, n], k) => (data[at * 4 + k] = n))
  })
  return { data, wide, high, rows, x0, z0 }
}
