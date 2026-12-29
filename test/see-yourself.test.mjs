// V shows you yourself. A phone has no V, so there it is a switch in Settings.
import test from 'node:test'
import assert from 'node:assert/strict'
import { listen } from '../public/walk/screen/controls.js'

function settingsOn(phone) {
  globalThis.addEventListener = () => {}
  globalThis.document = { addEventListener() {} }
  const me = { third: false },
    settings = []
  try {
    listen(
      { $: () => null, canvas: { addEventListener() {} }, state: {}, me, keys: new Set(), mods: [], phone, settings },
      {},
    )
  } finally {
    delete globalThis.addEventListener
    delete globalThis.document
  }
  return { me, settings }
}

test('a phone can switch to seeing yourself and back', () => {
  const { me, settings } = settingsOn(true)
  assert.deepEqual(
    settings.map(s => s.name),
    ['See yourself'],
  )
  settings[0].set(true)
  assert.equal(me.third, true)
  assert.equal(settings[0].on(), true)
  settings[0].set(false)
  assert.equal(me.third, false)
})

test('a computer has V, so its Settings stay as they were', () => {
  assert.equal(settingsOn(false).settings.length, 0)
})
