// The Esc menu: a few big options down the right of the screen, the campus still in view beside them. An option either does
// something and closes the menu, or opens one page next to it. The pages for people, clothes and settings are the phone's own apps.
// Features add to it with game.hotkeys.push([group, key, what it does]) and (game.settings ??= []).push(...): see mods.js.
import { ALONE, MEET } from '../api.js'
import { FEEDBACK_FORM, PHOTO_FORM } from '../lib.js'
import { codeOf, isOurs, keyCap, keyName, KEYS, nameCaps, nameOf, pressed, rebind, resetKeys } from './bindings.js'
import { modesOf } from './board.js'

const RIDE = 'On a ride',
  GROUPS = ['Move', 'Do things', 'People', 'Get around', RIDE]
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
const ICON = 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4'

export default function menu(game) {
  const { $, el, canvas, state, store, phone } = game,
    shell = $('menu')
  nameCaps()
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
  // A setting with more than two answers.
  function choice({ name, choices, on, set }) {
    const box = el(
      'select',
      { onchange: () => (set(box.value), fill()) },
      ...choices().map(([value]) => el('option', { value })),
    )
    // Said again after each change, because the names can change too.
    function fill() {
      choices().forEach(([, text], i) => (box.options[i].textContent = text))
      box.value = on()
    }
    fill()
    return el('label', { className: 'switch' }, el('span', { textContent: name }), box)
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
  ;(game.apps ??= []).push({
    id: 'settings',
    name: 'Settings',
    icon: ICON,
    open: root =>
      root.append(
        el(
          'div',
          { className: 'menu-set' },
          ...(game.settings ?? []).map(s => (s.choices ? choice(s) : toggle(s))),
          speed(),
        ),
      ),
  })

  /* ---------- Invite friends ---------- */
  function invitePage(root) {
    const { lobby } = game
    const say = el('p', { className: 'hint', role: 'status' })
    const copy = el('button', {
      type: 'button',
      className: 'primary',
      textContent: 'Copy link',
      onclick: async () => {
        say.textContent = ''
        say.textContent = (await game.invite())
          ? 'Copied. Paste it to a friend.'
          : 'This browser didn’t allow copying. The link is in the address bar.'
      },
    })
    const about = el('p')
    root.append(about, copy, say)
    let drawn = ''
    function draw() {
      const inside = Boolean(lobby?.room),
        now = [inside, lobby?.locked, lobby?.open].join()
      if (now === drawn) return
      drawn = now
      say.textContent = ''
      about.textContent = !inside
        ? 'The link opens the game right where you’re standing.'
        : lobby.locked
          ? 'This lobby is locked, so nobody new can join.'
          : `The link brings friends into this ${lobby.open ? 'public' : 'private'} lobby, right where you’re standing.`
    }
    draw()
    lobby?.changed.add(draw)
    return () => lobby?.changed.delete(draw)
  }

  /* ---------- Keys ---------- */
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

  /* ---------- The menu itself ---------- */
  const app = id => game.apps.find(a => a?.id === id)
  const fromApp = (id, note) => app(id) && { id, name: app(id).name, page: root => app(id).open(root), note }
  // Worked out each time it opens. An option has either page(root), which may return a function to run when it closes, or act().
  const options = () =>
    [
      { id: 'play', name: 'Keep playing', act() {}, note: !phone && 'Esc' },
      ...modesOf(game)
        .filter(m => m.playing?.())
        .map(m => ({ id: `quit-${m.id}`, name: `Quit: ${m.name}`, act: m.stop })),
      // Where players host, there is nothing to invite anyone to until a lobby is open, and People is where you open one.
      { id: 'invite', name: 'Invite friends', page: invitePage, to: MEET && !game.lobby?.room && 'people' },
      fromApp('people', game.lobby?.room && `${game.others.people.size + 1} here`),
      !phone && { id: 'keys', name: 'Keys', page: keysPage },
      PHOTO_FORM && {
        id: 'send-photo',
        name: 'Send a photo',
        note: 'New tab',
        act: () => window.open(PHOTO_FORM, '_blank', 'noopener'),
      },
      fromApp('wardrobe'),
      fromApp('settings'),
      FEEDBACK_FORM && {
        id: 'feedback',
        name: 'Send feedback',
        note: 'New tab',
        act: () => window.open(FEEDBACK_FORM, '_blank', 'noopener'),
      },
      game.guide && {
        id: 'guide',
        name: game.guide.on ? 'Stop showing me around' : 'Show me around',
        act: game.guide.toggle,
      },
    ].filter(Boolean)

  const nav = el('nav', { ariaLabel: 'Menu' }),
    page = el('section', { id: 'menu-page', hidden: true }),
    narrow = matchMedia('(max-width: 760px)')
  shell.append(nav, page)
  let buttons = new Map(),
    chosen = '',
    tidy = null
  function leave() {
    const run = tidy
    tidy = null
    try {
      run?.()
    } catch (e) {
      console.error('A page of the menu did not close', e)
    }
  }
  // Beside the options, or on a small screen right below the one it belongs to.
  function place() {
    const b = buttons.get(chosen)
    if (b && narrow.matches) b.after(page)
    else shell.append(page)
  }
  narrow.addEventListener('change', place)
  function choose(option) {
    leave()
    chosen = option && option.id !== chosen ? option.id : ''
    for (const [id, b] of buttons) if (b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', id === chosen)
    page.hidden = !chosen
    page.replaceChildren()
    shell.classList.toggle('paged', Boolean(chosen))
    place()
    if (!chosen) return
    const root = el('div', { className: 'menu-body' })
    page.className = `menu-${chosen}`
    page.setAttribute('aria-label', option.name)
    page.append(el('h2', { textContent: option.name }), root)
    page.scrollTop = 0
    try {
      const done = option.page(root)
      if (typeof done === 'function') tidy = done
    } catch (e) {
      console.error(`The menu page ${chosen} did not open`, e)
      root.replaceChildren(el('p', { className: 'hint', textContent: 'Couldn’t open this page. Try again.' }))
    }
    if (narrow.matches) buttons.get(chosen)?.scrollIntoView({ block: 'start' })
  }
  function open(id) {
    if (shell.open) return
    // Never two things at once.
    game.closePhone?.()
    if ($('card').open) $('card').close()
    document.exitPointerLock?.()
    game.keys.clear()
    buttons = new Map()
    const all = options(),
      meant = o => all.find(p => p.id === o?.to) ?? o
    nav.replaceChildren(
      el('h2', { textContent: 'Menu' }),
      ...all.map(o => {
        const b = el(
          'button',
          {
            type: 'button',
            className: o.id === 'play' ? 'play' : '',
            onclick: () => {
              if (o.page) return choose(meant(o))
              shell.close()
              o.act()
            },
          },
          el('span', { textContent: o.name }),
          o.note && el('small', { textContent: o.note }),
        )
        if (o.page && meant(o) === o) {
          b.setAttribute('aria-expanded', 'false')
          b.setAttribute('aria-controls', 'menu-page')
        }
        buttons.set(o.id, b)
        return b
      }),
    )
    chosen = ''
    choose(null)
    shell.showModal()
    // Short messages have to stay readable over the menu, and only what is inside it is drawn on top.
    shell.append($('toast'))
    const first = id && meant(all.find(o => o.id === id && o.page))
    if (first) choose(first)
    buttons.get(first ? first.id : 'play').focus()
  }
  nav.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key],
      list = [...buttons.values()],
      at = list.indexOf(e.target)
    if (!step || at < 0) return
    e.preventDefault()
    list[(at + step + list.length) % list.length].focus()
  })
  // A click on the campus beside it goes back to playing.
  shell.addEventListener('pointerdown', e => {
    if (e.target === shell) shell.close()
  })
  shell.addEventListener('close', () => {
    leave()
    page.replaceChildren()
    document.body.append($('toast'))
    game.keys.clear()
    game.resume()
  })
  game.openMenu = open
  game.closeMenu = () => shell.open && shell.close()
  $('menu-button').onclick = () => open()

  // While you play, the browser holds your mouse, and Esc gives it back without telling the page a key was pressed.
  // So losing the mouse is what opens the menu, unless something else on the page asked for it.
  let held = false
  document.addEventListener('pointerlockchange', () => {
    const had = held
    held = document.pointerLockElement === canvas
    // It was asked for just before the menu opened.
    if (held && shell.open) return document.exitPointerLock()
    if (held) return document.body.classList.remove('loose')
    if (!had) return
    document.body.classList.add('loose')
    if (!$('talk').hidden) $('talk').hidden = true
    else if (game.wheel?.open) {
      game.wheel.close()
      game.resume()
    } else if (state.started && !game.busy() && !game.cheat.panel && document.hasFocus()) open()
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
