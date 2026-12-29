// When a device takes the graphics away, the game says so and offers to reload.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import make from '../public/walk/engine/lost.js'

function fake(lost = false) {
  const cards = [],
    canvas = new EventTarget()
  make({
    canvas,
    renderer: { getContext: () => ({ isContextLost: () => lost }) },
    el: (tag, props = {}) => ({ tag, ...props }),
    card: (title, ...content) => cards.push({ title, content }),
  })
  return { cards, canvas }
}

test('losing the picture opens one card, and its button reloads the page', () => {
  const { cards, canvas } = fake()
  assert.equal(cards.length, 0, 'nothing shows while all is well')
  canvas.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(cards.length, 1)
  const button = cards[0].content.find(n => n.tag === 'button')
  let reloads = 0
  globalThis.location = { reload: () => reloads++ }
  try {
    button.onclick()
  } finally {
    delete globalThis.location
  }
  assert.equal(reloads, 1)
})

test('a picture lost while campus was loading is told too', () => {
  assert.equal(fake(true).cards.length, 1)
})

test('the walk loads it', () => {
  assert.match(readFileSync(new URL('../public/walk/mods.js', import.meta.url), 'utf8'), /MODS = \[[^\]]*\blost,/)
})
