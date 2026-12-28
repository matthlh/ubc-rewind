// Where the game leaves the ground alone: every work by an Indigenous artist, and the buildings no board may stand beside.
// Nobody can draw or set anything down within 25 m of these. The server checks it too, so this is a plain list and not
// worked out from landmarks-data.js. test/quiet.test.mjs fails if a new work is missing here.
export const KEEP = 25
// [x, z] of each work, in metres.
export const WORKS = [
  [262.2, 604.6],
  [262.2, 604.6],
  [100, 13.5],
  [-91.5, -535.1],
  [7.3, 870.3],
  [-521.2, -369.5],
  [-568.7, -401.8],
  [-8.3, -334.3],
  [848.1, 567.3],
  [738.7, 485.9],
  [263.3, -180.3],
  [267.1, -173.3],
  [270.9, -166.2],
  [274.8, -159.2],
  [278.6, -152.2],
  [282.4, -145.2],
  [286.2, -138.2],
  [290.1, -131.1],
  [293.9, -124.1],
  [297.7, -117.1],
  [-329.4, 41.1],
  [-596.8, -394],
  [-584.4, -394.3],
  [-582, -401.6],
  [-590.2, -403.1],
  [-606.2, -410.8],
  [-614, -392.7],
  [451.1, -101.3],
  [1268.8, 100.5],
  [1286.1, 106.1],
  [1291.1, 95.4],
  [262.2, 604.8],
  [100.2, 13.3],
  [-8, -333.9],
  [-91.5, -535.2],
  [7.3, 870.2],
  [82.1, -275.3],
]
// [x, z, radius] around each building.
export const PLACES = [
  [-90.2, -165.1, 18],
  [-516.8, -437.2, 103],
  [-337.1, -2.6, 58],
  [289.2, -411, 30],
  [206.8, -367.3, 31],
  [304, -555.5, 25],
  [332.5, -452.1, 30],
  [324.5, -516.1, 27],
  [69.9, 696.7, 32],
  [56, 953.1, 57],
  [93.5, 760.4, 47],
]

// How far this is from the edge of the nearest quiet area. Below 0 is inside one.
export function room(x, z) {
  let least = Infinity
  for (const [a, b] of WORKS) least = Math.min(least, Math.hypot(a - x, b - z) - KEEP)
  for (const [a, b, r] of PLACES) least = Math.min(least, Math.hypot(a - x, b - z) - r - KEEP)
  return least
}
export const quiet = (x, z) => room(x, z) < 0
