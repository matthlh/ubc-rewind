// Taking the mouse, losing it, and when that opens the Esc menu. With the real controls, cards and menu on a pretend page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { playing } from './helpers/page.mjs'

const game = async t => {
  const p = await playing(t)
  return Object.assign(p, { menu: p.$('menu'), held: () => p.doc.pointerLockElement === p.canvas })
}
// Esc while you play: the browser frees the mouse, and only then may a key be heard.
const escape = p => {
  p.lose()
  p.up('Escape')
}

test('Esc while you play opens the menu', async t => {
  const p = await game(t)
  assert.ok(p.held())
  escape(p)
  assert.ok(p.menu.open)
})

test('closing the menu with Esc waits for the key to come up before it takes the mouse', async t => {
  const p = await game(t)
  escape(p)
  p.wait(3000)
  const before = p.page.asked
  p.down('Escape')
  assert.ok(!p.menu.open)
  p.down('Escape', 'Escape', { repeat: true })
  p.wait(2000)
  assert.equal(p.page.asked, before, 'held down: the browser would only free the mouse again')
  p.up('Escape')
  assert.ok(p.held())
  assert.ok(!p.menu.open)
})

test('losing the mouse just after closing the menu does not open it again, but a new Esc later does', async t => {
  const p = await game(t)
  escape(p)
  p.wait(3000)
  p.down('Escape')
  p.up('Escape')
  p.wait(100)
  escape(p)
  assert.ok(!p.menu.open)
  assert.ok(p.loose(), 'it says to click to look around')
  p.wait(1400)
  assert.ok(p.held(), 'the second ask')
  p.wait(1000)
  escape(p)
  assert.ok(p.menu.open)
})

test('when the browser refuses at first, the line shows, and losing the mouse as the second ask lands opens nothing', async t => {
  const p = await game(t)
  escape(p)
  p.wait(3000)
  p.page.gives = false
  p.down('Escape')
  p.up('Escape')
  assert.ok(p.loose() && !p.held())
  p.page.gives = true
  p.wait(1400)
  assert.ok(p.held() && !p.loose())
  p.wait(100)
  escape(p)
  assert.ok(!p.menu.open)
})

test('the second ask is dropped once the menu is open again', async t => {
  const p = await game(t)
  escape(p)
  p.page.gives = false
  p.menu.close()
  const before = p.page.asked
  p.down('Escape')
  assert.ok(p.menu.open, 'with the mouse free, Esc is a key like any other')
  p.wait(5000)
  assert.equal(p.page.asked, before)
})

test('switching away with Esc down forgets it, and says to click', async t => {
  const p = await game(t)
  escape(p)
  p.wait(3000)
  p.down('Escape')
  const before = p.page.asked
  p.blur()
  p.up('Escape')
  assert.equal(p.page.asked, before)
  assert.ok(p.loose())
})

test('the mouse the game lets go of itself never opens the menu', async t => {
  const p = await game(t)
  p.game.freeMouse()
  assert.ok(!p.held() && !p.menu.open)
  // And it only counts once.
  p.canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse', pointerId: 1 }))
  assert.ok(p.held())
  escape(p)
  assert.ok(p.menu.open)
})

test('Esc on a card goes back to the game without the menu', async t => {
  const p = await game(t)
  p.game.card('Hello')
  assert.ok(!p.held() && !p.menu.open)
  p.down('Escape')
  p.$('card').close() // the browser does this
  assert.ok(!p.held())
  p.up('Escape')
  assert.ok(p.held() && !p.menu.open)
})
