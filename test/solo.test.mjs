import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { build } from '../scripts/build-pages.mjs'
import { readForm } from '../public/api.js'

test('the plain-files build has every file it asks for, one folder down', async () => {
  const out = await mkdtemp(join(tmpdir(), 'rewind-pages-'))
  try {
    await build(out, '/ubc-rewind/')
    const files = (await readdir(out, { recursive: true })).filter(
      f => /\.(m?js|css|html)$/.test(f) && !f.startsWith('vendor'),
    )
    for (const f of files) {
      const text = await readFile(join(out, f), 'utf8')
      assert.doesNotMatch(text, /["'`(]\/(vendor|walk|campuses|textures)\//, `${f} still points at the top of the site`)
      for (const [, path] of text.matchAll(/["'`(]\/ubc-rewind\/([\w@./-]+\.\w+)/g))
        assert.ok(existsSync(join(out, path)), `${f} asks for ${path}`)
      for (const [, path] of text.matchAll(/from ["'](\.\.?\/[^"']+)["']/g))
        assert.ok(existsSync(resolve(out, dirname(f), path)), `${f} imports ${path}`)
    }
    const html = await readFile(join(out, 'index.html'), 'utf8')
    assert.match(html, /rewind-solo/)
    assert.match(html, /script-src 'self' 'sha256-/)
    assert.ok(existsSync(join(out, '.nojekyll')))
  } finally {
    await rm(out, { recursive: true })
  }
})

test('without a server, the same rules apply to what you leave', () => {
  const places = new Map([
    ['A', { name: 'Library' }],
    ['H', { name: 'House', home: true }],
  ])
  const form = o => {
    const d = new FormData()
    for (const [k, v] of Object.entries({ campus: 'ubcv', kind: 'words', year: 2020, body: 'hi', ...o })) d.set(k, v)
    return readForm(d, places)
  }
  assert.equal(form({ placeId: 'A' }).memory.placeName, 'Library')
  assert.ok(form({ placeId: 'H' }).error)
  assert.ok(form({ placeId: 'nope' }).error)
  assert.ok(form({ placeId: 'A', year: 1200 }).error)
  assert.ok(form({ placeId: 'A', body: '' }).error)
  assert.ok(form({ placeName: 'Hut' }).error)
  assert.match(form({ placeName: 'Hut', lng: -123.2, lat: 49.2 }).memory.placeId, /^pin-/)
})
