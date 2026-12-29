import test from 'node:test'
import assert from 'node:assert/strict'
import { closeSync, openSync, readdirSync, truncateSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { connect } from 'node:net'
import { join } from 'node:path'
import { clean, sniff } from '../server/memories.mjs'
import { contains, nearest } from '../public/lib.js'
import { form, serve, until } from './helpers/server.mjs'

const JPG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xfe, 0, 4, 1, 2, 0xff, 0xd9])])
const poster = base => (fields, file) => fetch(`${base}/api/memories`, { method: 'POST', body: form(fields, file) })

test('a photo can be added, listed, served in ranges, and removed only by its owner', async t => {
  const { base, dir } = await serve(t),
    post = poster(base)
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

test('a lost place gets a pin that others can add to', async t => {
  const post = poster((await serve(t)).base)
  const first = await (
    await post({ kind: 'words', placeName: 'Old hut', lng: -123.25, lat: 49.26, body: 'Gone now' })
  ).json()
  assert.match(first.memory.placeId, /^pin-/)
  const second = await (await post({ kind: 'words', placeId: first.memory.placeId, body: 'I remember it' })).json()
  assert.deepEqual([second.memory.placeName, second.memory.lng], ['Old hut', -123.25])
})

test('bad submissions are refused, and leave nothing behind', async t => {
  const { base, dir } = await serve(t),
    post = poster(base)
  const cases = [
    [{ placeId: 'VBL10376' }, null, 400],
    [{ placeId: 'nope' }, JPG, 400],
    [{ placeId: 'VBL10219' }, JPG, 400],
    [{ placeId: 'VBL10376', year: 3000 }, JPG, 400],
    [{ placeId: 'VBL10376', permission: 'no' }, JPG, 400],
    [{ campus: 'constructor', placeId: 'VBL10376' }, JPG, 400],
    [{ placeName: 'x' }, JPG, 400],
    [{ placeId: 'VBL10376', kind: 'words' }, JPG, 400],
    [{ placeId: 'VBL10376' }, new Blob(['<svg onload=alert(1)>'], { type: 'image/jpeg' }), 415],
  ]
  for (const [fields, file, status] of cases)
    assert.equal((await post(fields, file)).status, status, JSON.stringify(fields))
  assert.deepEqual(await readdir(join(dir, 'media')), [])
  const elsewhere = { method: 'POST', headers: { origin: 'https://elsewhere.example' } }
  const forged = await fetch(`${base}/api/memories`, {
    ...elsewhere,
    body: form({ placeId: 'VBL10376', kind: 'words', body: 'Hi' }),
  })
  assert.equal(forged.status, 403)
  assert.deepEqual(await (await fetch(`${base}/api/memories?campus=ubcv`)).json(), [])
})

test('files outside the public folders are not served', async t => {
  const { base, port } = await serve(t)
  for (const p of [
    '/..%2fpackage.json',
    '/media/..%2frewind.db',
    '/vendor/three/..%2f..%2f..%2fserver/index.mjs',
    '/%',
  ])
    assert.notEqual((await fetch(base + p)).status, 200, p)
  // Nonsense is the sender's mistake, not ours.
  const said = await new Promise(done => {
    const s = connect(port, '127.0.0.1', () => s.end('GET // HTTP/1.1\r\nhost: x\r\nconnection: close\r\n\r\n'))
    s.once('data', d => done(String(d)))
  })
  assert.match(said, /^HTTP\/1.1 400/)
})

test('files are sent compressed, and only once if they have not changed', async t => {
  const { base } = await serve(t),
    url = `${base}/campuses/ubcv.json`
  const plain = await fetch(url, { headers: { 'accept-encoding': 'identity' } }),
    full = await plain.text()
  assert.equal(plain.headers.get('content-encoding'), null)
  const small = await fetch(url, { headers: { 'accept-encoding': 'gzip' } })
  assert.equal(small.headers.get('content-encoding'), 'gzip')
  assert.ok(Number(small.headers.get('content-length')) < full.length / 3)
  assert.equal(await small.text(), full)
  const etag = small.headers.get('etag')
  assert.notEqual(etag, plain.headers.get('etag'), 'the two forms are told apart')
  const again = await fetch(url, { headers: { 'accept-encoding': 'gzip', 'if-none-match': etag } })
  assert.equal(again.status, 304)
  assert.equal(await again.text(), '')
  // The same goes for the list of memories, which does change.
  const list = `${base}/api/memories?campus=ubcv`,
    old = (await fetch(list)).headers.get('etag')
  assert.equal((await fetch(list, { headers: { 'if-none-match': old } })).status, 304)
  await poster(base)({ placeId: 'VBL10376', kind: 'words', body: 'New' })
  const now = await fetch(list, { headers: { 'if-none-match': old } })
  assert.equal(now.status, 200)
  assert.equal((await now.json()).length, 1)
})

test('leaving a clip halfway closes its file', async t => {
  const { port, dir } = await serve(t),
    clip = join(dir, 'media', 'long.mp4')
  closeSync(openSync(clip, 'w'))
  truncateSync(clip, 50 * 1024 * 1024)
  const open = () => readdirSync('/dev/fd').length,
    before = open()
  const watchers = Array.from({ length: 12 }, () => {
    const s = connect(port, '127.0.0.1', () => s.write('GET /media/long.mp4 HTTP/1.1\r\nhost: x\r\n\r\n'))
    s.on('error', () => {})
    return s
  })
  await Promise.all(watchers.map(s => new Promise(done => s.once('data', done))))
  assert.ok(open() >= before + 24)
  for (const s of watchers) s.destroy()
  await until(() => open() <= before + 2, 'the files to close')
})

test('a clip over the limit is refused with a reason', async t => {
  const { base } = await serve(t)
  // No length given up front, so it has to be counted as it comes in.
  const piece = new Uint8Array(4 * 1024 * 1024)
  let left = 16
  const body = new ReadableStream({ pull: c => (left-- ? c.enqueue(piece) : c.close()) })
  const res = await fetch(`${base}/api/memories`, { method: 'POST', body, duplex: 'half' })
  assert.equal(res.status, 413)
  assert.match((await res.json()).error, /over 60 MB/)
})

test('a photo is kept without where it was taken, even if it did not come from the game', async t => {
  const { base, dir } = await serve(t),
    part = (kind, text) => {
      const body = Buffer.from(text, 'latin1')
      return Buffer.concat([Buffer.from([0xff, kind, 0, body.length + 2]), body])
    },
    start = Buffer.from([0xff, 0xd8]),
    // FF 00 and FF D0 are inside the picture, and a second scan follows the first.
    scan = Buffer.from([0xff, 0xda, 0, 4, 1, 2, 9, 0xff, 0, 9, 0xff, 0xd0, 7]),
    end = Buffer.from([0xff, 0xd9]),
    secret = [part(0xe1, 'Exif\0\0GPS'), part(0xed, 'Photoshop GPS'), part(0xfe, 'GPS'), part(0xe2, 'MPF\0GPS')],
    colour = [part(0xe0, 'JFIF\0'), part(0xe2, 'ICC_PROFILE\0'), part(0xee, 'Adobe'), part(0xdb, 'table')],
    photo = Buffer.concat([start, ...secret, ...colour, scan, secret[0], scan, end, start, secret[0], end])
  const res = await poster(base)({ placeId: 'VBL10376' }, new Blob([photo]))
  assert.equal(res.status, 201)
  const stored = await readFile(join(dir, 'media', (await res.json()).memory.media))
  assert.deepEqual(stored, Buffer.concat([start, ...colour, scan, scan, end]))
  // One cut short while it was saved still shows as far as it goes.
  assert.deepEqual(clean(Buffer.concat([start, scan])), Buffer.concat([start, scan]))
  // If it can't be read it can't be cleaned, so it is refused.
  const odd = Buffer.concat([start, Buffer.from([0xff, 0xe1, 0xff, 0xff]), Buffer.from('Exif GPS')])
  assert.equal((await poster(base)({ placeId: 'VBL10376' }, new Blob([odd]))).status, 415)
  for (let n = 0; n < photo.length; n++) clean(photo.subarray(0, n)) // never throws, never hangs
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
  assert.equal(sniff(Buffer.from('<html>')), null)
  assert.equal(sniff(Buffer.from('....ftypisom....')).ext, '.mp4')
  assert.equal(sniff(Buffer.from('....ftypheic....')), null, 'a photo a browser cannot show')
})
