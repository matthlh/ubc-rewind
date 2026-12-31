// The Esc menu: a short list in the middle of the screen, over a dimmed campus. An entry either does something and closes the
// menu, or opens a page in place of the list. Esc goes back to the list, and from there to the game.
// The pages for your server, your character and the switches are the phone's own apps.
// Features add to it with game.hotkeys.push([group, key, what it does]) and (game.settings ??= []).push(...): see mods.js.
import { ALONE } from '../../api.js'
import { codeOf, isOurs, keyCap, keyName, KEYS, nameCaps, nameOf, pressed, rebind, resetKeys } from './bindings.js'
import { modesOf } from '../play/board.js'
import { picture } from './phone.js'
import { makeSuggest } from './suggest.js'
import { dayOffered, ICONS, tabOf } from './menu-logic.js'
import { updatedOf, versionIn } from './updated-logic.js'

const RIDE = 'On a ride',
  GROUPS = ['Move', 'Actions', 'People', 'Get around', 'Volleyball', RIDE]
const MOUSE = ['Move', 'Mouse', 'Look around'],
  ESC = ['Get around', 'Esc', 'This menu']
// 'E' and 'KeyE' are the same key, whichever way a feature wrote it.
const proper = word => (/^[A-Z]$/.test(word) ? `Key${word}` : word === 'Shift' ? 'ShiftLeft' : word)
// What features added that can't be changed on its own: the mouse, and what the usual keys do on a ride. A key that is
// already in KEYS is left out, and so is anything said twice.
export function extrasOf(added = []) {
  const seen = new Set(),
    all = [MOUSE, ...added, ESC].filter(([group, key]) => {
      const codes = key.split(' ').map(proper)
      if (!GROUPS.includes(group) || (group !== RIDE && codes.some(isOurs))) return false
      const id = (group === RIDE) + codes.join()
      return !seen.has(id) && seen.add(id)
    })
  return { fixed: all.filter(k => k[0] !== RIDE), ride: all.filter(k => k[0] === RIDE) }
}
// Takes a key out of the line at the bottom, with the word after it.
export function dropHint(line, code) {
  const cap = line.querySelector(`[data-key="${code}"]`)
  cap?.nextSibling?.remove()
  cap?.remove()
}
const ICON = 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4'

