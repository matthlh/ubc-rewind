// Someone with only a keyboard can turn around.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import make from '../public/walk/screen/turn-keys.js'
import { KEYS } from '../public/walk/screen/bindings.js'

const fake = () => ({ me: { yaw: 0 }, keys: new Set(), mouse: 1, open: false, busy() { return this.open } }) // prettier-ignore

test('one key turns left, the other right, and both together do nothing', () => {
  const game = fake(),
    mod = make(game)
  mod.update(0.1)
  assert.equal(game.me.yaw, 0)
  game.keys.add('Comma')
  mod.update(0.1)
  const left = game.me.yaw
  assert.ok(left > 0, 'yaw grows to the left, as when the mouse moves left')
  game.keys.add('Period')
  mod.update(0.1)
  assert.equal(game.me.yaw, left)
  game.keys.delete('Comma')
  mod.update(0.1)
  assert.ok(Math.abs(game.me.yaw) < 1e-9)
})

test('it turns as far in a second at any frame rate, and follows the mouse speed', () => {
  const turned = (frames, mouse) => {
    const game = Object.assign(fake(), { mouse }),
      mod = make(game)
    game.keys.add('Comma')
    for (let i = 0; i < frames; i++) mod.update(1 / frames)
    return game.me.yaw
  }
  assert.ok(Math.abs(turned(20, 1) - turned(60, 1)) < 1e-9)
  assert.ok(Math.abs(turned(60, 2) - 2 * turned(60, 1)) < 1e-9)
})

test('nothing turns behind an open card, and both keys can be changed in Keybinds', () => {
  const game = fake()
  game.keys.add('Comma')
  game.open = true
  make(game).update(0.1)
  assert.equal(game.me.yaw, 0)
  for (const key of ['Comma', 'Period']) assert.ok(KEYS.some(([code]) => code === key))
  assert.match(readFileSync(new URL('../public/walk/mods.js', import.meta.url), 'utf8'), /MODS = \[[^\]]*\bturnKeys,/)
})
