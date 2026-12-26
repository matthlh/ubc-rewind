import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp, sniff } from '../server.mjs'
import { contains, nearest, thenAndNow } from '../public/lib.js'

let dir, server, base
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'rewind-'))
  server = createApp({ dataDir: dir })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})
after(async () => {
  server.closeAllConnections()
  await new Promise(r => server.close(r))
  await rm(dir, { recursive: true })
})

const JPG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])])
const post = (fields, file) => {
  const d = new FormData()
  for (const [k, v] of Object.entries({ campus: 'ubcv', kind: 'outside', year: 1999, permission: 'yes', ...fields }))
    d.set(k, String(v))
  if (file) d.set('file', file, 'x')
  return fetch(`${base}/api/memories`, { method: 'POST', body: d })
}

test('a photo can be added, listed, served in ranges, and removed only by its owner', async () => {
  const res = await post({ placeId: 'VBL10376', body: 'Met here' }, JPG)
  assert.equal(res.status, 201)
  const { memory, token } = await res.json()
  assert.equal(memory.placeName, 'Ladner Clock Tower')
  const list = await (await fetch(`${base}/api/memories?campus=ubcv`)).json()
  assert.equal(list.length, 1)
  assert.ok(!JSON.stringify(list).includes('token'))
  const part = await fetch(`${base}/media/${memory.media}`, { headers: { range: 'bytes=0-2' } })
  assert.equal(part.status, 206)
  assert.equal((await part.arrayBuffer()).byteLength, 3)
  const del = t => fetch(`${base}/api/memories/${memory.id}`, { method: 'DELETE', headers: { 'x-memory-token': t } })
  assert.equal((await del('wrong')).status, 403)
  assert.equal((await del(token)).status, 200)
  assert.deepEqual(await readdir(join(dir, 'media')), [])
})

test('a lost place gets a pin that others can add to', async () => {
  const first = await (
    await post({ kind: 'words', placeName: 'Old hut', lng: -123.25, lat: 49.26, body: 'Gone now' })
  ).json()
  assert.match(first.memory.placeId, /^pin-/)
  const second = await (await post({ kind: 'words', placeId: first.memory.placeId, body: 'I remember it' })).json()
  assert.deepEqual([second.memory.placeName, second.memory.lng], ['Old hut', -123.25])
})

test('bad submissions are refused', async () => {
  const cases = [
    [{ placeId: 'VBL10376' }, null, 400],
    [{ placeId: 'nope' }, JPG, 400],
    [{ placeId: 'VBL10219' }, JPG, 400],
    [{ placeId: 'VBL10376', year: 3000 }, JPG, 400],
    [{ placeId: 'VBL10376', permission: 'no' }, JPG, 400],
    [{ campus: 'constructor', placeId: 'VBL10376' }, JPG, 400],
    [{ placeName: 'x' }, JPG, 400],
    [{ placeId: 'VBL10376' }, new Blob(['<svg onload=alert(1)>'], { type: 'image/jpeg' }), 415],
  ]
  for (const [fields, file, status] of cases)
    assert.equal((await post(fields, file)).status, status, JSON.stringify(fields))
})

test('files outside the public folders are not served', async () => {
  for (const p of ['/..%2fpackage.json', '/media/..%2frewind.db', '/vendor/maplibre/..%2f..%2f..%2fserver.mjs', '/%'])
    assert.notEqual((await fetch(base + p)).status, 200, p)
})

test('helpers', () => {
  const square = {
    type: 'Polygon',
    coordinates: [
      [
        [0, 0],
        [0.001, 0],
        [0.001, 0.001],
        [0, 0.001],
        [0, 0],
      ],
    ],
  }
  const f = { geometry: square }
  assert.ok(contains(square, [0.0005, 0.0005]))
  assert.equal(nearest([f], [0.0013, 0.001]), f)
  assert.equal(nearest([f], [0.01, 0.01]), null)
  const shot = year => ({ kind: 'outside', mediaType: 'image', year })
  assert.deepEqual(
    thenAndNow([shot(2020), shot(1970)]).map(m => m.year),
    [1970, 2020],
  )
  assert.equal(thenAndNow([shot(1970)]), null)
  assert.equal(sniff(Buffer.from('<html>')), null)
})
