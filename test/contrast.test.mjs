// The ring round whatever has the keyboard, and the edge of a field, stand out from what is behind them. 3 to 1 is the
// least that WCAG 2.1 asks for (1.4.11, Non-text Contrast). Reads the CSS only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = f => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const walk = read('walk.css'),
  menu = read('walk/screen/menu.css'),
  phone = read('walk/screen/phone.css'),
  dev = read('walk/screen/dev.css')

// What a rule says, by the exact text of its selector.
function rule(css, selector) {
  const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(m => m[1].trim().replace(/\s+/g, ' ') === selector)
  assert.ok(found, `no rule for ${selector}`)
  return found[2]
}
const colourIn = (css, selector, property) => {
  const value = new RegExp(`(?:^|[;\\s])${property}:([^;]*)`).exec(rule(css, selector))?.[1] ?? '',
    name = /var\((--\w+)\)/.exec(value)?.[1],
    from = name ? new RegExp(`${name}:\\s*(#\\w+)`).exec(name === '--navy' ? phone : walk)[1] : value
  const hex = /#([\da-f]{6}|[\da-f]{3})\b/i.exec(from)?.[1]
  assert.ok(hex, `no colour for ${property} in ${selector}`)
  return hex.length === 3 ? hex.replace(/./g, '$&$&') : hex
}
const light = hex => {
  const [r, g, b] = hex.match(/../g).map(h => {
    const v = parseInt(h, 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
const paper = colourIn(walk, 'dialog', 'background'),
  ink = colourIn(walk, '.prompt', 'background'),
  navy = colourIn(phone, '.phone-glass', 'background')

test('the keyboard ring shows on the light cards and fields', () => {
  const rings = [
    [walk, ':focus-visible'],
    [walk, '.drop:focus-within'],
    [menu, '.switch input:focus-visible + i'],
    [phone, '.leave-kinds :focus-visible + span'],
  ]
  for (const [css, selector] of rings)
    for (const behind of [paper, 'ffffff'])
      assert.ok(ratio(colourIn(css, selector, 'outline'), behind) >= 3, `${selector} on #${behind}`)
})

test('it is white where the background is dark', () => {
  const dark = [
    [phone, '#phone header button:focus-visible, .home .phone-bar:focus-visible', navy],
    [phone, '.phone-apps button:focus-visible', navy],
    [dev, '.dev :focus-visible', ink],
  ]
  for (const [css, selector, behind] of dark)
    assert.ok(ratio(colourIn(css, selector, 'outline-color'), behind) >= 3, selector)
})

test('the entry of the Esc menu you are on stands out from the dimmed campus, and can be read', () => {
  const on = '#menu nav > button:focus, #menu nav > button:active',
    behind = colourIn(menu, on, 'background')
  assert.ok(ratio(behind, ink) >= 3)
  assert.ok(ratio(behind, colourIn(menu, on, 'color')) >= 4.5)
})

test('over campus the ring has two colours, so one of them shows on anything', () => {
  const halo = colourIn(walk, '#hud :focus-visible', 'box-shadow')
  assert.ok(ratio(halo, colourIn(walk, ':focus-visible', 'outline')) >= 9)
})

test('the edge of a field shows', () => {
  const fields = [
    [walk, "input:not([type='range'], [type='checkbox'], [type='file']), textarea"],
    [walk, '.drop'],
    [menu, '.switch select'],
    [phone, '.photos-panel select, .leave select'],
  ]
  for (const [css, selector] of fields)
    for (const behind of [paper, 'ffffff'])
      assert.ok(ratio(colourIn(css, selector, 'border'), behind) >= 3, `${selector} on #${behind}`)
})
