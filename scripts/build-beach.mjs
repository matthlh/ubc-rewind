// Wreck Beach: its four open trails, the toilets, and the logs and boulders lying on it.
//   node scripts/build-beach.mjs saved.json    run after build-homes.mjs. saved.json is OpenStreetMap's answer to the query
//                                              below, from https://overpass-api.de/api/interpreter
//   [out:json][bbox:49.238,-123.275,49.281,-123.215];(way["highway"];node["amenity"="toilets"];node["information"="board"];);out body geom;
//
// Trails and toilets: OpenStreetMap (ODbL: credit is required). Logs and boulders: anything 0.35 to 1.6 m high standing
// alone on the sand in the same 2016 laser scan as the ground. The tide has moved them since, but it is what was there that day.
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { gunzipSync, gzipSync } from 'node:zlib'
import { onMap } from '../public/walk/edge-logic.js'
import { onto } from '../public/walk/lines.js'

if (!process.argv[2]) throw new Error('Save the answer to the query at the top of this file first, then name the file.')
const SCANS = process.env.SCANS ?? `${homedir()}/Library/Caches/ubc-rewind`,
  folder = new URL('../public/campuses/', import.meta.url)
const {
  origin: [lng, lat],
  scale: [mx, mz],
  trees: surveyed,
} = JSON.parse(await readFile(new URL('ubcv.world.json', folder), 'utf8'))
const elements = JSON.parse(await readFile(process.argv[2], 'utf8')).elements,
  cm = v => Math.round(v * 100) / 100,
  at = p => [cm((p.lon - lng) * mx), cm((lat - p.lat) * mz)]
const way = id => {
  const w = elements.find(e => e.type === 'way' && e.id === Math.abs(id))
  if (!w) throw new Error(`OpenStreetMap no longer has way ${id}`)
  const l = w.geometry.map(at)
  return id < 0 ? l.reverse() : l
}
// From the top down. A minus sign means the map draws that way uphill. Widths are a guess: nobody has mapped them.
const trails = [
  [
    'Trail 3',
    1.9,
    [
      ['path', 1050453358],
      ['earth', 81997957],
      ['path', 1050453359],
    ],
  ],
  [
    'Trail 4',
    1.9,
    [
      ['path', 42840554],
      ['earth', 99981909],
      ['path', 42840555],
    ],
  ],
  [
    'Trail 6',
    2.2,
    [
      ['wood', -975723993],
      ['wood', -36812350],
    ],
  ],
  ['Trail 7', 1.9, [['earth', -36812355]]],
].map(([name, wide, parts]) => ({ name, wide, parts: parts.map(([kind, id]) => [kind, ...way(id).flat()]) }))

const W = 4097
async function grid(name) {
  const b = await readFile(`${SCANS}/${name}.npy`),
    from = 10 + b.readUInt16LE(8)
  return new Float32Array(b.buffer.slice(b.byteOffset + from, b.byteOffset + from + W * W * 4))
}
const [ground, surface] = await Promise.all(['dtm', 'dsm'].map(grid)),
  X0 = -1500,
  Z0 = -1300

/* ---------- Things lying on the beach ---------- */
const up = k => surface[k] - ground[k],
  logs = [],
  rocks = [],
  done = new Uint8Array(W * W)
for (let j = 290; j < 2930; j++)
  for (let i = 400; i < 1700; i++) {
    const start = j * W + i
    if (done[start] || !(up(start) > 0.35) || !(ground[start] > 0.7 && ground[start] < 5)) continue
    const list = [start]
    let high = 0,
      leafy = false
    done[start] = 1
    for (let n = 0; n < list.length && list.length < 400; n++) {
      const k = list[n]
      high = Math.max(high, up(k))
      for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) {
        const v = up(k + d)
        if (v > 1.6) leafy = true
        if (!done[k + d] && v > 0.35) {
          done[k + d] = 1
          list.push(k + d)
        }
      }
    }
    if (leafy || high > 1.6 || list.length < 2 || list.length > 90) continue
    // Which way it lies, and how long: the spread of its squares.
    const pts = list.map(k => [(k % W) + X0, ((k / W) | 0) + Z0]),
      [x, z] = [0, 1].map(c => pts.reduce((s, p) => s + p[c], 0) / pts.length)
    let xx = 0.08,
      zz = 0.08,
      xz = 0
    for (const [a, b] of pts) {
      xx += (a - x) ** 2 / pts.length
      zz += (b - z) ** 2 / pts.length
      xz += ((a - x) * (b - z)) / pts.length
    }
    const turn = Math.atan2(2 * xz, xx - zz) / 2,
      root = Math.sqrt(((xx - zz) / 2) ** 2 + xz * xz),
      long = Math.sqrt(12 * ((xx + zz) / 2 + root)),
      wide = Math.sqrt(12 * Math.max(0.08, (xx + zz) / 2 - root))
    if (!onMap(x, z)) continue
    if (long / wide > 1.5 && long > 2.5) logs.push([x, z, turn, Math.min(18, long), high].map(cm))
    else rocks.push([x, z, Math.min(1.6, wide / 2), high].map(cm))
  }

const spots = (test, more = () => []) =>
  elements
    .filter(e => e.type === 'node' && test(e.tags ?? {}))
    .map(e => [...at(e), ...more(e)])
    .filter(([x, z]) => onMap(x, z) && x < 0 && ground[(Math.round(z) - Z0) * W + Math.round(x) - X0] < 80)
const near = ([x, z]) =>
  trails.some(t =>
    t.parts.some(([, ...f]) => {
      for (let i = 0; i + 3 < f.length; i += 2) if (onto(f[i], f[i + 1], f[i + 2], f[i + 3], x, z).d < 60) return true
      return false
    }),
  )
const beach = {
  trails,
  toilets: spots(t => t.amenity === 'toilets').filter(near),
  boards: spots(t => t.information === 'board').filter(near),
  logs,
  rocks,
}
await writeFile(new URL('ubcv.beach.json', folder), JSON.stringify(beach))

// Scanned treetops over the paths, which would stand in your way. Stairs are cleared by offStairs in street.js.
const file = new URL('ubcv.trees.gz', folder),
  b = gunzipSync(await readFile(file)),
  trees = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
  keep = []
for (let i = 0; i < trees.length; i += 4) {
  const [x, z] = [trees[i] / 10, trees[i + 1] / 10]
  if (
    i / 4 < surveyed.length ||
    !trails.some(t =>
      t.parts.some(([kind, ...f]) => {
        for (let k = 0; kind === 'path' && k + 3 < f.length; k += 2)
          if (onto(f[k], f[k + 1], f[k + 2], f[k + 3], x, z).d < 2.2) return true
        return false
      }),
    )
  )
    keep.push(...trees.subarray(i, i + 4))
}
if (keep.length < trees.length)
  await writeFile(file, gzipSync(new Uint8Array(new Int16Array(keep).buffer), { level: 9 }))
console.log(
  `${logs.length} logs, ${rocks.length} boulders, ${beach.toilets.length} toilets, ${beach.boards.length} boards. ${(trees.length - keep.length) / 4} trees off the paths.`,
)
