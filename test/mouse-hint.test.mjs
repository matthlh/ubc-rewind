import test from 'node:test'
import assert from 'node:assert/strict'
import { mouseHint } from '../public/walk/screen/mouse-hint.js'

function play({ phone = false, seen = false } = {}) {
  const kept = { 'rewind-mouse-told': seen, 'rewind-mouse': 1.7 }, // the second is the mouse speed, from menu.js
    line = {},
    classes = new Set(),
    canvas = { addEventListener: (_, f) => (canvas.click = f) },
    hud = { children: [], append: n => hud.children.push(n) },
    state = { started: false }
  globalThis.document = { pointerLockElement: null, body: { classList: classes } }
  const tick = mouseHint({
    ...{ canvas, state, phone, busy: () => false, $: () => hud },
    el: (_, props) => Object.assign(line, props),
    store: { get: k => kept[k], set: (k, v) => (kept[k] = v) },
  })
  const wait = seconds => {
    for (let t = 0; t < seconds; t += 0.05) tick(0.05)
  }
  return { kept, line, classes, canvas, hud, state, wait }
}

test('without the mouse, it says to click until you do, and never again', () => {
  const p = play()
  p.wait(3)
  assert.ok(p.line.hidden, 'nothing on the start screen')
  p.state.started = true
  p.wait(60)
  assert.ok(!p.line.hidden)
  assert.match(p.line.textContent, /^Click .*Esc/)
  assert.ok(p.classes.has('loose'))
  p.canvas.click()
  p.wait(60)
  assert.ok(p.line.hidden && p.kept['rewind-mouse-told'])
})

test('when Start already took the mouse, it does not ask for a click, and goes by itself', () => {
  const p = play()
  p.state.started = true
  document.pointerLockElement = p.canvas
  p.wait(2)
  assert.ok(!p.line.hidden)
  assert.doesNotMatch(p.line.textContent, /click/i)
  assert.ok(!p.classes.has('loose'))
  p.wait(8)
  assert.ok(p.line.hidden && p.kept['rewind-mouse-told'])
})

test('someone who has seen it only gets the small words by the keys', () => {
  const p = play({ seen: true })
  p.state.started = true
  p.wait(2)
  assert.ok(p.line.hidden && p.classes.has('loose'))
  assert.equal(p.kept['rewind-mouse'], 1.7, 'and keeps the mouse speed they chose')
})

test('a touch screen never gets mouse words', () => {
  const p = play({ phone: true })
  p.state.started = true
  p.wait(5)
  assert.equal(p.hud.children.length, 0)
  assert.equal(p.classes.size, 0)
})
