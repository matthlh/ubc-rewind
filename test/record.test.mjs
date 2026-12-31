import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { placesOf } from '../public/walk/screen/map-places.js'
import { FEATURED, VIEWS } from '../public/walk/screen/record-data.js'
import {
  coverage,
  coverageLine,
  modelStatus,
  pairOf,
  sameView,
  viewNote,
  viewsOf,
  yearsToCompare,
  yearsToShow,
} from '../public/walk/screen/record-logic.js'
import { makeMemories } from '../server/memories.mjs'
import { buildings as readAll, read } from './helpers/campus.mjs'
import { form, serve } from './helpers/server.mjs'

const buildings = readAll(),
  places = placesOf({ buildings }),
  [NEST, IKB] = FEATURED
let made = 0
const shot = (year, view, more) => ({
  id: `m${++made}`,
  placeId: NEST,
  kind: 'outside',
  mediaType: 'image',
  year,
  view,
  createdAt: `2026-01-01T00:00:${String(made % 60).padStart(2, '0')}Z`,
  ...more,
})

test('every featured building is a public one on the map, and none of the places left out on purpose', () => {
  const { leaveAlone } = read('ubcv.spots')
  assert.ok(FEATURED.length >= 6 && FEATURED.length <= 10)
  assert.equal(new Set(FEATURED).size, FEATURED.length)
  for (const id of FEATURED) {
    const b = buildings.find(b => b.id === id)
    assert.ok(b, `${id} is not on the map`)
    assert.ok(!b.home && !/Housing/.test(b.use), `${b.name} is a home`)
    assert.ok(!leaveAlone.includes(id), b.name)
  }
})

test('a year counts buildings with an outside photo, and lists views apart from that', () => {
  const memories = [
    shot(2026, 'front'),
    shot(2025, 'side'),
    shot(2026, null, { placeId: IKB, kind: 'inside' }),
    shot(2026, null, { placeId: IKB, mediaType: 'video' }),
    shot(2026, null, { placeId: 'elsewhere' }),
  ]
  const now = coverage(places, memories, 2026)
  assert.deepEqual([now.done, now.all], [1, FEATURED.length])
  assert.equal(coverageLine(now, 2026), `1 of ${FEATURED.length} featured buildings photographed for 2026`)
  assert.equal(now.list.at(-1).place.id, NEST, 'the ones that need the most come first')
  assert.deepEqual(now.list.at(-1).has, ['front'])
  assert.equal(coverage(places, memories, 2024).done, 0)
  const ever = coverage(places, memories, null)
  assert.deepEqual(ever.list.at(-1).has, ['front', 'side'])
  assert.match(coverageLine(ever, null), /in any year$/)
})

test('a building that was not there yet is not counted as missing', () => {
  const then = coverage(places, [], 1990)
  assert.ok(then.all > 0 && then.all < FEATURED.length)
  assert.ok(!then.list.some(o => o.place.id === NEST))
  const none = coverage(places, [], 1900)
  assert.equal(none.all, 0)
  assert.match(coverageLine(none, 1900), /^None/)
})

test('a photo from before views were kept still counts, with every view missing', () => {
  const old = shot(2026)
  delete old.view
  const got = viewsOf([old], 2026)
  assert.ok(got.photographed)
  assert.equal(got.unsorted, 1)
  assert.deepEqual(got.missing, Object.keys(VIEWS))
})

test('the years on offer are this one and any with a photo', () => {
  assert.deepEqual(yearsToShow([], 2026), [2026])
  const memories = [shot(1970), shot(2026), shot(1999, null, { kind: 'words', mediaType: null })]
  assert.deepEqual(yearsToShow(memories, 2026), [2026, 1970])
  assert.deepEqual(yearsToShow([], 2026, 1999), [2026, 1999], 'after its last photo is taken down')
  assert.deepEqual(yearsToShow([], 2026, null), [2026])
})

test('comparing takes the same view from both years when it can, and says so when it cannot', () => {
  const [front, side, wall] = [shot(1970, 'front'), shot(2020, 'side'), shot(2020, 'front')]
  assert.deepEqual(yearsToCompare([side, front, shot(1990, null, { kind: 'inside' })]), [1970, 2020])
  assert.deepEqual(pairOf([wall, side, front], 1970, 2020), [front, wall])
  assert.ok(sameView([front, wall]))
  assert.equal(viewNote([front, wall]), '')
  const apart = pairOf([side, front], 1970, 2020)
  assert.deepEqual(apart, [front, side])
  assert.match(viewNote(apart), /different views/)
  assert.ok(!sameView([shot(1970), shot(2020)]), 'two photos that do not say are not the same view')
  assert.match(viewNote([shot(1970), front]), /don’t know/)
  assert.equal(pairOf([front], 1970, 2020), null)
})

test('how real a model is comes from how it is drawn, not from photos', () => {
  const of = id => modelStatus(buildings.find(b => b.id === id)).id
  assert.equal(of(NEST), 'hand')
  assert.equal(of(IKB), 'hand')
  // Thea Koerner House has a look matched to photos, and nobody has modelled it.
  assert.equal(of('VBL10249'), 'eye')
  const plain = { name: 'A building nobody has looked at', year: 1970 }
  assert.equal(modelStatus(plain).id, 'estimate')
  assert.deepEqual(modelStatus({ ...plain, memories: [shot(2026, 'front')] }), modelStatus(plain))
})

test('the server keeps the view of an outside photo, and drops one it does not know', async t => {
  const { base } = await serve(t),
    jpg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xfe, 0, 4, 1, 2, 0xff, 0xd9])])
  const view = async fields => {
    const r = await fetch(`${base}/api/memories`, { method: 'POST', body: form({ placeId: NEST, ...fields }, jpg) })
    return (await r.json()).memory.view
  }
  assert.equal(await view({ view: 'roof' }), 'roof')
  assert.equal(await view({ view: 'constructor' }), null)
  assert.equal(await view({ view: 'roof', kind: 'inside' }), null)
  assert.equal(await view({}), null)
})

test('a database from before views were kept still opens with everything in it', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'rewind-old-')),
    db = new DatabaseSync(join(dir, 'old.db'))
  t.after(async () => {
    db.close()
    await rm(dir, { recursive: true })
  })
  db.exec(`CREATE TABLE memories (
    id TEXT PRIMARY KEY, campus TEXT NOT NULL, place_id TEXT NOT NULL, place_name TEXT NOT NULL,
    lng REAL, lat REAL, year INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL,
    author TEXT NOT NULL, media TEXT, media_type TEXT, token_hash TEXT NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO memories VALUES ('a','ubcv','${NEST}','Nest',NULL,NULL,2020,'outside','','','a.jpg','image','x','2020-01-01T00:00:00Z')`)
  const [row] = JSON.parse(makeMemories({ db, places: { ubcv: new Map() }, mediaDir: dir, open: true }).list('ubcv'))
  assert.equal(row.year, 2020)
  assert.equal(row.view, null)
})
