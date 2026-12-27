import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { keysOf } from '../public/walk/menu.js'

const dir = new URL('../public/walk/', import.meta.url),
  files = readdirSync(dir).filter(f => f.endsWith('.js')),
  code = Object.fromEntries(files.map(f => [f, readFileSync(new URL(f, dir), 'utf8')]))

test('keys are grouped, and a key claimed twice in a group is listed once', () => {
  const all = keysOf([
    ['People', 'F', 'Push someone'],
    ['People', 'F', 'Something else'],
    ['Nowhere', 'P', 'Not a group'],
  ])
  const people = all.find(([g]) => g === 'People')[1]
  assert.deepEqual(people, [['People', 'F', 'Push someone']])
  assert.ok(!all.some(([g]) => g === 'Nowhere' || g === 'On a ride'), 'no empty or unknown groups')
  assert.ok(all.some(([, keys]) => keys.some(k => k[1] === 'Esc')))
})

// The developer tools have their own list on screen, and bindings.js is itself a list.
test('every key a feature listens for is in the menu', () => {
  const listed = new Set(['W', 'A', 'S', 'D', 'V', 'E', 'I', 'M'])
  for (const src of Object.values(code))
    for (const m of src.matchAll(/\['(?:Do things|People|Get around|On a ride)',\s*'([^']+)'/g))
      for (const k of m[1].split(' ')) listed.add(k)
  for (const [f, src] of Object.entries(code)) {
    if (f === 'dev.js' || f === 'bindings.js') continue
    for (const m of src.matchAll(/'Key([A-Z])'|\bKey([A-Z]):/g)) {
      const k = m[1] ?? m[2]
      assert.ok(listed.has(k), `${k} in ${f} is not in the menu`)
    }
  }
})

test('every game that says it is being played can be quit', () => {
  for (const [f, src] of Object.entries(code)) if (/playing: \(\) =>/.test(src)) assert.match(src, /\bstop[:(,]/, f)
})
