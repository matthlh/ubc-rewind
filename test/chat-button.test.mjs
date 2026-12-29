// Phones have no Enter key, so the chat box needs a button of its own there, and only there.
import test from 'node:test'
import assert from 'node:assert/strict'
import make from '../public/walk/screen/chat-button.js'

// Just enough of the page and the game: the chat box, the touch buttons that were made, and what was called.
function fake(phone) {
  const calls = [],
    made = [],
    talk = { hidden: true },
    game = {
      phone,
      $: id => (id === 'talk' ? talk : null),
      button(text, act) {
        const b = { text, act, pressed: null, setAttribute: (k, v) => k === 'aria-pressed' && (b.pressed = String(v)) }
        made.push(b)
        return b
      },
      talk: () => {
        calls.push('talk')
        talk.hidden = false
      },
      resume: () => calls.push('resume'),
    }
  return { game, made, calls, talk }
}

test('a phone gets one Chat button, and a computer gets none', () => {
  const phone = fake(true)
  make(phone.game)
  assert.deepEqual(
    phone.made.map(b => b.text),
    ['Chat'],
  )
  const computer = fake(false),
    mod = make(computer.game)
  assert.equal(computer.made.length, 0)
  assert.deepEqual(mod, {})
})

test('tapping Chat opens the box, and tapping it again closes it without sending', () => {
  const { game, made, calls, talk } = fake(true)
  make(game)
  const [chat] = made
  chat.act()
  assert.deepEqual(calls, ['talk'])
  assert.equal(talk.hidden, false)
  chat.act()
  assert.deepEqual(calls, ['talk', 'resume'])
  assert.equal(talk.hidden, true)
})

test('the button shows as pressed while the box is open, however it was opened or closed', () => {
  const { game, made, talk } = fake(true),
    mod = make(game),
    [chat] = made
  assert.equal(chat.pressed, 'false')
  talk.hidden = false // opened with Enter, from a keyboard
  mod.update()
  assert.equal(chat.pressed, 'true')
  talk.hidden = true // sent, which closes it
  mod.update()
  assert.equal(chat.pressed, 'false')
})
