// The start screen before its own script has run, and what it says when campus can't load.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { draws3d, failure, NO_3D, RELOAD, TOO_OLD } from '../public/walk/start-logic.js'

const read = path => readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8')

test('Start does nothing until start.js has run, so an early press cannot reload the page', () => {
  const page = read('index.html'),
    form = /<form id="enter">([\s\S]*?)<\/form>/.exec(page)?.[1] ?? '',
    button = /<button\b[^>]*\bid="go"[^>]*>/.exec(form)?.[0] ?? ''
  assert.ok(button, 'Start is inside the form')
  assert.match(button, /\sdisabled[\s>]/)
  // Without this, Firefox brings the button back switched on when the page is reloaded.
  assert.match(button, /\sautocomplete="off"[\s>]/)
  // It still sends the form, which is how "Start when it's ready" works once start.js is there.
  assert.doesNotMatch(button, /type="(button|reset)"/)
})

test('start.js switches Start on once it handles the form itself', () => {
  const code = read('walk/start.js'),
    handles = code.indexOf("$('enter').onsubmit = e => {"),
    on = code.search(/^\$\('go'\)\.disabled = false$/m)
  assert.ok(handles >= 0, 'start.js handles the form')
  assert.ok(on > handles, 'Start is switched on after the form is handled, at the top of the file')
})

test('a page with scripts switched off says so', () => {
  assert.match(read('index.html'), /<noscript\s*>\s*<p>[^<]+<\/p>\s*<\/noscript\s*>/)
})

// A stand-in for the page's document. context is what getContext('webgl2') gives, or a function that throws.
const page = context => ({
  createElement: what => {
    assert.equal(what, 'canvas')
    return {
      getContext: kind => {
        assert.equal(kind, 'webgl2')
        return typeof context === 'function' ? context() : context
      },
    }
  },
})

test('with no WebGL the player is told why, not to reload', () => {
  assert.equal(draws3d(page(null)), false)
  assert.equal(failure(page(null)), NO_3D)
  assert.equal(
    failure(
      page(() => {
        throw new Error('blocked')
      }),
    ),
    NO_3D,
  )
  assert.doesNotMatch(NO_3D, /reload/i)
  assert.match(NO_3D, /WebGL/)
})

test('with WebGL, a failed load still says to reload, and the test canvas is let go', () => {
  let lost = 0
  const gl = { getExtension: name => (name === 'WEBGL_lose_context' ? { loseContext: () => lost++ } : null) }
  assert.equal(draws3d(page(gl)), true)
  assert.equal(failure(page(gl)), RELOAD)
  assert.equal(lost, 2)
  // A browser without the extension is fine too.
  assert.equal(failure(page({ getExtension: () => null })), RELOAD)
})

test('a browser too old to find three.js is told to update, not to reload', () => {
  const gl = { getExtension: () => null },
    on = script => ({ ...page(gl), defaultView: { HTMLScriptElement: script } })
  assert.equal(failure(on({})), TOO_OLD, 'Safari 15 cannot even be asked')
  assert.equal(failure(on({ supports: () => false })), TOO_OLD)
  assert.equal(failure(on({ supports: what => what === 'importmap' })), RELOAD)
  assert.equal(failure({ ...page(null), defaultView: { HTMLScriptElement: {} } }), NO_3D)
})

test('the start screen uses these words', () => {
  const code = read('walk/start.js')
  assert.match(code, /textContent = failure\(document\)/)
  assert.ok(!code.includes(RELOAD), 'the words live in start-logic.js only')
})
