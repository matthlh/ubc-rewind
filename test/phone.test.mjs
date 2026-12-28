import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CAMPUSES, MAX_UPLOAD } from '../public/lib.js'
import { closest, inside, readBuildings, Walls } from '../public/walk/buildings/campus.js'
import { Land } from '../public/walk/ground/land.js'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { modesOf, SPOTS } from '../public/walk/play/board.js'
import { askAbout, missing } from '../public/walk/screen/leave.js'
import { keepIn, linesOf, spacer } from '../public/walk/screen/map-marks.js'
import { placeAt, placesOf, search, wayTo } from '../public/walk/screen/map-places.js'
import { LEVELS, levelFor, squares, TILE, toScreen, toWorld } from '../public/walk/screen/map-tiles.js'
import { fit, toRim } from '../public/walk/screen/minimap.js'
import { progress } from '../public/walk/screen/phone-photos.js'
import { appsOf } from '../public/walk/screen/phone.js'
import { standAt } from '../public/walk/play/spots.js'
import { projector } from '../public/walk/engine/maths.js'
import { file, read, unpack } from './helpers/campus.mjs'

const world = read('ubcv.world'),
  buildings = readBuildings(read('ubcv'), world, read('ubcv.scan')),
  places = placesOf({ buildings, landmarks: true }),
  near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)

test('the map puts places on the screen and reads taps back the same way', () => {
  const v = { x: -135, z: -205, scale: 1.7, turn: 0.8, w: 600, h: 400, cx: 300, cy: 240 }
  assert.deepEqual(toScreen(v, v.x, v.z), [300, 240])
  const [x, z] = toWorld(v, ...toScreen(v, 42, -77))
  near(x, 42)
  near(z, -77)
  // Unturned, north is up and east is right.
  const [px, py] = toScreen({ ...v, turn: 0 }, v.x + 10, v.z - 10)
  near(px, 317)
  near(py, 223)
})

test('the corner map has what is ahead of you at the top', () => {
  for (const yaw of [0, 1, 2.5, -2]) {
    const v = { x: 5, z: 9, scale: 1, turn: yaw, w: 200, h: 200, cx: 100, cy: 100 },
      [x, y] = toScreen(v, 5 - Math.sin(yaw) * 50, 9 - Math.cos(yaw) * 50)
    near(x, 100)
    near(y, 50)
  }
})

test('the map asks for every square it shows, and for drawings that are sharp enough', () => {
  for (const scale of [0.2, 1, 3]) {
    const v = { x: 100, z: -300, scale, turn: 0.6, w: 700, h: 500, cx: 350, cy: 250 },
      level = levelFor(scale),
      have = new Set(squares(v, level).map(String)),
      size = TILE / LEVELS[level]
    assert.ok(LEVELS[level] >= scale * 0.75)
    for (let px = 0; px <= v.w; px += 50)
      for (let py = 0; py <= v.h; py += 50)
        assert.ok(have.has(String(toWorld(v, px, py).map(n => Math.floor(n / size)))))
    assert.ok(have.size < 40, `${have.size} squares`)
  }
  assert.equal(levelFor(999), LEVELS.length - 1)
})

test('search finds places by the start of a word, by short code and without accents', () => {
  assert.equal(search(places, 'nest')[0].name, 'AMS Student Nest')
  assert.equal(search(places, 'music')[0].name, 'Music Building')
  assert.ok(search(places, 'reconciliation').some(p => p.name === 'Reconciliation Pole'))
  assert.equal(search(places, '  ').length, 0)
  assert.equal(search(places, 'zzzz').length, 0)
  assert.ok(search(places, 'a').length <= 8)
  const coded = places.find(p => p.code && !p.home)
  assert.equal(search(places, coded.code.toLowerCase())[0].code, coded.code)
})

test('a tap finds art first, then the building under it', () => {
  const art = places.find(p => p.mark)
  assert.equal(placeAt(places, art.x + 1, art.z, 5).mark, art.mark)
  const nest = places.find(p => p.name === 'AMS Student Nest')
  assert.equal(placeAt([nest], nest.x, nest.z), nest)
  assert.equal(placeAt(places, 99999, 99999, 5), null)
})

test('going to a building uses its door, and going to art or a pin stops in front of it', () => {
  const same = (x, z) => [x, z]
  assert.equal(wayTo({ id: 'abc', b: {} }, same), 'abc')
  assert.equal(wayTo({ x: 10, z: 20, mark: { turn: 0 } }, same), '@10.0000000,26.0000000,0.00')
  assert.equal(wayTo({ x: 10, z: 20, pin: true, facing: 0 }, same), '@10.0000000,24.0000000,0.00')
})

test('names break into short lines and never overlap', () => {
  assert.deepEqual(linesOf('Irving K. Barber Learning Centre'), ['Irving K. Barber', 'Learning Centre'])
  assert.deepEqual(linesOf('Extraordinarilylongword'), ['Extraordinarilylongword'])
  const room = spacer()
  assert.ok(room(50, 50, 40, 10))
  assert.ok(!room(60, 52, 40, 10))
  assert.ok(room(50, 90, 40, 10))
})

test('names move in from the edges of the map, but stay with their place', () => {
  assert.deepEqual(keepIn(100, 100, 40, 12, 300, 200), [100, 100])
  assert.deepEqual(keepIn(5, 198, 40, 12, 300, 200), [26, 188])
  assert.equal(keepIn(5, 100, 40, 12, 300, 200, 10), null)
  assert.deepEqual(keepIn(20, 100, 40, 12, 300, 200, 10), [26, 100])
})

