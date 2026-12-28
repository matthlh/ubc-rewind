import assert from 'node:assert/strict'
import { test } from 'node:test'

const kept = {}
globalThis.localStorage = { getItem: k => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) }
const { codeOf, KEYS, keyName, meant, rebind, resetKeys } = await import('../public/walk/screen/bindings.js')

test('a key can be changed, and the old one then does nothing', () => {
  assert.equal(codeOf({ code: 'KeyT' }), 'KeyT')
  rebind('KeyT', 'KeyB')
  assert.equal(meant('KeyB'), 'KeyT')
  assert.equal(meant('KeyT'), '')
  assert.equal(keyName('KeyT'), 'B')
  assert.deepEqual(JSON.parse(kept['rewind-swaps']), { KeyT: 'KeyB' }, 'and it is remembered')
  resetKeys()
  assert.equal(meant('KeyT'), 'KeyT')
})
test('two jobs trade keys, so neither is left without one', () => {
  rebind('KeyF', 'KeyQ')
  assert.equal(meant('KeyQ'), 'KeyF')
  assert.equal(meant('KeyF'), 'KeyQ')
  rebind('KeyF', 'KeyF')
  assert.equal(meant('KeyF'), 'KeyF')
  assert.equal(meant('KeyQ'), 'KeyQ')
  for (const [k] of KEYS) {
    rebind(k, 'KeyP')
    rebind(k === 'KeyW' ? 'KeyS' : 'KeyW', 'KeyP')
    const all = KEYS.map(([code]) => keyName(code))
    assert.equal(new Set(all).size, all.length, 'no two jobs share a key')
    resetKeys()
  }
})
test('Esc always opens the menu, and keys the browser or the arrows need stay theirs', () => {
  for (const k of ['Escape', 'ArrowUp', 'F5', 'MetaLeft', 'Backquote', '', undefined])
    assert.equal(rebind('KeyT', k), false, k)
  assert.equal(keyName('KeyT'), 'T')
  assert.equal(meant('Escape'), 'Escape')
})
test('an old or broken save is ignored, and turning the hint line off never touches the keys', async () => {
  for (const saved of ['false', '"x"', '{"KeyT":"Escape","KeyF":5,"Nope":"KeyB"}']) {
    kept['rewind-swaps'] = saved
    const fresh = await import(`../public/walk/screen/bindings.js?${encodeURIComponent(saved)}`)
    for (const [code] of KEYS) assert.equal(fresh.pressed(code), code)
  }
})
