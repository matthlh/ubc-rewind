import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { inside, readBuildings } from '../public/walk/buildings/campus.js'
import { Land } from '../public/walk/ground/land.js'
import { markings } from '../public/walk/ground/fields.js'
import { PLACES } from '../public/walk/art/landmarks.js'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { projector } from '../public/walk/engine/maths.js'
import { onMap } from '../public/walk/ground/edge-logic.js'
import { NAMES, OPEN, SUGGESTED } from '../public/walk/screen/map-names.js'
import { knownAs, placeAt, placesOf, search, spotOf } from '../public/walk/screen/map-places.js'
import { land as beachLand, read, unpack } from './helpers/campus.mjs'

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

/* ---- art, poles and house posts ---- */

const box = p => {
  const all = new THREE.Box3()
  for (const [, g] of p.model()) {
    g.computeBoundingBox()
    all.union(g.boundingBox)
  }
  return all
}
const find = kind => PLACES.find(p => p.kind === kind)
const INDIGENOUS = LANDMARKS.filter(p => p.nation)

// Sizes in metres, as the maker, the museum or UBC publishes them: [kind, height, width]. Widths are given only where the
// source names one. Works on a wall are measured from their own lowest point.
const SIZES = [
  ['reconciliation', 16.76],
  ['truth', null, 4.6],
  ['serpentPost', 10.36],
  ['welcome', 7.8],
  ['pathPosts', 4.3],
  ['victory', 5.15, 2.03],
  ['thunder', 5],
  ['takeOff', 8],
  ['respect', 14.9],
  ['massett', 11],
  ['doubleMortuary', 5.4, 3.5],
  ['labyrinth', null, 9.75],
  ['hypanthium', null, 1.9],
  ['brickWall', 4.22, 15.72],
  ['mosaic', 6.1, 8.7],
  ['ceramic', 3.23, 4.7],
  ['lionAndMark', 3.95, 3.7],
  ['leaves', 2.72, 4.55],
  ['concerto', 2.13, 1.98],
  ['stelas', 1.83],
]
test('art and poles are the size their makers and keepers say', () => {
  for (const [kind, high, wide] of SIZES) {
    const p = find(kind),
      b = box(p),
      near = (got, want, what) =>
        assert.ok(
          Math.abs(got - want) <= Math.max(0.1, want * 0.06),
          `${p.name}: ${what} ${got.toFixed(2)}, not ${want}`,
        )
    if (high) near(b.max.y - Math.max(0, b.min.y), high, 'height')
    if (wide) near(b.max.x - b.min.x, wide, 'width')
  }
})

test('poles stand where the map has them', () => {
  for (const [kind, x, z] of [
    ['reconciliation', 262.2, 604.6],
    ['serpentPost', 100, 13.5],
    ['victory', -8.3, -334.3],
    ['lawSchoolPost', -91.5, -535.1],
    ['bearBoard', 7.3, 870.3],
    ['welcome', -521.2, -369.5],
    ['mortuary', -606.2, -410.8],
    ['massett', -614, -392.7],
    ['doubleMortuary', -590.2, -403.1],
    ['memorial', -582, -401.6],
  ]) {
    const p = find(kind)
    assert.ok(Math.hypot(p.x - x, p.z - z) < 1, `${p.name} has moved`)
  }
  // The museum says its Haida poles look north.
  for (const k of ['respect', 'mortuaryHouse', 'memorial', 'doubleMortuary', 'mortuary', 'massett'])
    assert.ok(Math.cos(find(k).turn) < -0.99, k)
})

test('works by Indigenous artists name the maker, the Nation and a source', () => {
  assert.ok(INDIGENOUS.length >= 20)
  for (const p of INDIGENOUS) {
    assert.ok(p.name && p.by.includes(p.nation), p.name)
    assert.ok(p.about.length > 20 && p.about.length < 260, p.name)
    assert.ok(new URL(p.url).protocol === 'https:', p.name)
  }
  assert.ok(find('reconciliation').by.includes('James Hart'))
})

test('landmarks are light to draw and sit on the ground', () => {
  for (const p of PLACES) {
    let n = 0
    for (const [colour, g] of p.model()) {
      assert.equal(colour.length, 3)
      n += (g.index?.count ?? g.attributes.position.count) / 3
      for (const v of g.attributes.position.array) assert.ok(Number.isFinite(v), p.name || p.kind)
    }
    assert.ok(n < (p.kind === 'reconciliation' ? 7000 : 5200), `${p.name || p.kind} has ${n} triangles`)
  }
})

