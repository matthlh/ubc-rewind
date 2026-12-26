import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { closest, inside, readBuildings, Walls } from '../public/walk/campus.js'
import { Land } from '../public/walk/land.js'
import { clear, compass, doorOf, said, standAt } from '../public/walk/spots.js'
import { GAGS } from '../public/walk/gags.js'

const read = name => JSON.parse(readFileSync(new URL(`../public/campuses/${name}.json`, import.meta.url)))
const data = read('ubcv.spots'),
  world = read('ubcv.world'),
  buildings = readBuildings(read('ubcv'), world, read('ubcv.scan')),
  byId = new Map(buildings.map(b => [b.id, b]))
const unpack = name => {
  const b = gunzipSync(readFileSync(new URL(`../public/campuses/ubcv.${name}.gz`, import.meta.url)))
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
const land = new Land(unpack('ground'), unpack('far'), unpack('trees')),
  walls = new Walls(buildings, land.trees),
  project = (lng, lat) => [(lng - world.origin[0]) * world.scale[0], (world.origin[1] - lat) * world.scale[1]]
// The game sets doors into the nearest wall while it builds the campus. Same here, without the drawing.
for (const [x, z, main, id] of world.doors) {
  const b = byId.get(id),
    w = b && b.walls.map(w => ({ w, ...closest(w, x, z) })).sort((p, q) => p.d - q.d)[0]
  if (w && w.d < 6) b.doors.push({ x: w.x, z: w.z, nx: w.w.nx, nz: w.w.nz, main: Boolean(main), wall: w.w })
}
const words = data.places.flatMap(p => p.lines.flatMap(l => said(l)))
const SENSITIVE =
  /Longhouse|Residential School|Museum of Anthropology|First Nations|Saltwater|leləm̓|həm̓ləsəm̓|q̓ələχən|Hospice|Counselling|Child Care|RCMP|Chapel/

test('there is plenty to read', () => {
  assert.ok(data.places.length >= 60, `${data.places.length} places`)
  const lines = data.places.reduce((n, p) => n + p.lines.length, 0)
  assert.ok(lines >= 220, `${lines} lines`)
  for (const p of data.places) assert.ok(p.lines.length >= 2, p.id)
  assert.equal(new Set(data.places.map(p => p.id)).size, data.places.length)
})

test('every place is a real building with a door, or a real spot on campus', () => {
  const xs = buildings.flatMap(b => b.box.slice(0, 2)),
    zs = buildings.flatMap(b => b.box.slice(2))
  for (const p of data.places) {
    if (p.building) {
      const b = byId.get(p.building)
      assert.ok(b, `${p.id}: no building ${p.building}`)
      assert.equal(b.name, p.official, p.id)
      assert.ok(doorOf(p, b, project), `${p.id} has no door`)
    } else {
      const [x, z] = project(...p.at)
      assert.ok(
        x > Math.min(...xs) - 400 &&
          x < Math.max(...xs) + 400 &&
          z > Math.min(...zs) - 400 &&
          z < Math.max(...zs) + 400,
        p.id,
      )
      assert.ok(land.at(x, z) > 1, `${p.id} is in the sea`)
    }
  }
})

test('things that stand on the ground have room, and never land inside a building', () => {
  const game = { buildings, walls },
    put = []
  for (const p of data.places) {
    if (p.building && p.kind === 'talk') continue
    const s = standAt(
      p,
      p.building && doorOf(p, byId.get(p.building), project),
      project,
      game,
      p.kind === 'review' ? 0.85 : 1.1,
    )
    assert.ok(!buildings.some(b => inside(b, s.x, s.z)), `${p.id} is inside a building`)
    assert.ok(clear(s.x, s.z, 0.5, game), `${p.id} has no room`)
    for (const o of put) assert.ok(Math.hypot(o.x - s.x, o.z - s.z) > 2.2, `${p.id} is on top of ${o.id}`)
    put.push({ ...s, id: p.id })
    if (p.at) {
      const [x, z] = project(...p.at)
      assert.ok(Math.hypot(x - s.x, z - s.z) < 26, `${p.id} ended up far away`)
    }
    if (p.id === 'cairn') {
      const [x, z] = project(-123.25068, 49.2622)
      assert.ok(Math.hypot(x - s.x, z - s.z) < 0.1, 'the cairn stands where the real one does')
    }
  }
})

test('no line is used twice, and none is too long', () => {
  const whole = data.places.flatMap(p => p.lines.map(l => said(l).join(' ').toLowerCase()))
  assert.equal(new Set(whole).size, whole.length)
  for (const w of words) {
    assert.ok(w.length <= 200, `${w.length}: ${w}`)
    assert.ok(w.trim() === w && w.length > 1, w)
  }
})

test('each line has what its kind needs', () => {
  for (const p of data.places) {
    assert.ok(['talk', 'board', 'review', 'gag'].includes(p.kind), p.id)
    if (p.kind === 'gag') {
      assert.ok(GAGS[p.gag], `${p.id}: no gag ${p.gag}`)
    }
    for (const l of p.lines) {
      if (l.type === 'talk') assert.ok(l.say.length > 1 && l.say.length < 7, p.id)
      else if (l.type === 'sign') assert.ok(l.title && l.text, p.id)
      else if (l.type === 'review') assert.ok(l.stars >= 1 && l.stars <= 5 && l.text && l.from, p.id)
      else if (l.type === 'quote')
        assert.ok(l.text && l.by && /^https:\/\//.test(l.url), `${p.id}: a real quote needs text, by and url`)
      else assert.equal(l.type, 'fact', `${p.id}: unknown kind of line ${l.type}`)
      if (l.type !== 'quote') assert.ok(!l.by && !l.url, `${p.id}: only real quotes are credited to someone`)
    }
    if (p.kind === 'review')
      assert.ok(
        p.lines.every(l => l.type === 'review' || l.type === 'quote'),
        p.id,
      )
  }
})

test('links are https, and made-up lines never claim a source for their words', () => {
  for (const p of data.places)
    if (p.source) {
      assert.ok(p.source.label, p.id)
      assert.equal(new URL(p.source.url).protocol, 'https:')
    }
  for (const w of words) assert.doesNotMatch(w, /reddit|r\/ubc|u\/\w|ubyssey|https?:/i)
})

test('sensitive places have no jokes, and nothing silly stands beside them', () => {
  const quiet = new Set(data.leaveAlone),
    jokes = p => p.lines.some(l => l.type !== 'fact')
  for (const b of buildings)
    if (/Longhouse|Residential School|Museum of Anthropology|Saltwater|leləm̓|House of Learning/.test(b.name))
      assert.ok(quiet.has(b.id), `${b.name} should be on the leaveAlone list`)
  for (const p of data.places.filter(jokes)) {
    assert.ok(!quiet.has(p.building), p.id)
    assert.doesNotMatch(p.official ?? '', SENSITIVE)
    const [x, z] = p.at ? project(...p.at) : (d => [d.x, d.z])(doorOf(p, byId.get(p.building), project))
    for (const at of data.leaveAloneAt) {
      const [a, b] = project(...at)
      assert.ok(Math.hypot(a - x, b - z) > 25, `${p.id} is too close to ${at}`)
    }
    for (const id of quiet)
      for (const w of byId.get(id).walls)
        assert.ok(closest(w, x, z).d > 15, `${p.id} is too close to ${byId.get(id).name}`)
  }
  for (const w of words)
    assert.doesNotMatch(
      w,
      /musqueam|indigenous|first nations|reconciliation|residential school|totem pole|protest|strike|died|suicide|assault/i,
    )
})

test('directions read the right way round', () => {
  assert.equal(compass(0, -10), 'north')
  assert.equal(compass(10, 0), 'east')
  assert.equal(compass(0, 10), 'south')
  assert.equal(compass(-10, -10), 'northwest')
})