test('the corner map keeps marks on its rim and names inside it', () => {
  assert.deepEqual(toRim(100, 90, 100, 100, 50), [100, 90])
  const [x, y] = toRim(400, 100, 100, 100, 50)
  near(x, 150)
  near(y, 100)
  assert.equal(fit(100, 100, 40, 12, 100, 100, 80), 100)
  assert.ok(fit(170, 100, 40, 12, 100, 100, 80) <= 160)
  assert.equal(fit(100, 178, 60, 12, 100, 100, 80), null)
  assert.equal(fit(400, 100, 40, 12, 100, 100, 80), null)
})

test('the phone lists each app once, whenever it was added, and skips broken ones', () => {
  const app = id => ({ id, name: id, open() {} }),
    added = []
  assert.deepEqual(
    appsOf([app('map')], added).map(a => a.id),
    ['map'],
  )
  added.push(app('games'), app('map'), app('games'), null, { id: 'x' }, { id: 'y', name: 'Y' })
  assert.deepEqual(
    appsOf([app('map')], added).map(a => a.id),
    ['map', 'games'],
  )
  assert.equal(appsOf([app('map')], undefined).length, 1)
})

test('the boards and the Games app list each game once and skip broken ones', () => {
  const mode = id => ({ id, name: id, about: '', start() {} })
  assert.deepEqual(modesOf({}), [])
  assert.deepEqual(
    modesOf({ modes: [mode('a'), null, mode('a'), { id: 'b', name: 'B' }, mode('c')] }).map(m => m.id),
    ['a', 'c'],
  )
})

test('the form for leaving something says what is missing', () => {
  const photo = { type: 'image/jpeg', size: 1 },
    good = { file: photo, text: '', year: 2020, ok: true, latest: 2026 }
  assert.equal(missing(good), '')
  assert.match(missing({ ...good, file: null }), /photo or write/)
  assert.equal(missing({ ...good, file: null, text: 'hi' }), '')
  assert.match(missing({ ...good, kind: 'words' }), /Write something/)
  assert.match(missing({ ...good, kind: 'outside', file: null, text: 'hi' }), /photo or clip/)
  assert.match(missing({ ...good, file: { type: 'video/mp4', size: MAX_UPLOAD + 1 } }), /60 MB/)
  assert.equal(missing({ ...good, file: { type: 'image/png', size: MAX_UPLOAD + 1 } }), '')
  for (const year of [NaN, 1899, 2027, 2000.5]) assert.match(missing({ ...good, year }), /1900 to 2026/)
  assert.match(missing({ ...good, ok: false }), /share/)
})

test('places tied to grief or ceremony get a plain question', () => {
  const plain = 'What should people know about this place?'
  for (const p of places)
    if (/Residential School|Longhouse|Hospital|Hospice/.test(p.name)) assert.equal(askAbout(p), plain, p.name)
  assert.notEqual(askAbout(places.find(p => p.name === 'AMS Student Nest')), plain)
})

test('Photos counts filled places and offers the oldest blank ones, never homes', () => {
  const open = places.filter(p => p.b && !p.home),
    first = progress(places, [])
  assert.equal(first.done, 0)
  assert.equal(first.all, open.length)
  assert.equal(first.blank.length, 5)
  assert.ok(first.blank.every(p => !p.home))
  const memory = { placeId: first.blank[0].id, createdAt: '2026-01-01T00:00:00Z', kind: 'outside' },
    next = progress(places, [memory])
  assert.equal(next.done, 1)
  assert.ok(!next.blank.includes(first.blank[0]))
  assert.deepEqual(next.recent, [memory])
})

test('the games boards stand on open ground, away from Indigenous works and places tied to grief', () => {
  const land = new Land(unpack('ground'), unpack('far'), unpack('trees')),
    walls = new Walls(buildings, land.trees),
    spots = read('ubcv.spots'),
    project = projector(world)
  for (const { at, face } of SPOTS) {
    const turn = Math.atan2(face[0] - at[0], face[1] - at[1]),
      s = standAt({ at, face: turn }, null, (x, z) => [x, z], { buildings, walls }, 1.1)
    assert.ok(Math.hypot(s.x - at[0], s.z - at[1]) < 6, `the board at ${at} had to move far`)
    for (const b of buildings) assert.ok(!inside(b, s.x, s.z), `the board at ${at} is in ${b.name}`)
    for (const l of LANDMARKS) if (l.nation) assert.ok(Math.hypot(l.x - s.x, l.z - s.z) > 25, l.name)
    for (const p of spots.leaveAloneAt) {
      const [x, z] = project(...p)
      assert.ok(Math.hypot(x - s.x, z - s.z) > 25)
    }
    for (const b of buildings)
      if (spots.leaveAlone.includes(b.id)) for (const w of b.walls) assert.ok(closest(w, s.x, s.z).d > 15, b.name)
  }
})

test('every campus in the game has its source and its files', () => {
  const sources = JSON.parse(readFileSync(new URL('../campuses/sources.json', import.meta.url))),
    ids = Array.isArray(sources) ? sources.map(s => s.id) : Object.keys(sources.campuses ?? sources)
  assert.deepEqual(CAMPUSES.map(c => c.id).sort(), ids.sort())
  for (const c of CAMPUSES) for (const f of ['json', 'world.json']) assert.ok(file(`${c.id}.${f}`).length, c.id)
})
