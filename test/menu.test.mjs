import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { basename } from 'node:path'
import { KEYS } from '../public/walk/screen/bindings.js'
import { dropHint, extrasOf } from '../public/walk/screen/menu.js'
import { dayOffered, ICONS, tabOf } from '../public/walk/screen/menu-logic.js'
import { FEEDBACK_FORM, feedbackFrom, PHOTO_FORM } from '../public/lib.js'

const dir = new URL('../public/walk/', import.meta.url),
  files = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')),
  code = Object.fromEntries(files.map(f => [basename(f), readFileSync(new URL(f, dir), 'utf8')]))

test('what features add is listed once, and never beside a key that is already there to change', () => {
  const { fixed, ride } = extrasOf([
    ['People', 'F', 'Push someone'],
    ['People', 'KeyY', 'Hold to talk'],
    ['Actions', 'Click', 'Throw'],
    ['Actions', 'Click', 'Throw again'],
    ['Nowhere', 'P', 'Not a group'],
    ['On a ride', 'KeyA KeyD', 'Steer'],
    ['On a ride', 'A D', 'Steer too'],
  ])
  assert.deepEqual(
    fixed.map(k => k[1]),
    ['Mouse', 'Click', 'Esc'],
  )
  assert.deepEqual(
    ride.map(k => k[2]),
    ['Steer'],
  )
  assert.ok(extrasOf().fixed.length, 'nothing added is fine')
  for (const [key, group] of KEYS)
    assert.match(code['menu.js'], new RegExp(`GROUPS = .*'${group}'`), `${key} has a place in the menu`)
})

// The developer tools have their own list on screen, and rewinding is switched off.
test('every key a feature listens for can be seen and changed in the menu', () => {
  const listed = new Set(KEYS.map(([k]) => k))
  for (const [f, src] of Object.entries(code)) {
    if (f === 'dev.js') continue
    for (const m of src.matchAll(/'(Key[A-Z]|Digit\d)'|\b(Key[A-Z]):/g)) {
      const k = m[1] ?? m[2]
      assert.ok(listed.has(k) || k === 'KeyR', `${k} in ${f} is not in KEYS`)
    }
  }
})

test('listeners ask which key was meant, so a changed key works everywhere', () => {
  // These wait for one real key: the menu while you pick a new one, and Esc and the arrows, which never change.
  const real = { 'bindings.js': 9, 'controls.js': 2, 'emotes.js': 1, 'menu.js': 9, 'tab-list.js': 3 }
  for (const [f, src] of Object.entries(code)) {
    const n = src.match(/\b[ek]\.code\b/g)?.length ?? 0
    assert.ok(n <= (real[f] ?? 0), `${f} looks at e.code itself. Use game.codeOf(e)`)
  }
})

test('every game that says it is being played can be quit', () => {
  for (const [f, src] of Object.entries(code)) if (/playing: \(\) =>/.test(src)) assert.match(src, /\bstop[:(,]/, f)
})

test('the feedback form is left empty or is a full web address', () => {
  if (!FEEDBACK_FORM) return assert.equal(feedbackFrom('x'), '')
  assert.equal(new URL(FEEDBACK_FORM).protocol, 'https:')
  // Opened from the game it already says where you are, and nothing else about you.
  const asked = new URL(feedbackFrom('Near Allard Hall (1, -2)')).searchParams
  assert.deepEqual([...asked.values()], ['pp_url', 'Near Allard Hall (1, -2)'])
})

test('the photo form is left empty or is a full web address', () => {
  if (PHOTO_FORM) assert.equal(new URL(PHOTO_FORM).protocol, 'https:')
})

// Browsers block new tabs without a word, and a button that does nothing looks broken. A link the player presses always works.
test('the game never opens a tab by itself', () => {
  for (const [f, src] of Object.entries(code)) assert.doesNotMatch(src, /window\.open\(/, f)
})

test('only the mouse keeper lets go of the mouse, so the game letting go never opens the menu', () => {
  for (const [f, src] of Object.entries(code))
    if (f !== 'mouse.js') assert.doesNotMatch(src, /exitPointerLock/, `${f} should use game.freeMouse()`)
})

test('Settings keeps how campus looks on one tab, whether a setting has an id yet or only a name', () => {
  for (const s of [{ name: 'Graphics' }, { id: 'graphics', name: 'Quality' }, { id: 'bright', name: 'Always bright' }])
    assert.equal(tabOf(s), 'graphics', s.name)
  for (const s of [{ name: 'Time bar' }, { id: 'quests', name: 'Quests' }]) assert.equal(tabOf(s), 'game', s.name)
  // The names it goes by are still the ones in use.
  const all = Object.values(code).join('')
  for (const name of ['Graphics', 'Season', 'Live weather']) assert.ok(all.includes(`name: '${name}'`), name)
})

test('the line of keys names keys that exist, ends with Esc, and can lose one', () => {
  const html = readFileSync(new URL('../index.html', dir), 'utf8'),
    line = html.match(/<p class="keys"[^]*?<\/p>/)[0],
    caps = [...line.matchAll(/<kbd(?: data-key="([^"]+)")?>([^<]+)</g)]
  for (const [, codes] of caps.slice(0, -1))
    for (const c of codes.split(' '))
      assert.ok(
        KEYS.some(([k]) => k === c),
        c,
      )
  for (const c of ['KeyF', 'KeyM', 'Tab']) assert.ok(caps.some(k => k[1] === c))
  // flashlight.js puts its key before the last one.
  assert.equal(caps.at(-1)[2], 'Esc')
  const gone = [],
    node = (name, next) => ({ nextSibling: next, remove: () => gone.push(name) }),
    tab = node('Tab', node('players'))
  dropHint({ querySelector: q => (q === '[data-key="Tab"]' ? tab : null) }, 'Tab')
  assert.deepEqual(gone, ['players', 'Tab'])
})

test('the menu offers the first day until it is finished, and only while it can start', () => {
  const game = (ready, done = []) => ({ guide: { ready }, progress: { done: new Set(done) } })
  assert.equal(dayOffered(game(true)), true)
  assert.equal(dayOffered(game(false)), false, 'it is on already, or there is no Nest yet')
  assert.equal(dayOffered(game(true, ['first-day'])), false, 'Settings has it from then on')
  assert.equal(dayOffered({}), false, 'no first day at all')
})

test('every entry of the menu has a picture', () => {
  const src = code['menu.js'],
    list = src.slice(src.indexOf('const options'), src.indexOf('].filter(Boolean)', src.indexOf('const options'))),
    lines = list.split('\n').filter(l => /\{ id: /.test(l))
  assert.ok(lines.length >= 5)
  for (const l of lines) {
    const id = l.match(/id: '([a-z]+)'/)?.[1]
    assert.ok(/icon: /.test(l) || ICONS[id], `${l.trim()} has no picture`)
  }
  assert.match(list, /fromApp\('people'/)
  assert.match(src, /icon: app\.icon/, 'a page that is an app brings its own')
  for (const d of Object.values(ICONS)) assert.match(d, /^M[\d .a-zA-Z-]+$/)
})