export default function menu(game) {
  const { $, el, canvas, state, store, phone } = game,
    shell = $('menu')
  nameCaps()
  if (ALONE) dropHint($('keys'), 'Tab')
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

  /* ---------- Settings, which is also an app on the phone ---------- */
  function toggle({ name, on, set }) {
    const box = el('input', { type: 'checkbox', checked: on(), onchange: () => set(box.checked) })
    box.setAttribute('role', 'switch')
    return el('label', { className: 'switch' }, el('span', { textContent: name }), box, el('i'))
  }
  // A setting with more than two answers. about() may say in a line what the chosen one means.
  function choice({ name, choices, on, set, about }) {
    const note = about && el('p', { id: `about-${name.toLowerCase()}`, className: 'hint' })
    const box = el(
      'select',
      { onchange: () => (set(box.value), fill()) },
      ...choices().map(([value]) => el('option', { value })),
    )
    // Said again after each change, because the names can change too.
    function fill() {
      choices().forEach(([, text], i) => (box.options[i].textContent = text))
      box.value = on()
      if (note) note.textContent = about()
    }
    fill()
    if (note) box.setAttribute('aria-describedby', note.id)
    return [el('label', { className: 'switch' }, el('span', { textContent: name }), box), note].filter(Boolean)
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
  const rows = list => list.flatMap(s => (s.choices ? choice(s) : toggle(s)))
  const settings = tab => (game.settings ?? []).filter(s => !tab || tabOf(s) === tab)
  // Put there by scripts/build-site.mjs. A copy running on your own computer has none.
  const version = versionIn(document)
  // The switches, then your first day again while it can start, then which version this is.
  function general(root, tab) {
    root.append(el('div', { className: 'menu-set' }, ...rows(settings(tab)), speed()))
    if (game.guide?.ready)
      root.append(
        el('button', {
          type: 'button',
          className: 'plain menu-guide',
          textContent: game.guide.label,
          onclick: () => {
            game.closePhone?.()
            game.closeMenu()
            game.guide.start()
          },
        }),
      )
    if (version) root.append(el('p', { className: 'version', textContent: `Version: ${version}` }))
  }
  ;(game.apps ??= []).push({ id: 'settings', name: 'Settings', icon: ICON, open: root => general(root) })

  /* ---------- Keybinds ---------- */
  function keysPage(root) {
    const say = el('p', { role: 'status' }),
      hello = 'Click a key to change it.',
      rows = new Map(), // game key: its button
      job = new Map(KEYS.map(([code, , does]) => [code, does]))
    let asking = '' // the game key that is waiting for a new one
    function show() {
      for (const [code, b] of rows) {
        const on = asking === code
        b.textContent = on ? 'Press a key' : keyName(code)
        b.classList.toggle('asking', on)
        b.setAttribute('aria-label', on ? `Press a key for: ${job.get(code)}` : `${job.get(code)}: ${keyName(code)}`)
      }
      reset.disabled = KEYS.every(([code]) => pressed(code) === code)
    }
    function ask(code) {
      asking = code
      show()
      say.textContent = code ? 'Press the key you want to use, or Esc to cancel.' : hello
    }
    const reset = el('button', {
      type: 'button',
      className: 'quiet',
      textContent: 'Reset keys',
      onclick: () => {
        resetKeys()
        ask('')
        say.textContent = 'Your keys are back to their defaults.'
      },
    })
    const button = code => {
      const b = el('button', {
        type: 'button',
        className: 'key',
        onclick: () => {
          b.focus()
          ask(asking === code ? '' : code)
        },
        onblur: () => asking === code && ask(''),
      })
      rows.set(code, b)
      return b
    }
    // Heard before anything else, so Esc, Tab and Enter can be answers too.
    let swallow = ''
    const hear = e => {
      if (!asking) return
      // Reloading, or switching to another app, still works.
      if (e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat) return
      swallow = e.code
      const code = asking
      if (e.code === 'Escape') return ask('')
      const other = KEYS.find(([k]) => k !== code && pressed(k) === e.code)?.[0],
        old = keyName(code)
      if (!rebind(code, e.code)) {
        say.textContent = `${nameOf(e.code) || 'That key'} can’t be used. Press another one, or Esc to cancel.`
        return
      }
      ask('')
      say.textContent = `${job.get(code)} is now ${keyName(code)}${other ? `, and ${job.get(other)} is now ${old}` : ''}.`
    }
    // In some browsers letting go of the space bar presses the button, which would ask all over again.
    const letGo = e => {
      if (e.code === swallow) e.preventDefault()
      swallow = ''
    }
    addEventListener('keydown', hear, true)
    addEventListener('keyup', letGo, true)

    const section = (name, list) =>
      el('section', {}, el('h3', { textContent: name }), el('ul', {}, ...list.map(kids => el('li', {}, ...kids))))
    const { fixed, ride } = extrasOf(game.hotkeys),
      still = ([, key, does]) => [
        el('span', { textContent: does }),
        key.split(' ').map(proper).every(isOurs)
          ? keyCap(key.split(' ').map(proper).join(' '))
          : el('kbd', { textContent: key }),
      ],
      mine = KEYS.filter(([, group]) => !(ALONE && group === 'People'))
    root.append(
      el('div', { className: 'keys-say' }, say, reset),
      el(
        'div',
        { className: 'keys-all' },
        ...GROUPS.map(g => [g, mine.filter(k => k[1] === g)])
          .filter(([, list]) => list.length)
          .map(([g, list]) =>
            section(
              g,
              list.map(([code, , does]) => [el('span', { textContent: does }), button(code)]),
            ),
          ),
        ride.length && section(RIDE, ride.map(still)),
        section('Always the same', fixed.map(still)),
      ),
    )
    ask('')
    return () => {
      removeEventListener('keydown', hear, true)
      removeEventListener('keyup', letGo, true)
    }
  }

  /* ---------- Settings, in tabs ---------- */
  const TABS = [
    ['game', 'Game', root => general(root, 'game')],
    ['graphics', 'Graphics', root => root.append(el('div', { className: 'menu-set' }, ...rows(settings('graphics'))))],
    !phone && ['keys', 'Keybinds', keysPage],
  ].filter(Boolean)
  function settingsPage(root, first) {
    const body = el('div', { id: 'menu-tab', role: 'tabpanel' }),
      list = el('div', { className: 'menu-tabs', role: 'tablist', ariaLabel: 'Settings' })
    let run = null
    const tabs = TABS.map(([id, name, fill]) => {
      const b = el('button', { type: 'button', role: 'tab', id: `menu-tab-${id}`, textContent: name })
      b.setAttribute('aria-controls', body.id)
      const show = () => {
        run?.()
        for (const t of tabs) {
          t.b.setAttribute('aria-selected', String(t.b === b))
          t.b.tabIndex = t.b === b ? 0 : -1
        }
        body.setAttribute('aria-labelledby', b.id)
        body.replaceChildren()
        root.scrollTop = 0
        run = fill(body)
      }
      b.onclick = show
      return { id, b, show }
    })
    list.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key],
        at = tabs.findIndex(t => t.b === e.target)
      if (!step || at < 0) return
      e.preventDefault()
      const next = tabs[(at + step + tabs.length) % tabs.length]
      next.show()
      next.b.focus()
    })
    list.append(...tabs.map(t => t.b))
    root.before(list)
    root.append(body)
    const now = tabs.find(t => t.id === first) ?? tabs[0]
    now.show()
    // So the arrow keys change tabs straight away.
    now.b.focus()
    return () => run?.()
  }

  /* ---------- The menu itself ---------- */
  const suggest = makeSuggest(game)
  game.report = suggest.any && suggest.open
  $('feedback-button').hidden = !suggest.any
  $('feedback-button').onclick = suggest.open
  const fromApp = (id, name) => {
    const app = game.apps.find(a => a?.id === id)
    return app && { id, name, icon: app.icon, page: app.open }
  }
  // Worked out each time it opens. An entry has either page(root), which may return a function to run when it closes, or act().
  // Its picture is its own icon, or the one menu-logic.js has for its id.
  const options = () =>
    [
      { id: 'play', name: 'Resume', key: 'Escape', act() {} },
      // Here until it is finished. After that Settings has it, and the list is short again.
      dayOffered(game) && { id: 'day', name: game.guide.label, act: () => game.guide.start() },
      ...modesOf(game)
        .filter(m => m.playing?.())
        .map(m => ({ id: `quit-${m.id}`, name: `Quit: ${m.name}`, icon: ICONS.quit, act: m.stop })),
      fromApp('people', 'Private server'),
      fromApp('wardrobe', 'Character'),
      { id: 'settings', name: 'Settings', icon: ICON, page: settingsPage },
      suggest.any && { id: 'suggest', name: 'Suggestions', key: 'KeyB', page: suggest.page },
      game.mainMenu && { id: 'main', name: 'Main menu', act: () => game.mainMenu() },
    ].filter(Boolean)

  const nav = el('nav', { ariaLabel: 'Menu' }),
    title = el('h2', { id: 'menu-title' }),
    back = el(
      'button',
      { type: 'button', className: 'menu-back', onclick: goBack },
      picture('M14.5 5.5 8 12l6.5 6.5'),
      'Back',
    ),
    slot = el('div'),
    page = el('section', { hidden: true }, el('header', {}, back, title), slot)
  if (!phone) back.append(el('kbd', { textContent: 'Esc' }))
  page.setAttribute('aria-labelledby', title.id)
  shell.append(nav, page)
  // When the game was last updated, in the corner while the list is up. A page would be under it on a small screen.
  if (version) shell.append(el('p', { className: 'updated', textContent: updatedOf(version) }))
  let buttons = new Map(),
    chosen = '', // the page that is open, or '' for the list
    tidy = null
  function leave() {
    const run = tidy
    tidy = null
    try {
      run?.()
    } catch (e) {
      console.error('A page of the menu did not close', e)
    }
    slot.replaceChildren()
  }
  function choose(option, tab) {
    leave()
    chosen = option.id
    nav.hidden = true
    page.hidden = false
    page.className = `menu-${chosen}`
    title.textContent = option.name
    const root = el('div', { className: 'menu-body' })
    slot.append(root)
    back.focus()
    try {
      const done = option.page(root, tab)
      if (typeof done === 'function') tidy = done
    } catch (e) {
      console.error(`The menu page ${chosen} did not open`, e)
      root.replaceChildren(el('p', { className: 'hint', textContent: 'Couldn’t open this page. Try again.' }))
    }
  }
  // Back to the list, on the entry you came from.
  function goBack() {
    const from = chosen
    leave()
    chosen = ''
    page.hidden = true
    nav.hidden = false
    buttons.get(from)?.focus()
  }
  const oneBack = () => (chosen ? goBack() : shell.close())
  function open(id) {
    if (shell.open) return
    // Never two things at once.
    game.closePhone?.()
    if ($('card').open) $('card').close()
    game.freeMouse()
    game.keys.clear()
    const all = options()
    buttons = new Map(
      all.map(o => [
        o.id,
        el(
          'button',
          {
            type: 'button',
            onclick: () => {
              if (o.page) return choose(o)
              shell.close()
              o.act()
            },
          },
          picture(o.icon ?? ICONS[o.id]),
          o.name,
          o.key && keyCap(o.key),
        ),
      ]),
    )
    nav.replaceChildren(el('h2', { textContent: 'UBC Rewind' }), ...buttons.values())
    goBack()
    shell.showModal()
    // Short messages have to stay readable over the menu, and only what is inside it is drawn on top.
    shell.append($('toast'))
    // Inviting and the keys were once pages of their own.
    const [want, tab] = { invite: ['people'], keys: ['settings', 'keys'] }[id] ?? [id],
      first = all.find(o => o.id === want && o.page)
    if (first) choose(first, tab)
    else buttons.get('play').focus()
  }
  nav.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key],
      list = [...buttons.values()],
      at = list.indexOf(e.target)
    if (!step || at < 0) return
    e.preventDefault()
    list[(at + step + list.length) % list.length].focus()
  })
  // The mouse and the keys move the same mark, so there is only ever one.
  nav.addEventListener('pointermove', e => {
    const b = e.pointerType === 'mouse' && e.target.closest('button')
    if (b && b !== document.activeElement) b.focus({ preventScroll: true })
  })
  shell.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    // Left alone, the browser would close the whole menu, and the listener below would open it again.
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) oneBack()
  })
  // The back button of an Android phone.
  shell.addEventListener('cancel', e => {
    if (e.target !== shell || !chosen) return
    e.preventDefault()
    goBack()
  })
  // So does a press on the campus around it.
  shell.addEventListener('mousedown', e => {
    if (e.target !== shell) return
    e.preventDefault() // or the press would take the focus off the list again
    oneBack()
  })
  shell.addEventListener('close', e => {
    if (e.target !== shell) return
    leave()
    chosen = ''
    document.body.append($('toast'))
    game.keys.clear()
    game.resume()
  })
  game.openMenu = open
  game.closeMenu = () => shell.open && shell.close()
  $('menu-button').onclick = () => open()

  // While you play, the browser holds your mouse, and Esc gives it back without telling the page a key was pressed.
  // So losing the mouse is what opens the menu, unless the game let go of it, or it is still the Esc that closed something.
  // See mouse.js.
  let held = false
  document.addEventListener('pointerlockchange', () => {
    const had = held
    held = document.pointerLockElement === canvas
    // It was asked for just before the menu opened.
    if (held && shell.open) return game.freeMouse()
    // look-logic.js takes the line "Click to look around" away.
    if (held) return
    if (!had) return
    document.body.classList.add('loose')
    if (!$('talk').hidden) $('talk').hidden = true
    else if (game.wheel?.open) {
      game.wheel.close()
      game.resume()
    } else if (game.mouseLetGo() && state.started && !game.busy() && !game.cheat.panel && document.hasFocus()) open()
  })
  // With the mouse already free, Esc does reach the page. Left alone it would also close the menu it just opened.
  addEventListener('keydown', e => {
    if (codeOf(e) !== 'Escape' || e.repeat || !state.started || game.busy()) return
    if (document.activeElement?.matches?.('input, textarea')) return
    e.preventDefault()
    open()
  })
  return {}
}
