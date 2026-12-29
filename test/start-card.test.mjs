// The start card on a short screen, like a phone held on its side (640 by 360, 844 by 390).
// Reads the CSS and HTML only: nothing here can tell how tall the card really is, which needs a phone.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const css = readFileSync(new URL('public/walk.css', root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const page = readFileSync(new URL('public/index.html', root), 'utf8')

// The text inside the braces that start at `from`.
function block(text, from) {
  const open = text.indexOf('{', from)
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i)
  }
  throw new Error('unclosed block')
}
// Every `@media (max-height: Npx)` block, with its N.
const short = [...css.matchAll(/@media \(max-height: (\d+)px\)/g)].map(m => ({
  height: Number(m[1]),
  body: block(css, m.index),
}))
const forCard = short.filter(m => /#start\b/.test(m.body))
const rule = (body, selector) => {
  const at = body.search(new RegExp(`(^|\\})\\s*${selector.replace(/[.#]/g, '\\$&')}\\s*\\{`))
  return at < 0 ? null : block(body, at)
}

test('a short screen has its own rule for the start card', () => {
  assert.equal(forCard.length, 1)
  const { height } = forCard[0]
  // Both phones on their side must be inside it, and an upright phone (560 tall or more, even with browser bars) not.
  assert.ok(height >= 390, `max-height ${height}px misses an 844 by 390 phone on its side`)
  assert.ok(height < 560, `max-height ${height}px would change the card on an upright phone`)
})

test('on a short screen Start sticks to the bottom of the card', () => {
  const start = rule(forCard[0].body, '#start .primary')
  assert.ok(start, 'no #start .primary rule for short screens')
  assert.match(start, /position:\s*sticky/)
  assert.match(start, /bottom:\s*\d+px/)
  // It covers what scrolls under it, so its colour must be solid like the card.
  assert.match(start, /box-shadow:[^;]*var\(--paper\)/)
})

// An upright phone: the card is under your character, so it is kept short there and scrolls too.
const upright = [...css.matchAll(/@media \(max-width: 760px\) and \(orientation: portrait\)/g)].map(m =>
  block(css, m.index),
)
test('an upright phone leaves room for your character over the card, with Start in view', () => {
  const body = upright.find(b => rule(b, '#start'))
  assert.ok(body, 'no #start rule for upright phones')
  assert.ok(Number(/max-height:\s*(\d+)dvh/.exec(rule(body, '#start'))?.[1]) <= 65)
  assert.match(rule(body, '#start .primary'), /position:\s*sticky/)
  assert.doesNotMatch(body, /\.looks[^{]*\{[^}]*display:\s*none/, 'the rows stay once campus is there')
})

test('Start is sticky only where the card is cut short', () => {
  const outside = [...short.map(m => m.body), ...upright].reduce((text, b) => text.replace(b, ''), css)
  assert.doesNotMatch(outside, /position:\s*sticky/)
})

test('the card still fits the screen and still scrolls', () => {
  const card = rule(forCard[0].body, '#start')
  assert.ok(card, 'no #start rule for short screens')
  assert.match(card, /max-height:\s*calc\(100dvh - \d+px\)/)
  // The rule for every screen keeps the scrolling, and the short one does not turn it off.
  assert.match(rule(css, '#start'), /overflow-y:\s*auto/)
  assert.doesNotMatch(card, /overflow/)
})

test('nothing on the card is hidden on a short screen, so the credits and your looks stay', () => {
  assert.doesNotMatch(forCard[0].body, /display:\s*none|visibility:\s*hidden/)
  // The licence notices are only on this card, after Start, where scrolling reaches them.
  const card = page.slice(page.indexOf('<main id="start">'), page.indexOf('</main>'))
  for (const credit of ['CC BY 4.0', 'Open Government Licence', 'OpenStreetMap contributors'])
    assert.ok(card.includes(credit), `${credit} is no longer on the start card`)
  assert.ok(card.indexOf('id="looks"') > 0 && card.indexOf('id="look-random"') > 0)
})
