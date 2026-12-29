import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { build, plain } from '../scripts/build-site.mjs'
import { lightTrees, SMALL_TREES, smallPhoto, TREE_PHOTOS, treePhotos, TREES, VENDOR } from '../server/site.mjs'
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
    const trees = f => readFile(join(out, 'vendor/ez-tree', f), 'utf8')
    assert.ok(
      (await trees(SMALL_TREES)).length < (await trees(TREES)).length * 0.4,
      'small photos in the small library',
    )
    for (const f of ['reports.html', 'reports.js']) assert.ok(!existsSync(join(out, f)), `${f} needs a server`)
    const early = html.indexOf('modulepreload')
    assert.ok(early > html.indexOf('</script>', html.indexOf('importmap')), 'preloads have to follow the import map')
    assert.match(html, /modulepreload" href="\/ubc-rewind\/walk\/buildings\/roof\.js"/)
  } finally {
    await rm(out, { recursive: true })
  }
})

test('three.js loses its comments in the build and nothing else', async () => {
  const code = await readFile(new URL('../' + VENDOR.three + '/build/three.core.js', import.meta.url), 'utf8'),
    less = plain(code),
    { parsers } = await import('prettier/plugins/babel'),
    // What the code says, without where in the file it says it.
    where = /^(start|end|loc|range|parenStart|trailingComma|__contentEnd|\w*[cC]omments)$/,
    says = text =>
      JSON.stringify(parsers.babel.parse(text, {}).program, (key, value) => (where.test(key) ? undefined : value))
  assert.ok(less.length < code.length * 0.6, `${less.length} of ${code.length}`)
  assert.match(less, /@license/)
  assert.equal(plain(less).length, less.length)
  assert.ok(says(code).length > 1e6)
  assert.ok(says(less) === says(code), 'the same code')
  assert.equal(
    plain("const a = '// no' /* yes */\nconst b = `/* no */` // yes"),
    "const a = '// no'  \nconst b = `/* no */`  ",
  )
  const line = 'a /* over\ntwo lines */ b'
  assert.equal(plain(line), 'a \n b')
})

test('the tree library keeps the photos the walk uses and drops the rest', async () => {
  const code = await readFile(new URL('../' + VENDOR['ez-tree'] + '/' + TREES, import.meta.url), 'utf8'),
    light = lightTrees(code),
    photos = [...light.matchAll(/([\w$]+) = "data:image\/(\w+);base64,([^"]*)"/g)]
  assert.equal(photos.length, 20)
  assert.equal(photos.filter(p => p[3].length > 1000).length, 9)
  assert.ok(light.length < code.length * 0.65, `${light.length} of ${code.length}`)
  // Every kind of tree in the walk must still have its leaves and bark.
  const walk = await readFile(new URL('../public/walk/ground/trees.js', import.meta.url), 'utf8'),
    presets = [...walk.matchAll(/preset: '([^']+)'/g)].map(m => m[1])
  assert.ok(presets.length)
  const part = name => {
    const at = code.search(new RegExp(`[ ,]${name.replace(/\$/g, '\\$')} = \\{`))
    return code.slice(at, code.indexOf('}', at))
  }
  for (const preset of presets) {
    const tree = part(code.match(new RegExp(`"${preset}": ([\\w$]+)`))[1])
    for (const use of ['bark', 'leaves']) {
      const type = /type: "(\w+)"/.exec(part(new RegExp(`${use}: ([\\w$]+)`).exec(tree)[1]))[1]
      assert.ok(TREE_PHOTOS[use].includes(type), `${preset} needs ${type} ${use}`)
    }
  }
})

test('every ground, wall and tree photo has a half-size copy, for phones and the Low level', async () => {
  const folder = new URL('../public/textures/', import.meta.url),
    code = await readFile(new URL('../' + VENDOR['ez-tree'] + '/' + TREES, import.meta.url), 'utf8'),
    trees = treePhotos(code).map(p => `${p.file}.webp`),
    names = [...(await readdir(folder)).filter(f => /_(diff|nor|arm)\.webp$/.test(f)), ...trees]
  assert.equal(trees.length, 9)
  assert.deepEqual((await readdir(new URL('small/', folder))).sort(), names.sort())
  for (const f of names) {
    const b = await readFile(new URL(`small/${f}`, folder)),
      // Where the size is depends on the kind of WebP: plain, or with see-through parts.
      size = b.toString('latin1', 12, 16) === 'VP8 ' ? [b.readUInt16LE(26), b.readUInt16LE(28)] : [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] // prettier-ignore
    assert.deepEqual(size, [512, 512], f)
  }
  const small = lightTrees(code, smallPhoto)
  assert.equal([...small.matchAll(/"data:image\/webp;base64,[^"]{1000,}"/g)].length, 9)
  assert.doesNotMatch(small, /"data:image\/(jpeg|png)/)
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
  assert.equal(form({ placeId: 'A' }).memory.view, null)
  const file = new File(['x'], 'x.jpg', { type: 'image/jpeg' }),
    photo = o => form({ placeId: 'A', kind: 'outside', file, ...o }).memory.view
  assert.equal(photo({ view: 'side' }), 'side')
  for (const view of ['constructor', 'nope', '']) assert.equal(photo({ view }), null)
  assert.equal(photo({ kind: 'inside', view: 'side' }), null)
  assert.ok(form({ placeId: 'H' }).error)
  assert.ok(form({ placeId: 'nope' }).error)
  assert.ok(form({ placeId: 'A', year: 1200 }).error)
  assert.ok(form({ placeId: 'A', body: '' }).error)
  assert.ok(form({ placeName: 'Hut' }).error)
  assert.match(form({ placeName: 'Hut', lng: -123.2, lat: 49.2 }).memory.placeId, /^pin-/)
})