test('works on walls hang on a wall', () => {
  for (const kind of ['ceramic', 'leaves', 'concerto', 'mosaic', 'lionAndMark', 'monkeyAndMan']) {
    const p = find(kind),
      behind = d => buildings.some(b => inside(b, p.x - Math.sin(p.turn) * d, p.z - Math.cos(p.turn) * d))
    assert.ok(behind(1), `${p.name || kind} floats in front of its wall`)
  }
})

/* ---- finding places on the map ---- */

const project = projector(read('ubcv.world')),
  boards = read('ubcv.spots').places,
  byId = new Map(buildings.map(b => [b.id, b])),
  middle = ({ box: [x0, x1, z0, z1] }) => [(x0 + x1) / 2, (z0 + z1) / 2]
const places = placesOf({
  buildings,
  landmarks: true,
  land: beachLand(),
  // spots.js finds each board clear ground nearby. The rough spot is close enough here.
  mods: [
    {
      spots: boards.map(p => {
        const [x, z] = p.at ? project(...p.at) : middle(byId.get(p.building))
        return { p, mark: { x, z } }
      }),
    },
  ],
})
const first = text => search(places, text)[0]?.name

test('every nickname belongs to a building or a landmark on campus', () => {
  for (const key of Object.keys(NAMES))
    assert.ok(byId.has(key) || LANDMARKS.some(p => p.name === key), `nothing is called ${key}`)
  for (const id of Object.keys(OPEN))
    assert.ok(
      boards.some(p => p.id === id && p.at),
      id,
    )
  // No name leads to two places.
  const all = places.flatMap(p => [...(p.also ?? []), ...(p.tucked ? [] : (p.words ?? []))])
  assert.equal(new Set(all.map(n => n.toLowerCase())).size, all.length)
})

test('what students call a place finds it first', () => {
  for (const [text, name] of [
    ['wreck beach', 'Wreck Beach'],
    ['Wreck Beach stairs', 'Trail 6'],
    ['ikb', 'Irving K. Barber Learning Centre'],
    ['nest', 'AMS Student Nest'],
    ['the nest', 'AMS Student Nest'],
    ['the e', 'Engineers’ Cairn'],
    ['koerner', 'Walter C. Koerner Library'],
    ['buch', 'Buchanan Building'],
    ['sauder', 'Henry Angus Building'],
    ['bus loop', 'UBC Exchange'],
    ['fountain', 'Martha Piper Fountain'],
    ['rose garden', 'Rose Garden'],
    ['knoll', 'The Knoll'],
    ['basketball', 'Basketball hoop'],
    ['hoop', 'Basketball hoop'],
    ['volleyball', 'Volleyball court'],
    ['the pit', 'r/UBC board: the Pit'],
  ])
    assert.equal(first(text), name, text)
  for (const [key, { also = [], words = [] }] of Object.entries(NAMES))
    for (const n of [...also, ...words]) assert.equal(first(n), byId.get(key)?.name ?? key, n)
})

test('boards come up by name, nearest first, and are not written on the map', () => {
  const [x, z] = middle(byId.get('VBL10407')),
    found = search(places, 'r/UBC board', 8, { x, z }),
    far = found.map(p => Math.hypot(p.x - x, p.z - z))
  assert.equal(found.length, 8)
  assert.ok(found.every(p => p.tucked))
  assert.deepEqual(
    far,
    [...far].sort((a, b) => a - b),
  )
  const p = places.find(p => p.id === 'board-skate')
  assert.ok(!placeAt([p], p.x, p.z, 5))
})

test('another name is shown only when it explains the match', () => {
  const angus = places.find(p => p.id === 'VBL10067')
  assert.equal(knownAs(angus, 'saud'), 'Sauder')
  assert.equal(knownAs(angus, 'angus'), '')
  assert.equal(knownAs(angus, ''), '')
})

test('every suggested place is on the map', () => {
  assert.ok(SUGGESTED.length <= 6)
  for (const name of SUGGESTED) assert.equal(places.filter(p => p.name === name).length, 1, name)
})

test('places that are not buildings stand in the open, and so do you when you go there', () => {
  const own = places.filter(p => /^(trail-|wreck-|hoop|volleyball|open-)/.test(p.id))
  assert.equal(own.length, 4 + 1 + 2 + 3)
  for (const p of own)
    for (const back of [0, p.mark.back]) {
      const [x, z] = [p.x + Math.sin(p.mark.turn) * back, p.z + Math.cos(p.mark.turn) * back]
      assert.ok(onMap(x, z), p.name)
      assert.ok(!buildings.some(b => inside(b, x, z)), p.name)
    }
  for (const b of places.filter(p => p.b)) {
    const { x, z } = spotOf(b)
    assert.ok(!inside(b.b, x, z), `the way to ${b.name} ends inside it`)
  }
})
