import test from 'node:test'
import assert from 'node:assert/strict'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { closest, inside, readBuildings, Walls } from '../public/walk/buildings/campus.js'
import { Land } from '../public/walk/ground/land.js'
import { clear, compass, doorOf, embedOf, postOf, searchFor, standAt } from '../public/walk/play/spots.js'
import { TOYS } from '../public/walk/play/toys.js'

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
const SENSITIVE =
  /Longhouse|Residential School|Museum of Anthropology|First Nations|Saltwater|leləm̓|həm̓ləsəm̓|q̓ələχən|Hospice|Counselling|Child Care|RCMP|Chapel/

test('every spot is a board or a toy, and has what it needs', () => {
  assert.ok(data.places.length >= 60, `${data.places.length} places`)
  assert.equal(new Set(data.places.map(p => p.id)).size, data.places.length)
  for (const p of data.places) {
    assert.ok(['door', 'board', 'toy'].includes(p.kind), p.id)
    if (p.kind === 'toy') assert.ok(TOYS[p.toy], `${p.id}: no toy ${p.toy}`)
    else {
      assert.ok(p.search, `${p.id} has nothing to search for`)
      for (const post of p.posts) assert.equal(postOf(post), post, `${p.id}: ${post}`)
    }
    if (p.read) assert.ok(p.read.label && new URL(p.read.url).protocol === 'https:', p.id)
    // Only addresses of real posts. No words of our own dressed up as somebody's.
    assert.ok(!p.lines && !p.quote, p.id)
  }
})

test('only r/UBC posts can be pinned', () => {
  const clean = 'https://www.reddit.com/r/UBC/comments/abc123/a_title/'
  assert.equal(postOf(' https://old.reddit.com/r/ubc/comments/abc123/a_title/?utm_source=share#x '), clean)
  assert.equal(postOf('https://reddit.com/r/UBC/comments/abc123'), 'https://www.reddit.com/r/UBC/comments/abc123/_/')
  assert.equal(postOf(`${clean}def4567/`), `${clean}def4567/`)
  for (const bad of [
    '',
    'hello',
    'javascript:alert(1)',
    'http://www.reddit.com/r/UBC/comments/abc123/a/',
    'https://www.reddit.com/r/UBC/s/AbCdEf',
    'https://www.reddit.com/r/other/comments/abc123/a/',
    'https://www.reddit.com.evil.example/r/UBC/comments/abc123/a/',
    'https://evil.example/r/UBC/comments/abc123/a/',
    'https://www.reddit.com@evil.example/r/UBC/comments/abc123/a/',
    'https://www.reddit.com/r/UBC/comments/abc123/a/b/c/d',
  ])
    assert.equal(postOf(bad), null, bad)
  assert.equal(new URL(embedOf(clean)).origin, 'https://embed.reddit.com')
  assert.equal(new URL(searchFor('Buchanan & co')).searchParams.get('q'), 'Buchanan & co')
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
    if (p.building && p.kind === 'door') continue
    const s = standAt(p, p.building && doorOf(p, byId.get(p.building), project), project, game, 1.1)
    assert.ok(!buildings.some(b => inside(b, s.x, s.z)), `${p.id} is inside a building`)
    assert.ok(clear(s.x, s.z, 0.5, game), `${p.id} has no room`)
    for (const o of put) assert.ok(Math.hypot(o.x - s.x, o.z - s.z) > 2.2, `${p.id} is on top of ${o.id}`)
    put.push({ ...s, id: p.id })
    if (p.at) {
      const [x, z] = project(...p.at)
      assert.ok(Math.hypot(x - s.x, z - s.z) < 26, `${p.id} ended up far away`)
    }
    if (p.id === 'cairn') {
      const [x, z] = project(-123.2506636, 49.2622011)
      assert.ok(Math.hypot(x - s.x, z - s.z) < 0.1, 'the cairn stands where the real one does')
    }
  }
})

test('no board or toy stands at or beside a sensitive place', () => {
  const quiet = new Set(data.leaveAlone)
  for (const b of buildings)
    if (/Longhouse|Residential School|Museum of Anthropology|Saltwater|leləm̓|House of Learning/.test(b.name))
      assert.ok(quiet.has(b.id), `${b.name} should be on the leaveAlone list`)
  for (const p of data.places) {
    assert.ok(!quiet.has(p.building), p.id)
    assert.doesNotMatch(p.official ?? '', SENSITIVE)
    const [x, z] = p.at ? project(...p.at) : (d => [d.x, d.z])(doorOf(p, byId.get(p.building), project))
    for (const at of data.leaveAloneAt) {
      const [a, b] = project(...at)
      assert.ok(Math.hypot(a - x, b - z) > 25, `${p.id} is too close to ${at}`)
    }
    for (const l of LANDMARKS)
      if (l.nation) assert.ok(Math.hypot(l.x - x, l.z - z) > 25, `${p.id} is too close to ${l.name}`)
    for (const id of quiet)
      for (const w of byId.get(id).walls)
        assert.ok(closest(w, x, z).d > 15, `${p.id} is too close to ${byId.get(id).name}`)
  }
})

test('directions read the right way round', () => {
  assert.equal(compass(0, -10), 'north')
  assert.equal(compass(10, 0), 'east')
  assert.equal(compass(0, 10), 'south')
  assert.equal(compass(-10, -10), 'northwest')
})
