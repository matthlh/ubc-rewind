// The card a new player gets before they walk: how light campus is, and how much to draw. Continue sets what you picked, and
// Skip changes nothing. It opens like any other card, so it works with a mouse, keys and touch.
import { LABEL, WELCOME } from './guide-cards.js'
import { codeOf, keyCap } from './bindings.js'

// done(true) runs once it is closed with Continue, or if something else took its place. done(false) runs after Skip.
export function welcome(game, done) {
  const { $, el, phone } = game,
    find = id => game.settings?.find(s => s.id === id)
  // [the setting, what to call it, what there is to pick]
  const rows = [
    [find('bright'), WELCOME.light, WELCOME.bright],
    [find('graphics'), WELCOME.graphics, find('graphics')?.choices()],
  ].filter(([setting]) => setting)
  const picked = rows.map(([setting]) => setting.on())
  let went = false
  const pick = ([, title, choices], i) =>
    el(
      'fieldset',
      { className: 'welcome-pick' },
      el('legend', { textContent: title }),
      ...choices.map(([value, name]) =>
        el(
          'label',
          {},
          el('input', {
            type: 'radio',
            name: `welcome-${i}`,
            checked: value === picked[i],
            onchange: () => (picked[i] = value),
          }),
          el('span', { textContent: name }),
        ),
      ),
    )
  const go = el('button', { type: 'submit', className: 'primary', textContent: WELCOME.go }),
    form = el('form', { className: 'welcome' }, ...rows.map(pick), go)
  form.onsubmit = e => {
    e.preventDefault()
    went = true
    $('card').close()
  }
  game.card(WELCOME.title, form)
  game.closesOn('KeyG')
  const skip = $('card').querySelector('header button')
  skip.replaceChildren(...(phone ? [LABEL.skip] : [`${LABEL.skip} · `, keyCap('KeyG')]))
  // Start pressed with Enter, and held a little long, would press Continue as well.
  $('card').firstElementChild.onkeydown = e => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault()
    // closesOn leaves keys alone in a field, and these choices are fields.
    if (codeOf(e) === 'KeyG' && !e.metaKey && !e.ctrlKey && !e.altKey) $('card').close()
  }
  go.focus()
  $('card').addEventListener(
    'close',
    () => {
      if (went) rows.forEach(([setting], i) => setting.on() === picked[i] || setting.set(picked[i]))
      done(went || !form.isConnected)
    },
    { once: true },
  )
}
