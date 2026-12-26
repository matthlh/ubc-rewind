// The 99 B-Line's real route through campus, from OpenStreetMap (ODbL: credit is required).
//   node scripts/build-bus.mjs            asks OpenStreetMap
//   node scripts/build-bus.mjs saved.json uses an answer saved earlier
import { readFile, writeFile } from 'node:fs/promises'

const root = new URL('..', import.meta.url)
const { origin, scale } = JSON.parse(await readFile(new URL('public/campuses/ubcv.world.json', root), 'utf8'))
const query = '[out:json][timeout:50];relation["route"="bus"]["ref"="99"](49.24,-123.27,49.28,-123.10);out geom;'
const ask = async () => {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
    headers: { 'user-agent': 'campus-map-build/1.0' },
  })
  if (!r.ok) throw new Error(`OpenStreetMap said ${r.status}. Wait a minute and try again.`)
  return r.json()
}
const { elements } = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : await ask()
const put = p => [(p.lon - origin[0]) * scale[0], (origin[1] - p.lat) * scale[1]]
// The drawn ground is exact this far out. The bus appears and leaves here, among the trees.
const EDGE = 1470

function leg(to) {
  const r = elements.find(e => e.tags.to === to)
  if (!r) throw new Error(`No 99 going to ${to}`)
  let line = []
  for (const m of r.members) {
    if (m.type !== 'way' || !m.geometry) continue
    let g = m.geometry.map(put)
    const end = line.at(-1),
      off = p => Math.hypot(p[0] - end[0], p[1] - end[1])
    // Ways can be drawn against the way the bus drives them.
    if (end && off(g.at(-1)) < off(g[0])) g = g.reverse()
    line.push(...(end && off(g[0]) < 0.5 ? g.slice(1) : g))
  }
  const near = line.map(([x]) => x < EDGE)
  line = line.slice(near.indexOf(true), near.lastIndexOf(true) + 1)
  const stops = r.members
    .filter(m => m.type === 'node' && /platform/.test(m.role))
    .map(put)
    .filter(([x]) => x < EDGE)
  const round = list => list.map(p => p.map(v => Math.round(v * 10) / 10))
  return { line: round(line), stops: round(stops) }
}
const out = {
  credit: '© OpenStreetMap contributors, ODbL',
  in: leg('UBC'),
  out: leg('Commercial-Broadway Station'),
}
await writeFile(new URL('public/campuses/ubcv.bus.json', root), `${JSON.stringify(out)}\n`)
for (const k of ['in', 'out']) {
  const l = out[k].line
  const gaps = l.slice(1).map((p, i) => Math.hypot(p[0] - l[i][0], p[1] - l[i][1]))
  console.log(
    k,
    l.length,
    'points',
    Math.round(gaps.reduce((a, b) => a + b)),
    'm, biggest step',
    Math.round(Math.max(...gaps)),
    'stops',
    out[k].stops,
    'from',
    l[0],
    'to',
    l.at(-1),
  )
}
