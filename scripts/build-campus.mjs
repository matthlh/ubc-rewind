// Turns a university's open building data into the files the pages read, in public/campuses/:
//   <id>.json        buildings and forest, for both the walk and the map
//   <id>.map.json    lawns, trees, roads and water as the map draws them. The walk never asks for these
//   <id>.world.json  the same ground in far more detail, in metres, for the walk
//
//   npm run build:campus            builds every campus listed in campuses/sources.json
//   npm run build:campus -- ubcv    builds just one
// To add a campus: add an entry to campuses/sources.json, then run this.
import { readFile, writeFile } from 'node:fs/promises'

const root = new URL('..', import.meta.url)
const sources = JSON.parse(await readFile(new URL('campuses/sources.json', root), 'utf8'))
const only = process.argv[2]

const round = n => Math.round(n * 1e6) / 1e6
const get = async url => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  return (await res.json()).features.filter(f => f.geometry)
}

// Douglas-Peucker, in degrees. Keeps shapes recognisable at a fraction of the size.
function simplify(points, tolerance) {
  if (points.length < 5) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = points[a],
      [bx, by] = points[b]
    const dx = bx - ax,
      dy = by - ay,
      len2 = dx * dx + dy * dy
    let worst = 0,
      at = 0
    for (let i = a + 1; i < b; i++) {
      const [x, y] = points[i]
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy)
      if (d > worst) {
        worst = d
        at = i
      }
    }
    if (worst > tolerance) {
      keep[at] = 1
      stack.push([a, at], [at, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

function clean(geometry, tolerance = 0) {
  const line = pts =>
    simplify(
      pts.map(([x, y]) => [round(x), round(y)]),
      tolerance,
    )
  const poly = rings => rings.map(line).filter(r => r.length >= 4)
  const { type, coordinates: c } = geometry
  if (type === 'Polygon') return { type, coordinates: poly(c) }
  if (type === 'MultiPolygon') return { type, coordinates: c.map(poly).filter(p => p.length) }
  if (type === 'LineString') return { type, coordinates: line(c) }
  if (type === 'MultiLineString') return { type, coordinates: c.map(line) }
  return { type, coordinates: c.map(round) }
}

// 0 tall broadleaf, 1 small ornamental, 2 conifer, 3 slim broadleaf
function treeKind({ TAXA, TREE_TYPE }) {
  const name = (TAXA ?? '').trim()
  if (
    /^(Thuja|Pseudotsuga|Pinus|Tsuga|Picea|Cedrus|Chamaecyparis|Abies|Sequoia|Metasequoia|Cupressus|Taxus|Calocedrus|Cryptomeria|Larix)/.test(
      name,
    )
  )
    return 2
  if (
    /^(Acer (circinatum|palmatum|griseum|japonicum)|Prunus|Cornus|Styrax|Magnolia|Parrotia|Stewartia|Malus|Crataegus|Amelanchier|Pyrus|Syringa|Sorbus)/.test(
      name,
    )
  )
    return 1
  if (/^(Betula|Populus|Ginkgo|Liquidambar|Cercidiphyllum)|Fastigiata|Dawyck/.test(name)) return 3
  return !name && ['Coniferous', 'Evergreen', 'C'].includes(TREE_TYPE) ? 2 : 0
}

const collection = features => ({ type: 'FeatureCollection', features })
const shapes = (features, tolerance, props = () => ({})) =>
  collection(
    features
      .map(f => ({ type: 'Feature', properties: props(f), geometry: clean(f.geometry, tolerance) }))
      .filter(f => f.geometry.coordinates.length),
  )

for (const [id, src] of Object.entries(sources)) {
  if (only && only !== id) continue
  const url = path => src.base + path
  const layer = async key => (src.layers[key] ? get(url(src.layers[key])) : [])
  const [buildings, green, trees, roads, water, forest, hard, doors, pools] = await Promise.all(
    ['buildings', 'green', 'trees', 'roads', 'water', 'forest', 'hard', 'doors', 'pools'].map(layer),
  )

  const out = {
    id,
    name: src.name,
    short: src.short,
    view: src.view,
    credit: src.credit,
    buildings: collection(
      buildings
        .filter(f => f.properties.CONSTR_STATUS === 'Complete')
        .map(f => {
          const p = f.properties
          const fix = src.corrections?.[p.BLDG_UID] ?? {}
          const year = fix.year ?? (p.OCCU_DATE ? Number(p.OCCU_DATE.slice(0, 4)) : null)
          return {
            type: 'Feature',
            properties: {
              id: p.BLDG_UID,
              name: fix.name ?? p.NAME,
              code: p.BLDG_CODE ?? '',
              year,
              height: Math.round((p.BLDG_HEIGHT || (p.MAX_FLOORS || 2) * 3.6) * 10) / 10,
              use: p.BLDG_USAGE ?? 'Other',
              // Private homes stay on the map but never ask strangers for photos.
              home: p.BLDG_USAGE === 'Housing',
              area: p.GBA ?? 0,
              built: p.CONSTR_TYPE ?? 'Other',
              floors: p.MAX_FLOORS || Math.max(1, Math.round((p.BLDG_HEIGHT || 7) / 3.8)),
            },
            geometry: clean(f.geometry, 0.000002),
          }
        }),
    ),
    forest: shapes(forest, 0.00003),
  }
  const drawn = {
    green: shapes(
      green.filter(
        f =>
          ['Lawn', 'Field', 'Farm', 'Wild', 'Garden'].includes(f.properties.LSSOFT_TYPE) &&
          f.properties['SHAPE.AREA'] > 120,
      ),
      0.000012,
    ),
    trees: trees.map(f => f.geometry.coordinates.map(n => Math.round(n * 1e5) / 1e5)),
    roads: shapes(roads, 0.00001, f => ({ name: f.properties.ROADNAME ?? f.properties.NAME ?? '' })),
    water: shapes(water, 0.00003),
  }
  const save = async (name, value) => {
    const text = JSON.stringify(value)
    await writeFile(new URL(`public/campuses/${name}.json`, root), text)
    return `${name} ${Math.round(text.length / 1024)} KB`
  }
  const sizes = [await save(id, out), await save(`${id}.map`, drawn)]
  // The walk needs far more ground detail than the map, in metres from the campus centre.
  // x runs east and z runs south, which is how three.js lays out a floor.
  const [lng0, lat0] = src.view.center
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180),
    mz = 110574
  const metre = n => Math.round(n * 10) / 10
  const at = ([lng, lat]) => [metre((lng - lng0) * mx), metre((lat0 - lat) * mz)]
  const flat = (features, kind) =>
    features.flatMap(f => {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
      const rings = polys.map(p => p.map(ring => simplify(ring.map(at), 0.12).flat()).filter(ring => ring.length >= 8))
      return rings.filter(p => p.length).map(p => [kind(f.properties), ...p])
    })
  const world = {
    origin: [lng0, lat0],
    scale: [mx, mz],
    hard: flat(hard, p =>
      p.LS_CLASS === 'gravel'
        ? 'gravel'
        : ({ Road: 'road', Driveway: 'road', Parking: 'road', Pedestrian: 'path', Concrete: 'concrete' }[
            p.LSHARD_TYPE
          ] ?? 'path'),
    ),
    soft: flat(
      green,
      p => ({ Lawn: 'lawn', Field: 'lawn', Wild: 'wild', Farm: 'bed', Garden: 'bed' })[p.LSSOFT_TYPE] ?? 'bed',
    ),
    pools: flat(pools, () => 'water'),
    trees: trees.map(f => {
      const p = f.properties,
        kind = treeKind(p),
        h = Number(p.THEIGHT)
      return [...at(f.geometry.coordinates), h >= 2 && h < 65 ? metre(h) : 0, kind]
    }),
    doors: doors
      .filter(f => f.properties.ENTRANCE_TYPE !== 'Exit')
      .map(f => [
        ...at(f.geometry.coordinates),
        f.properties.ENTRANCE_TYPE.startsWith('Main') ? 1 : 0,
        f.properties.BLDG_UID,
      ]),
  }
  sizes.push(await save(`${id}.world`, world))
  console.log(out.buildings.features.length, 'buildings:', sizes.join(', '))
}
