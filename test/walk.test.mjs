import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import WebSocket from 'ws'
import { createApp } from '../server.mjs'
import { inside, readBuildings, Walls } from '../public/walk/campus.js'
import { gunzipSync } from 'node:zlib'
import { Land } from '../public/walk/land.js'
import { equipment, heading, KIND, roofing } from '../public/walk/roof.js'
import { offRoads, offStairs } from '../public/walk/street.js'

const read = name => JSON.parse(readFileSync(new URL(`../public/campuses/${name}.json`, import.meta.url)))
const world = read('ubcv.world'),
  buildings = readBuildings(read('ubcv'), world, read('ubcv.scan'), read('ubcv.roofs'))
const unpack = name => {
  const b = gunzipSync(readFileSync(new URL(`../public/campuses/ubcv.${name}.gz`, import.meta.url)))
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
const land = new Land(unpack('ground'), unpack('far'), unpack('trees')),
  walls = new Walls(buildings, land.trees)
const random = (
  s => () =>
    (s = (s * 16807) % 2147483647) / 2147483647
)(42)

test('nobody can walk or run through a wall', () => {
  let bumped = 0
  for (const b of buildings)
    for (let k = 0; k < 6; k++) {
      // Start just outside a wall and run at it from a random angle.
      const w = b.walls[Math.floor(random() * b.walls.length)],
        pos = { x: (w.a.x + w.b.x) / 2 + w.nx * 3, z: (w.a.y + w.b.y) / 2 + w.nz * 3 }
      if (buildings.some(o => inside(o, pos.x, pos.z))) continue
      const turn = (random() - 0.5) * 1.6,
        dx = -w.nx * Math.cos(turn) + w.nz * Math.sin(turn),
        dz = -w.nz * Math.cos(turn) - w.nx * Math.sin(turn)
      for (let i = 0; i < 60; i++) walls.step(pos, dx * 0.2, dz * 0.2, 0.38, buildings, 2026)
      const through = buildings.find(o => inside(o, pos.x, pos.z))
      assert.ok(!through, `walked into ${through?.name} from beside ${b.name}`)
      bumped++
    }
  assert.ok(bumped > 1000, `only ${bumped} tries`)
})

test('a building only blocks you once it has been built', () => {
  const nest = buildings.find(b => b.name === 'AMS Student Nest'),
    w = [...nest.walls].sort((p, q) => q.len - p.len)[0]
  const at = { x: (w.a.x + w.b.x) / 2 + w.nx * 3, z: (w.a.y + w.b.y) / 2 + w.nz * 3 }
  assert.equal(walls.look(at.x, at.z, -w.nx, -w.nz, 10, 2026)?.b.name, nest.name)
  assert.notEqual(walls.look(at.x, at.z, -w.nx, -w.nz, 10, 1990)?.b.name, nest.name)
})

test('standing where a building appears moves you outside it', () => {
  for (const b of buildings) {
    const pos = { x: (b.box[0] + b.box[1]) / 2, z: (b.box[2] + b.box[3]) / 2 }
    walls.eject(pos, buildings, 2026)
    assert.ok(!buildings.some(o => inside(o, pos.x, pos.z)), b.name)
  }
})

test('people see each other, and only from the same site', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'rewind-')),
    app = createApp({ dataDir })
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  const { port } = app.address(),
    origin = `http://127.0.0.1:${port}`
  t.after(() => {
    app.close()
    app.closeAllConnections()
    rmSync(dataDir, { recursive: true, force: true })
  })
  const join_ = async (name, campus = 'ubcv') => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/live`, { origin }),
      got = []
    ws.on('message', m => got.push(JSON.parse(m)))
    await once(ws, 'open')
    ws.send(JSON.stringify({ t: 'hi', campus, name, look: 5 }))
    return { ws, got, send: m => ws.send(JSON.stringify(m)) }
  }
  const until = async (p, t) => {
    for (let i = 0; i < 100; i++) {
      const m = p.got.find(m => m.t === t)
      if (m) return m
      await new Promise(r => setTimeout(r, 20))
    }
    assert.fail(`never heard "${t}"`)
  }

  const stranger = new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: 'https://elsewhere.example' })
  await once(stranger, 'error')

  const a = await join_('Ada'),
    b = await join_('Bo'),
    far = await join_('Cy', 'ubco')
  assert.equal((await until(a, 'who')).name, 'Bo')
  assert.equal((await until(b, 'who')).name, 'Ada')
  a.ws.send('not json')
  a.send({ t: 'at', x: 'NaN', y: 0, z: 0, r: 0 })
  a.send(null)
  a.send({ t: 'at', x: 10, y: 0, z: 20, r: 1 })
  b.send({ t: 'at', x: 1, y: 0, z: 2, r: 0 })
  assert.deepEqual((await until(b, 'all')).people[0].slice(1), [10, 0, 20, 1])
  a.send({ t: 'say', text: 'x'.repeat(500) })
  assert.equal((await until(b, 'say')).text.length, 140)

  const data = new FormData()
  for (const [k, v] of Object.entries({
    campus: 'ubcv',
    kind: 'words',
    year: 2020,
    body: 'Hello',
    permission: 'yes',
    placeId: buildings.find(x => !x.home).id,
    lng: '-123.25',
    lat: '49.26',
    facing: '1.5',
  }))
    data.set(k, String(v))
  const { memory } = await (await fetch(`${origin}/api/memories`, { method: 'POST', body: data })).json()
  assert.deepEqual([memory.lng, memory.lat, memory.facing], [-123.25, 49.26, 1.5])
  assert.equal((await until(b, 'memory')).memory.id, memory.id)
  assert.equal(far.got.length, 0, 'another campus hears nothing')

  a.ws.close()
  await until(b, 'bye')
  // A few steps is not a walk, so nothing is kept.
  assert.deepEqual(await (await fetch(`${origin}/api/trails?campus=ubcv`)).json(), [])
  b.ws.close()
  far.ws.close()

  const page = await fetch(origin)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-security-policy'), /script-src 'self' 'sha256-/)
})

test('the ground is the real height, and every building stands on it', () => {
  // Checked against the national elevation model, in metres above the sea.
  for (const [name, height] of [
    ['Ladner Clock Tower', 88.6],
    ['AMS Student Nest', 86.9],
    ['Museum of Anthropology', 73.6],
  ]) {
    const b = buildings.find(b => b.name === name),
      w = b.walls[0]
    assert.ok(Math.abs(land.at(w.a.x + w.nx * 2, w.a.y + w.nz * 2) - height) < 5, name)
  }
  assert.ok(land.at(-1400, -1200) < 1, 'open water is at sea level')
  // The lowest is a fuel pad that UBC records at 0.3 m.
  for (const b of buildings) {
    assert.ok(b.height > 0.2 && b.height < 90, `${b.name} is ${b.height} m tall`)
    for (const p of b.parts) assert.ok(Number.isFinite(p.top) && p.rings[0].length > 2, b.name)
    assert.ok(
      Math.abs(b.floor - land.at((b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2)) < 15,
      `${b.name} floats or is buried`,
    )
  }
})

test('a campus with no scan still loads, flat', () => {
  const okanagan = readBuildings(read('ubco'), read('ubco.world')),
    flat = new Land(null, null, null)
  assert.equal(flat.at(5, 5), 0)
  assert.ok(okanagan.length > 10 && okanagan.every(b => b.parts.length && b.floor === 0))
})

test('lamps, benches and stairs stand on mapped ground', () => {
  const street = read('ubcv.street')
  assert.match(street.credit, /OpenStreetMap/)
  const all = [
    ...street.lamps,
    ...street.benches,
    ...street.racks,
    ...street.bins,
    ...street.steps.map(s => s.slice(3)),
  ]
  assert.ok(all.length > 900)
  // Past this the ground is not mapped, and things would hang in the air.
  for (const [x, z] of all) assert.ok(x > -1500 && x < 2596 && z > -1300 && z < 2796, `${x}, ${z}`)
  const kept = offStairs(land.trees, world.trees.length, street)
  assert.deepEqual(kept.slice(0, 50), land.trees.slice(0, 50), 'surveyed trees stay')
  assert.ok(kept.length < land.trees.length && kept.length > land.trees.length * 0.95)
  assert.equal(offStairs(land.trees, 0, null).length, land.trees.length, 'a campus with no street map keeps its trees')
})

test('no scanned tree grows in the roads east of Wesbrook Mall', () => {
  const roads = read('ubcv.roads')
  assert.match(roads.credit, /OpenStreetMap/)
  const kept = offRoads(land.trees, world.trees.length, roads.hard),
    gone = land.trees.length - kept.length
  assert.deepEqual(kept.slice(0, world.trees.length), land.trees.slice(0, world.trees.length), 'surveyed trees stay')
  assert.ok(gone > 20 && gone < 3000, `${gone} trees taken out`)
  // Counted a second way, from the shapes themselves.
  const on = roads.hard.map(([, ...rings]) => ({
    polys: [rings.map(r => r.flatMap((v, i) => (i % 2 ? [] : [{ x: v, y: r[i + 1] }])))],
  }))
  assert.ok(kept.slice(world.trees.length).every(([x, z]) => !on.some(b => inside(b, x, z))))
  assert.equal(offRoads(land.trees, 0, []), land.trees, 'a campus with no extra roads keeps its trees')
})

test('scanned trees stand where the survey says trees are', () => {
  // They were once 25,000 too many, in the wrong places, and buried whole buildings.
  const cirs = buildings.find(b => b.name.startsWith('CIRS')),
    x = (cirs.box[0] + cirs.box[1]) / 2,
    z = (cirs.box[2] + cirs.box[3]) / 2
  const near = list => list.filter(t => Math.hypot(t[0] - x, t[1] - z) < 80).length
  assert.ok(near(land.trees) < near(world.trees) * 1.5, `${near(land.trees)} drawn, ${near(world.trees)} surveyed`)
})

test('roofs take their measured colour, and nothing on top hangs over the edge', () => {
  const find = n => buildings.find(b => b.name.includes(n)),
    top = b => {
      const p = b.parts.reduce((m, q) => (q.size > m.size ? q : m))
      return roofing(b, p, { roof: [1, 1, 1], pitched: [1, 1, 1] }, false, heading(b.walls))
    }
  assert.equal(top(find('Doug Mitchell')).kind, KIND.membrane)
  assert.equal(top(find('Health Sciences Parkade')).kind, KIND.parking)
  assert.ok(top(find('Doug Mitchell')).color[1] > top(find('Buchanan Building')).color[1] * 3)
  for (const b of buildings)
    for (const p of b.parts)
      for (const v of roofing(b, p, { roof: [1, 1, 1], pitched: [1, 1, 1] }, false, 0).color)
        assert.ok(v > 0 && v <= 0.8, b.name)
  const b = find('Life Sciences Centre'),
    out = { position: [], normal: [], uv: [], color: [], aRoof: [], aYear: [], aTop: [] }
  equipment(out, b, heading(b.walls), 10)
  assert.ok(out.position.length > 1000)
  for (let i = 0; i < out.position.length; i += 9)
    assert.ok(inside(b, out.position[i], out.position[i + 2]), 'a rooftop box is past the edge')
})
