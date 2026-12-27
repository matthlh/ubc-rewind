// Where everything goes in the two water features on University Boulevard: the Martha Piper Fountain and the stormwater
// terraces. No drawing here, so tests can run it. docs/BUILDING.md says what was measured and what is a guess.

// Main Mall runs 28.3° off north, and both of these line up with it. So they are laid out on a plan where up is along the
// mall: right and down from the middle of the fountain, in metres. That is also how UBC's photo of it from above is turned.
export const TURN = (28.3 * Math.PI) / 180
export const MIDDLE = { x: -21.35, z: 78.05 }
const cos = Math.cos(TURN),
  sin = Math.sin(TURN)
export const out = (right, down) => [MIDDLE.x + right * cos + down * sin, MIDDLE.z - right * sin + down * cos]
export const plan = (x, z) => [(x - MIDDLE.x) * cos - (z - MIDDLE.z) * sin, (x - MIDDLE.x) * sin + (z - MIDDLE.z) * cos]
const deg = Math.PI / 180
// Angles go clockwise from the top of the plan.
export const around = (r, a) => out(Math.sin(a) * r, -Math.cos(a) * r)

/* ---------- The Martha Piper Fountain ---------- */
export const POOL = 9.13 // to the edge of the water
export const RIM = 10.5 // to the outside of the seat
export const LIP = 9.4 // to the outside of the bare edge the water spills over
export const SEAT = 0.5 // how high the seat is
export const WATER = 0.43
export const WADE = 0.22 // how high the floor of the pool is
// The seat stops here, and the letters stand behind the bare edge.
export const GAP = [19 * deg, 108 * deg]
// A separate curved bench outside the gap, and where its concrete half turns to wood.
export const BENCH = { from: 34 * deg, mid: 62 * deg, to: 88 * deg, near: 10.75, far: 11.75, high: 0.45 }
export const RING = { right: 3.97, down: 1.61, r: 1.88, wide: 0.3 }
export const NAME = { text: 'THE UNIVERSITY OF BRITISH COLUMBIA', r: 8, middle: 63 * deg, high: 0.36 }
const inGap = a => a > GAP[0] && a < GAP[1]
const angle = (right, down) => (Math.atan2(right, -down) + Math.PI * 2) % (Math.PI * 2)
// Three arcs, seen from above as dark slots in the floor of the pool. How many jets are in each is a guess from photos.
const arc = (r, a, b, n, high) =>
  Array.from({ length: n }, (_, i) => {
    const t = (a + ((b - a) * i) / (n - 1)) * deg
    return { right: Math.sin(t) * r, down: -Math.cos(t) * r, high }
  })
export const JETS = [...arc(6.2, 2, -129, 15, 0.95), ...arc(3.95, -52, 78, 10, 0.95), ...arc(2.45, -43, -190, 5, 1.6)]
// How high the top of it is here, or 0 beside it. For standing on.
export function rimAt(x, z) {
  const [right, down] = plan(x, z),
    r = Math.hypot(right, down)
  if (r > BENCH.far) return 0
  const a = angle(right, down)
  if (r < POOL) return WADE
  if (inGap(a)) {
    if (r < LIP) return WATER
    return r > BENCH.near && a > BENCH.from && a < BENCH.to ? BENCH.high : 0
  }
  return r < RIM ? SEAT : 0
}
// What you bump into: [x, z, radius, how high it is].
export function rimPosts() {
  const list = []
  for (let a = 0; a < Math.PI * 2; a += 0.045)
    list.push(inGap(a) ? [...around(LIP - 0.2, a), 0.2, WATER] : [...around(RIM - 0.35, a), 0.35, SEAT])
  for (let a = BENCH.from; a <= BENCH.to; a += 0.045)
    list.push([...around((BENCH.near + BENCH.far) / 2, a), 0.45, BENCH.high])
  return list
}

/* ---------- The stormwater terraces ---------- */
// Tall grasses down the south side, a run of small pools beside them, each a step lower than the last, and concrete seats
// along the north side. from and to are how far east of the fountain, and each pool is one step.
const STEP = 6
export const TERRACE = { north: -5.35, pools: -4.3, bank: -0.35, south: 6.3 }
const run = (from, n) => Array.from({ length: n }, (_, i) => ({ from: from + i * STEP, to: from + (i + 1) * STEP }))
// A path cuts across between the two runs.
export const RUNS = [run(65.2, 2), run(91.2, 13)]
export const STEPS = RUNS.flat()
const box = (a, b, c, d) => [out(a, c), out(b, c), out(b, d), out(a, d), out(a, c)].flat()
export const pools = () => STEPS.map(s => box(s.from, s.to, TERRACE.pools, TERRACE.bank))
// The water in each pool: just over the ground under it, and always higher than the next one down the hill.
export function levels(at) {
  return RUNS.flatMap(list => {
    let below = -Infinity
    return list
      .toReversed()
      .map(({ from, to }) => {
        let high = -Infinity
        for (let r = from; r <= to; r += 0.5)
          for (let d = TERRACE.pools; d <= TERRACE.bank; d += 0.5) high = Math.max(high, at(...out(r, d)))
        return (below = Math.max(below + 0.05, high + 0.05))
      })
      .toReversed()
  })
}
export const inPool = (x, z) => {
  const [right, down] = plan(x, z)
  return down > TERRACE.pools && down < TERRACE.bank && STEPS.some(s => right > s.from && right < s.to)
}
