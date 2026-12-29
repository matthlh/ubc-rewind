import test from 'node:test'
import assert from 'node:assert/strict'
import { lookHint } from '../public/walk/screen/look-logic.js'

// Just enough of a page: events, a body with classes, and which element holds the mouse.
function page() {
  const doc = new EventTarget(),
    classes = new Set()
  doc.body = { classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) } }
  doc.pointerLockElement = null
  return doc
}
const loose = doc => doc.body.classList.contains('loose')

test('a laptop that is refused the mouse is told to click, and the line goes once the mouse is held', () => {
  const doc = page(),
    canvas = {}
  lookHint({ doc, canvas, phone: false })
  assert.equal(loose(doc), false, 'nothing before anything was asked')
  doc.dispatchEvent(new Event('pointerlockerror'))
  assert.equal(loose(doc), true, 'refused: "Click to look around" shows')
  doc.pointerLockElement = canvas
  doc.dispatchEvent(new Event('pointerlockchange'))
  assert.equal(loose(doc), false, 'held: the line goes')
})

test('a refusal that comes after the mouse is already held changes nothing', () => {
  const doc = page(),
    canvas = {},
    refused = lookHint({ doc, canvas, phone: false })
  doc.pointerLockElement = canvas
  refused(new Error('a second ask while the first was being answered'))
  assert.equal(loose(doc), false)
})

test('losing the mouse to something else on the page does not take the line away', () => {
  const doc = page(),
    canvas = {}
  lookHint({ doc, canvas, phone: false })
  doc.dispatchEvent(new Event('pointerlockerror'))
  doc.pointerLockElement = {}
  doc.dispatchEvent(new Event('pointerlockchange'))
  assert.equal(loose(doc), true)
})

test('a phone never gets the line', () => {
  const doc = page(),
    refused = lookHint({ doc, canvas: {}, phone: true })
  doc.dispatchEvent(new Event('pointerlockerror'))
  refused()
  assert.equal(loose(doc), false)
})

// The real controls, with a canvas the browser says no to, as it does when Start was pressed early and the game starts
// later by itself.
async function play(t, { phone, answer }) {
  // The second ask, 1.4 s later, would run after this fake page is gone.
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const doc = page(),
    asked = []
  doc.hasFocus = () => false // so the second ask 1.4 s later gives up
  doc.activeElement = null
  const canvas = {
    focus() {},
    addEventListener() {},
    requestPointerLock() {
      asked.push(1)
      return answer(doc, canvas)
    },
  }
  const saved = { document: globalThis.document, addEventListener: globalThis.addEventListener }
  globalThis.document = doc
  globalThis.addEventListener = () => {}
  try {
    const { listen } = await import('../public/walk/screen/controls.js')
    const game = {
      $: () => null,
      canvas,
      state: { started: true },
      me: {},
      keys: new Set(),
      mods: [],
      busy: () => false,
      phone,
    }
    listen(game, {}).resume()
    await new Promise(r => setImmediate(r))
  } finally {
    Object.assign(globalThis, saved)
  }
  return { doc, asked: asked.length }
}

test('in the game: a refused ask shows the line on a laptop', async t => {
  const { doc, asked } = await play(t, {
    phone: false,
    answer: () => Promise.reject(new DOMException('no click', 'NotAllowedError')),
  })
  assert.equal(asked, 1)
  assert.equal(loose(doc), true)
})

test('in the game: a browser that only fires pointerlockerror shows the line too', async t => {
  const { doc } = await play(t, { phone: false, answer: doc => void doc.dispatchEvent(new Event('pointerlockerror')) })
  assert.equal(loose(doc), true)
})

test('in the game: when the mouse is taken, no line', async t => {
  const { doc } = await play(t, {
    phone: false,
    answer: (doc, canvas) => {
      doc.pointerLockElement = canvas
      doc.dispatchEvent(new Event('pointerlockchange'))
      return Promise.resolve()
    },
  })
  assert.equal(loose(doc), false)
})

test('in the game: a phone never asks for the mouse and never gets the line', async t => {
  const { doc, asked } = await play(t, { phone: true, answer: () => Promise.reject(new Error('no')) })
  assert.equal(asked, 0)
  assert.equal(loose(doc), false)
})
