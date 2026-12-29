// Every file of the game asks only for files and names that exist, and for none it does not use. Browsers find these
// mistakes when someone opens the page. This finds them first.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { VENDOR } from '../server/site.mjs'

const root = new URL('../', import.meta.url)
const all = ['public', 'server', 'meet', 'scripts']
  .flatMap(d => readdirSync(new URL(d, root), { recursive: true }).map(f => `${d}/${f}`))
  .filter(f => /\.m?js$/.test(f))

// The page asks for libraries at /vendor/<name>/...
registerHooks({
  resolve(what, context, next) {
    const [, name, rest] = /^\/vendor\/([^/]+)\/(.+)$/.exec(what) ?? []
    return next(name ? new URL(`${VENDOR[name]}/${rest}`, root).href : what, context)
  },
})

test('every import finds its file and its names', async () => {
  const wrong = []
  for (const f of all.filter(f => /^(public|server)\//.test(f) && f !== 'server/index.mjs')) {
    // Node checks the names before it runs anything. Files made for a page then stop at the first thing only a page has.
    const error = await import(new URL(f, root)).then(() => null, e => e) // prettier-ignore
    if (error instanceof SyntaxError || /^ERR_(MODULE|PACKAGE|UNSUPPORTED|INVALID)/.test(error?.code))
      wrong.push(`${f}: ${error.message}`)
  }
  assert.deepEqual(wrong, [])
})
test('files that are asked for later are there too', () => {
  const lost = []
  for (const f of all.filter(f => f.startsWith('public/')))
    for (const [, what] of readFileSync(new URL(f, root), 'utf8').matchAll(/(?:import|new URL)\(\s*'(\.[^']+)'/g))
      if (!existsSync(new URL(what, new URL(f, root)))) lost.push(`${f}: ${what}`)
  const page = readFileSync(new URL('public/index.html', root), 'utf8')
  for (const [, what] of page.matchAll(/(?:src|href)="(\/[\w/.-]+\.(?:js|css))"/g))
    if (!existsSync(new URL(`public${what}`, root))) lost.push(`index.html: ${what}`)
  assert.deepEqual(lost, [])
})
test('every picture the walk asks for by name is there', () => {
  const lost = [],
    asked = new Set()
  for (const f of all.filter(f => f.startsWith('public/')))
    for (const [, what] of readFileSync(new URL(f, root), 'utf8').matchAll(/'(\/textures\/[\w./-]+\.\w+)'/g)) {
      asked.add(what)
      if (!existsSync(new URL(`public${what}`, root))) lost.push(`${f}: ${what}`)
    }
  assert.deepEqual(lost, [])
  assert.ok(asked.has('/textures/sky.hdr.gz'))
  // It has to be a sky once unpacked, and stay packed on the disk.
  const sky = gunzipSync(readFileSync(new URL('public/textures/sky.hdr.gz', root)))
  assert.match(sky.toString('latin1', 0, 400), /^#\?RADIANCE[\s\S]*-Y 512 \+X 1024/)
})
test('nothing is imported and then not used', () => {
  const idle = []
  for (const f of all) {
    const code = readFileSync(new URL(f, root), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    for (const [line, what] of code.matchAll(/^import ([^'"]+) from ['"].*$/gm))
      for (const name of what.replace(/[{}]/g, ',').split(',')) {
        const mine = name.trim().split(/\s+/).at(-1)
        if (mine && !new RegExp(`(?<![\\w$])${mine.replace('$', '\\$')}(?![\\w$])`).test(code.replace(line, '')))
          idle.push(`${f}: ${mine}`)
      }
  }
  assert.deepEqual(idle, [])
})
test('everything a feature adds to the game is written down in mods.js', () => {
  const guide = readFileSync(
    new URL(
      all.find(f => f.endsWith('/mods.js')),
      root,
    ),
    'utf8',
  ).split('export const')[0]
  const missing = new Set()
  for (const f of all.filter(f => f.startsWith('public/')))
    for (const [, name] of readFileSync(new URL(f, root), 'utf8').matchAll(/\bgame\.(\w+) = /g))
      if (!new RegExp(`\\b${name}\\b`).test(guide)) missing.add(`${name}, from ${f}`)
  assert.deepEqual([...missing], [])
})
