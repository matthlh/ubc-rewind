// The suggestions box: a few lines of text, kept on the game server with where you stood. Only whoever runs the game reads
// them, on /reports.html. Without a server, or with one too old to take them, the form opens instead.
// menu.js opens it, from the menu, from the button on screen and with B. The rules are in suggest-logic.js.
import { SERVER, suggest } from '../../api.js'
import { FEEDBACK_FORM, feedbackFrom } from '../../lib.js'
import { MOST, readSuggestion } from './suggest-logic.js'

export function makeSuggest(game) {
  const { $, el, me, store } = game
  // Asked ahead of time: a browser only lets a press open the form if nothing is waited for in between.
  let taken = false
  const ask = () =>
    SERVER &&
    fetch(`${SERVER.replace(/^ws/, 'http')}/api/health`, { cache: 'no-store' })
      .then(r => r.json())
      .then(health => (taken = health.suggestions === true))
      .catch(() => {})
  ask()

  const near = () => game.nearestBuilding()?.name ?? (game.region?.() || game.campus.name),
    spot = () => `Near ${near()} (${Math.round(me.pos.x)}, ${Math.round(me.pos.z)})`
  // Some browsers block new tabs, and then pressing the button did nothing at all. A link you press yourself always works.
  // Asking for 'noopener' here would hide whether it opened, so the tab is cut loose afterwards.
  function openForm() {
    document.exitPointerLock?.()
    const link = feedbackFrom(spot()),
      tab = window.open(link, '_blank')
    if (tab) {
      tab.opener = null
      return
    }
    game.card(
      'Suggestions',
      el('p', { textContent: 'Your browser blocked the new tab. Open the form here instead.' }),
      el('a', {
        className: 'primary form-link',
        href: link,
        target: '_blank',
        rel: 'noopener',
        textContent: 'Open the form',
        onclick: () => setTimeout(() => $('card').close()),
      }),
    )
  }

  let draft = '' // kept if you close it halfway
  // Puts the box into any element.
  function fill(root) {
    const words = el('textarea', { rows: 5, maxLength: MOST, value: draft }),
      wrong = el('p', { className: 'error', role: 'alert' }),
      send = el('button', { className: 'primary', textContent: 'Send' }),
      form = el(
        'form',
        { className: 'suggest', noValidate: true },
        el('label', {}, el('span', { textContent: 'What should we add, change or fix?' }), words),
        el('p', {
          className: 'hint',
          textContent: `We also get where your character is standing in the game: near ${near()}. Other players can’t see it.`,
        }),
        wrong,
        send,
      )
    words.oninput = () => {
      draft = words.value
      wrong.textContent = ''
    }
    const formLink = textContent =>
      FEEDBACK_FORM && el('a', { href: feedbackFrom(spot()), target: '_blank', rel: 'noopener', textContent })
    form.onsubmit = async e => {
      e.preventDefault()
      const { ok, no } = readSuggestion({ text: words.value, place: near(), ...me.pos })
      if (no) {
        wrong.textContent = no
        return words.focus()
      }
      send.disabled = true
      send.textContent = 'Sending…'
      wrong.textContent = ''
      const res = await suggest({ ...ok, pass: store.get('rewind-pass', '') }).catch(() => null)
      if (res?.ok) {
        draft = ''
        const done = el('p', {
          className: 'suggest-sent',
          tabIndex: -1,
          role: 'status',
          textContent: 'Sent. Thank you.',
        })
        form.replaceWith(el('div', { className: 'suggest' }, done, formLink('Rate the game in our form')))
        return done.focus()
      }
      send.disabled = false
      send.textContent = 'Send'
      const why = await res?.json().catch(() => null)
      if ([400, 413, 429].includes(res?.status) && why?.error) wrong.textContent = why.error
      else
        wrong.replaceChildren(
          'That didn’t send. Try again',
          ...(FEEDBACK_FORM ? [', or ', formLink('use our form'), '.'] : ['.']),
        )
    }
    root.append(form)
    // On a phone the keyboard would cover half of it before you have read it.
    if (!game.phone) words.focus()
  }
  return {
    // Whether there is anywhere at all to send one.
    any: Boolean(SERVER || FEEDBACK_FORM),
    // The page for the menu, or nothing while only the form will do.
    get page() {
      return taken ? fill : null
    },
    open() {
      if (!taken) {
        ask()
        if (FEEDBACK_FORM) openForm()
        else game.toast('Suggestions can’t be sent right now.')
        return
      }
      const root = el('div')
      game.card('Suggestions', root)
      fill(root)
    },
  }
}
