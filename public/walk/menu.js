// The Esc menu: leave a game, change settings, see every key. The same page is the Settings app on the phone.
// Features add to it with (game.hotkeys ??= []).push([group, key, what it does]) and (game.settings ??= []).push(...): see mods.js.
import { ALONE, MEET } from '../api.js'
import { modesOf } from './board.js'

const GROUPS = ['Move', 'Do things', 'People', 'Get around', 'On a ride']
const BASIC = [
  ['Move', 'W A S D', 'Walk'],
  ['Move', 'Mouse', 'Look around'],
  ['Move', 'Shift', 'Run'],
  ['Move', 'Space', 'Jump'],
  ['Move', 'V', 'See yourself'],
  ['Do things', 'E', 'Use what is in front of you'],
  ['Get around', 'I', 'Phone'],
  ['Get around', 'M', 'Map'],
  ['Get around', 'Esc', 'This menu'],
]
// Every key in its group. The first to claim a key keeps it.
export const keysOf = (added = []) => {
  const seen = new Set(),
    all = [...BASIC, ...added].filter(([g, k]) => GROUPS.includes(g) && !seen.has(g + k) && seen.add(g + k))
  return GROUPS.map(g => [g, all.filter(k => k[0] === g)]).filter(([, list]) => list.length)
}
const ICON = 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4'

export default function menu(game) {
  const { $, el, canvas, state, store, phone } = game
  const keysOn = () => store.get('rewind-keys', true) !== false
  const showKeys = () => {
    $('keys').hidden = !keysOn()
  }
  showKeys()
  game.mouse = Number(store.get('rewind-mouse', 1)) || 1
  if (!phone)
    (game.settings ??= []).unshift({
      name: 'Show the main keys on screen',
      on: keysOn,
      set(on) {
        store.set('rewind-keys', on)
        showKeys()
      },
    })

  function toggle({ name, on, set }) {
    const box = el('input', { type: 'checkbox', checked: on(), onchange: () => set(box.checked) })
    box.setAttribute('role', 'switch')
    return el('label', { className: 'switch' }, el('span', { textContent: name }), box, el('i'))
  }
  function speed() {
    const range = el('input', { type: 'range', min: 0.3, max: 2.5, step: 0.1, value: game.mouse })
    range.oninput = () => {
      game.mouse = Number(range.value)
      store.set('rewind-mouse', game.mouse)
    }
    return el(
      'label',
      { className: 'switch' },
      el('span', { textContent: phone ? 'Look speed' : 'Mouse speed' }),
      range,
    )
  }
  const list = () =>
    el(
      'div',
      { className: 'key-groups' },
      ...keysOf(game.hotkeys).map(([name, keys]) =>
        el(
          'section',
          {},
          el('h3', { textContent: name }),
          el(
            'dl',
            {},
            ...keys.flatMap(([, key, does]) => [
              el('dt', {}, el('kbd', { textContent: key })),
              el('dd', { textContent: does }),
            ]),
          ),
        ),
      ),
    )
  function away() {
    game.closePhone?.()
    if ($('card').open) $('card').close()
  }
  const button = (textContent, act, className = 'plain', autofocus = false) =>
    el('button', {
      autofocus,
      type: 'button',
      className,
      textContent,
      onclick: () => {
        away()
        act?.()
      },
    })
  const playing = () => modesOf(game).filter(m => m.playing?.())
  const page = () =>
    el(
      'div',
      { className: 'menu' },
      el(
        'div',
        { className: 'menu-do' },
        button('Keep playing', null, 'primary', true),
        !ALONE &&
          button('Invite friends', () => (game.lobby?.room || !MEET ? $('invite').click() : game.openApp('people'))),
        button('People', () => game.openApp('people')),
        ...playing().map(m => button(`Quit: ${m.name}`, m.stop)),
        game.guide && button(game.guide.on ? 'Stop showing me around' : 'Show me around', game.guide.toggle),
      ),
      el('div', { className: 'menu-set' }, ...(game.settings ?? []).map(toggle), speed()),
      !phone && list(),
    )
  const open = () => game.card('Menu', page())
  ;(game.apps ??= []).push({ id: 'settings', name: 'Settings', icon: ICON, open: root => root.append(page()) })

  // While you play, the browser holds your mouse, and Esc gives it back without telling the page a key was pressed.
  // So losing the mouse is what opens the menu, unless something else on the page asked for it.
  let held = false
  document.addEventListener('pointerlockchange', () => {
    const had = held
    held = document.pointerLockElement === canvas
    if (held) return document.body.classList.remove('loose')
    if (!had) return
    document.body.classList.add('loose')
    if (!$('talk').hidden) $('talk').hidden = true
    else if (state.started && !game.busy() && !game.cheat.panel && document.hasFocus()) open()
  })
  // With the mouse already free, Esc does reach the page. Left alone it would also close the menu it just opened.
  addEventListener('keydown', e => {
    if (e.code !== 'Escape' || e.repeat || !state.started || game.busy()) return
    if (document.activeElement?.matches?.('input, textarea')) return
    e.preventDefault()
    open()
  })
  return {}
}
