// The shape of the ground: heights every 2 m, turned into as few triangles as will do. Only sums, so a worker can do it.
export const GRID = 2049,
  STEP = 2,
  X0 = -1500,
  Z0 = -1300

// How far off the drawn ground may be, in metres, at each spot.
const slack = h => (x, z) => {
  const k = (((z - Z0) / STEP) | 0) * GRID + (((x - X0) / STEP) | 0),
    wood = x > 1500 || z > 1950 || z < -900
  // People walk on the beach, so the drawn sand has to match the real height. The open sea floor can be rough.
  if (h[k] < 6 && h[k] > -0.6 && x < 170 && z > -1040 && z < 1660) return 0.05
  return h[k] < 3 ? 0.8 : wood ? 0.9 : 0.06
}

// Fewer triangles where it is flat. Right-angled triangles are split until none is off by more than its share.
// The method is Evans, Kirkpatrick and Townsend's RTIN, as in Mapbox's Martini.
// The seabed is pushed well down, or from far away it flickers through the water.
export function groundMesh(h) {
  const errors = offBy(h),
    T = GRID - 1,
    slot = new Uint32Array(GRID * GRID),
    spots = new Uint32Array(GRID * GRID)
  let points = 0,
    n = 0,
    index = new Uint32Array(1 << 20)
  const point = (x, y) => {
    const k = y * GRID + x
    if (!slot[k]) {
      spots[points++] = k
      slot[k] = points
    }
    return slot[k] - 1
  }
  const split = (ax, ay, bx, by, cx, cy) => {
    const mx = (ax + bx) >> 1,
      my = (ay + by) >> 1
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && errors[my * GRID + mx] > 1) {
      split(cx, cy, ax, ay, mx, my)
      split(bx, by, cx, cy, mx, my)
      return
    }
    if (n + 3 > index.length) {
      const more = new Uint32Array(index.length * 2)
      more.set(index)
      index = more
    }
    const a = point(ax, ay),
      c = point(cx, cy),
      b = point(bx, by),
      // Diagonals come out facing both ways, so turn every triangle to face the sky.
      down = (cx - ax) * (by - ay) - (cy - ay) * (bx - ax) > 0
    index[n++] = a
    index[n++] = down ? b : c
    index[n++] = down ? c : b
  }
  split(0, 0, T, T, T, 0)
  split(T, T, 0, 0, 0, T)
  const position = new Float32Array(points * 3),
    normal = new Float32Array(points * 3)
  for (let p = 0, i = 0; p < points; p++, i += 3) {
    const k = spots[p],
      x = k % GRID,
      y = (k / GRID) | 0,
      a = h[x ? k - 1 : k] - h[x < T ? k + 1 : k],
      b = h[y ? k - GRID : k] - h[y < T ? k + GRID : k],
      l = Math.hypot(a, 2 * STEP, b)
    position[i] = x * STEP + X0
    position[i + 1] = h[k] < 0 ? h[k] * 12 : h[k]
    position[i + 2] = y * STEP + Z0
    normal[i] = a / l
    normal[i + 1] = (2 * STEP) / l
    normal[i + 2] = b / l
  }
  return { position, normal, index: index.slice(0, n) }
}
// How far off the ground would be if the longest side of a triangle were left straight there, or anywhere inside it.
// Every spot is the middle of exactly one such side, so go through them smallest triangles first.
function offBy(h) {
  const allow = slack(h),
    T = GRID - 1,
    errors = new Float32Array(GRID * GRID)
  const off = (k, a, b, x, y) => Math.abs((h[a] + h[b]) / 2 - h[k]) / allow(x * STEP + X0, y * STEP + Z0)
  // The worst of the spots d steps off, corner to corner, that are on the grid.
  const worstAround = (x, y, d) => {
    const k = y * GRID + x
    let worst = 0
    if (y && x) worst = Math.max(worst, errors[k - d * GRID - d])
    if (y && x < T) worst = Math.max(worst, errors[k - d * GRID + d])
    if (y < T && x) worst = Math.max(worst, errors[k + d * GRID - d])
    if (y < T && x < T) worst = Math.max(worst, errors[k + d * GRID + d])
    return worst
  }
  for (let s = 1; s < T; s *= 2) {
    const d = s >> 1
    // Sides that run along the grid. The triangles inside have their middles half a step off, corner to corner.
    for (let y = 0; y <= T; y += s) {
      const across = (y / s) % 2 === 0
      for (let x = across ? s : 0; x <= T; x += s * 2) {
        const k = y * GRID + x
        const e = across ? off(k, k - s, k + s, x, y) : off(k, k - s * GRID, k + s * GRID, x, y)
        errors[k] = d ? Math.max(e, worstAround(x, y, d)) : e
      }
    }
    // Sides that run corner to corner. Which corners depends on where the square sits in the one around it.
    for (let y = s, j = 0; y < T; y += s * 2, j++)
      for (let x = s, i = 0; x < T; x += s * 2, i++) {
        const k = y * GRID + x,
          c = (i + j) % 2 ? s * GRID - s : s * GRID + s
        errors[k] = Math.max(
          off(k, k - c, k + c, x, y),
          errors[k - s],
          errors[k + s],
          errors[k - s * GRID],
          errors[k + s * GRID],
        )
      }
  }
  return errors
}
