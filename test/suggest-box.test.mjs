// The suggestions box on a pretend page, against a game server too old to take what is written.
import test from 'node:test'
import assert from 'node:assert/strict'
import { FEEDBACK_FORM, feedbackFrom } from '../public/lib.js'
import { playing } from './helpers/page.mjs'

// Read once, when the game first loads: which server it talks to.
globalThis.location = { protocol: 'https:', host: 'game.example', hash: '' }

async function open(t, answer) {
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    sent.push([url, options])
    return answer?.() ?? new Response('{"suggestions":false}', { status: 404 })
  })
  const p = await playing(t),
    inside = (id, tag) =>
      p
        .$(id)
        .all()
        .filter(n => n.tag === tag)
  return { ...p, sent, inside }
}

test('the button and its key open the box over the game, and never the menu or a tab', async t => {
  const p = await open(t),
    card = p.$('card')
  for (const press of [() => p.down('b', 'KeyB'), () => p.$('feedback-button').onclick()]) {
    press()
    assert.ok(card.open && !p.$('menu').open)
    assert.equal(p.inside('card', 'textarea').length, 1)
    assert.equal(p.doc.activeElement.tag, 'textarea', 'ready to type')
    card.close()
  }
  assert.equal(p.page.opened, 0)
})

test('Suggestions in the Esc menu opens the box as a page of the menu', async t => {
  const p = await open(t)
  p.lose()
  p.inside('menu', 'button')
    .find(b => b.textContent === 'Suggestions' || b.kids.includes('Suggestions'))
    .onclick()
  assert.ok(p.$('menu').open && !p.$('card').open)
  assert.equal(p.inside('menu', 'textarea').length, 1)
  assert.equal(p.page.opened, 0)
})

test('when it could not be sent, the words stay and the form is a link to press', async t => {
  const p = await open(t)
  p.down('b', 'KeyB')
  const [words] = p.inside('card', 'textarea'),
    [form] = p.inside('card', 'form')
  words.value = 'More benches'
  words.oninput()
  await form.onsubmit(new Event('submit'))
  assert.match(p.sent.at(-1)[0], /^https:\/\/game\.example\/api\/suggestions$/)
  assert.equal(words.value, 'More benches')
  const [link] = p.inside('card', 'a')
  if (FEEDBACK_FORM) assert.equal(link.href, feedbackFrom('Near Allard Hall (12, -81)'))
  assert.equal(p.page.opened, 0)
  // Still there after closing it and coming back another way.
  p.$('card').close()
  p.game.openMenu('suggest')
  assert.equal(p.inside('menu', 'textarea')[0].value, 'More benches')
})

test('what was sent is gone from the box', async t => {
  const p = await open(t, () => new Response('{}', { status: 201 }))
  p.down('b', 'KeyB')
  const [words] = p.inside('card', 'textarea'),
    [form] = p.inside('card', 'form')
  words.value = 'More benches'
  words.oninput()
  await form.onsubmit(new Event('submit'))
  assert.match(form.became.kids[0].textContent, /^Sent/)
  p.$('card').close()
  p.$('feedback-button').onclick()
  assert.equal(p.inside('card', 'textarea')[0].value, '')
})
