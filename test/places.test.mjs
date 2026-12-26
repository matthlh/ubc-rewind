import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { inside, readBuildings } from '../public/walk/campus.js'
import { Land } from '../public/walk/land.js'
import { markings } from '../public/walk/fields.js'
import { PLACES } from '../public/walk/landmarks.js'

const read = name => JSON.parse(readFileSync(new URL(`../public/campuses/${name}.json`, import.meta.url)))
const unpack = name => {
  const b = gunzipSync(readFileSync(new URL(`../public/campuses/ubcv.${name}.gz`, import.meta.url)))
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
const extras = read('ubcv.extras'),
  campus = read('ubcv'),
  before = campus.buildings.features.length
const names = new Set(
  campus.buildings.features.filter(f => extras.under.includes(f.properties.id)).map(f => f.properties.name),
)
campus.buildings.features = campus.buildings.features
  .filter(f => !extras.under.includes(f.properties.id))
  .concat(extras.buildings)
const buildings = readBuildings(
  campus,
  read('ubcv.world'),
  { ...read('ubcv.scan'), ...extras.scan },
  read('ubcv.roofs'),
)
const land = new Land(unpack('ground'), unpack('far'), unpack('trees'))

test('car parks under a lawn are not drawn as blocks on top of it', () => {
  assert.ok(names.has('Rose Garden Parkade') && names.has('University Boulevard Lot'))
  assert.equal(campus.buildings.features.length, before - extras.under.length + extras.buildings.length)
  for (const name of names) assert.ok(!buildings.some(b => b.name === name), name)
})

test('added buildings stand on their own ground at a believable height', () => {
  const ids = new Set(campus.buildings.features.map(f => f.properties.id))
  assert.equal(ids.size, campus.buildings.features.length)
  for (const f of extras.buildings) {
    const [low, ground] = extras.scan[f.properties.id]
    assert.ok(Number.isFinite(low) && Number.isFinite(ground))
    assert.ok(f.properties.height > 1.5 && f.properties.height < 60, `${f.properties.name} is ${f.properties.height} m`)
  }
})

test('fields lie on the campus, clear of buildings, with lines inside them', () => {
  assert.ok(extras.fields.length > 40)
  for (const [kind, sport, , [cx, cz, , L, W]] of extras.fields) {
    assert.ok(Number.isFinite(land.at(cx, cz)))
    assert.ok(L >= W)
    assert.ok(!buildings.some(b => inside(b, cx, cz)), `${sport} at ${cx}, ${cz} is inside a building`)
    if (kind !== 'track')
      for (const line of markings(sport, L, W))
        for (const [u, v] of line) assert.ok(Math.abs(u) <= L / 2 + 16 && Math.abs(v) <= W / 2 + 16)
  }
  assert.equal(extras.lanes.length, 9)
})

test('landmarks are outdoors, named and credited', () => {
  assert.ok(PLACES.length > 30 && PLACES.find(p => p.name === 'Reconciliation Pole'))
  for (const { name, by, model, kind, x, z } of PLACES) {
    assert.equal(typeof model, 'function')
    assert.equal(typeof by, 'string')
    assert.ok(Number.isFinite(land.at(x, z)))
    if (kind === 'chimney') continue // these do stand on a roof
    const b = buildings.find(b => inside(b, x, z))
    assert.ok(!b, `${name} is inside ${b?.name}`)
  }
})
