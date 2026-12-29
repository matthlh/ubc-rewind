// The start card when campus did not load, from the real start.js on just enough of a page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { feedbackFrom, PHOTO_FORM } from '../public/lib.js'
import { NO_3D } from '../public/walk/start-logic.js'
import { until } from './helpers/server.mjs'

test('there is a way to say so when campus did not load, and only then', async () => {
  const nodes = {},
    links = []
  const make = () => ({ style: {}, setAttribute() {}, after: node => links.unshift(node) })
  Object.assign(globalThis, {
    location: { protocol: 'http:', host: 'localhost', hash: '' },
    addEventListener() {},
    document: {
      querySelector: () => null,
      createElement: () => ({ getContext: () => null }),
      getElementById: id => (nodes[id] ??= make()),
    },
  })
  // main.js needs a real page, so here it stops at once, as it does in a browser with no WebGL.
  await import('../public/walk/start.js')
  assert.deepEqual(
    links.map(a => a.href),
    [PHOTO_FORM],
  )
  await until(() => nodes.go.textContent === NO_3D, 'campus to fail')
  assert.deepEqual(
    links.map(a => [a.textContent, a.href]),
    [
      ['Suggestions and bugs', feedbackFrom('Start screen')],
      ['Send a photo of UBC', PHOTO_FORM],
    ],
  )
})
