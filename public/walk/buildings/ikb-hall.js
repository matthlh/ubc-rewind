// Tracery, copings and finials on the library's west elevation. The square-on view listed in BUILDING.md
// shows six lights, with the middle pair branching differently from the two pairs beside them.
import { across, arch, CAP, CUT, dressed, block } from './ikb-stone.js'
import { rect, sides } from './kit.js'

export function greatWindow(kit, mid, w, { spring, y1 }) {
  const outer = arch({ half: 2, spring, top: y1 }),
    inner = arch({ half: 2, spring: spring - 0.72, top: y1 - 0.83 }),
    bar = (x, y, u, v, width = 0.095) => kit.bar([mid + x, w - 0.09, y], [mid + u, w - 0.09, v], 0.18, width, CAP)
  // A continuous outer moulding, a second arch and narrow lights between the two.
  const xs = across(2)
  for (let i = 1; i < xs.length; i++) {
    const l = xs[i - 1],
      r = xs[i]
    kit.bar([mid + l, w + 0.07, outer(l) + 0.08], [mid + r, w + 0.07, outer(r) + 0.08], 0.22, 0.18, CAP)
    bar(l, inner(l), r, inner(r), 0.17)
    if (i < xs.length - 1 && Math.abs(Math.abs(r) - 5 / 3) > 0.001) bar(r, inner(r), r, outer(r))
  }
  bar(0, spring - 0.55, 0, inner(0))
  for (const way of [-1, 1]) {
    const x = (way * 5) / 3
    bar(x, spring - 0.55, x, outer(x))
    bar(x, spring - 0.55, 2 * way, spring - 0.9)
    bar(x, spring - 0.55, (4 * way) / 3, spring - 0.9)
    bar(0, spring - 0.55, way * 0.86, spring + 0.39)

    bar(way / 3, spring - 0.2, way / 3, inner(way / 3))
    bar(way / 3, spring + 0.2, (2 * way) / 3, spring - 0.16)
  }
}

export function pinnacle(kit, s, w, y, r) {
  const ring = rect(s - r, s + r, w - r, w + r)
  block(kit, ring, y, y + 0.43, dressed, CUT)
  kit.box(s - r - 0.045, s + r + 0.045, w - r - 0.045, w + r + 0.045, y + 0.43, y + 0.54, CAP)
  for (const [a, b] of sides(ring))
    kit.face(
      [
        [...a, y + 0.54],
        [...b, y + 0.54],
        [s, w, y + 1.18],
      ],
      CAP,
    )
}

// The two raking courses and the small polygonal stone lantern at their meeting point.
export function gable(kit, mid, w, half, eave, peak) {
  for (const way of [-1, 1]) {
    for (const drop of [0.18, 1.05]) {
      kit.bar([mid, w + 0.18, peak + 0.3 - drop], [mid + way * half, w + 0.18, eave - drop], 0.36, 0.14, CAP)
    }
    kit.bar(
      [mid + way * half, w + 0.16, eave - 0.18],
      [mid + way * (half + 0.8), w + 0.16, eave - 0.18],
      0.33,
      0.18,
      CAP,
    )
  }
  const ring = r =>
    Array.from({ length: 8 }, (_, i) => [
      mid + Math.sin((i * Math.PI) / 4) * r,
      w + 0.32 + Math.cos((i * Math.PI) / 4) * r,
    ])
  block(kit, ring(0.44), peak - 1.85, peak + 0.24, dressed, CUT)
  for (const y of [peak - 1.85, peak - 0.48, peak + 0.24]) kit.slab(ring(0.55), y, y + 0.14, CAP)
  for (const [a, b] of sides(ring(0.53))) {
    kit.face(
      [
        [...a, peak + 0.38],
        [...b, peak + 0.38],
        [mid, w + 0.32, peak + 0.94],
      ],
      CAP,
    )
    kit.strip(a, b, peak - 0.29, peak + 0.14, CUT)
  }
}
