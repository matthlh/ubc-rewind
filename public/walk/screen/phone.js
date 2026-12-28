// Your phone. I raises it on its home screen, and M on the map. Any feature can put an app on it: see mods.js.
import { keyCap } from './bindings.js'
import { mapApp } from './phone-map.js'
import { photosApp } from './phone-photos.js'
import { sayTime, vancouver } from '../crowd/crowd-plan.js'
import { leaveApp } from './leave.js'
import { moment, shortDate } from '../crowd/timebar-logic.js'

// Along the bottom of the home screen, always in reach. Everything else goes in the rows above.
export const DOCK = ['map', 'photos', 'people', 'settings']

// Feather-light pictures, drawn for this phone. An app without one gets the first letter of its name.
export const picture = d => {
  const NS = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(NS, 'svg'),
    path = document.createElementNS(NS, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', d)
  svg.append(path)
  return svg
}
const signal = () => picture('M3 19v-3M8.7 19v-6M14.4 19V9.5M20 19V5')
const battery = () => {
  const node = picture(
    'M4 7.5h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM22.5 10.8v2.4M5 12h12',
  )
  node.classList.add('phone-battery')
  return node
}
// Ours first, then the rest in the order they came. Broken or doubled ones are left out.
export const appsOf = (own, added = []) => {
  const seen = new Set()
  return [...own, ...added].filter(
    a => a?.id && a.name && typeof a.open === 'function' && !seen.has(a.id) && seen.add(a.id),
  )
}

export default function makePhone(game) {
  const { $, el, me, keys, campus } = game,
    shell = $('phone'),
    own = [mapApp(game), photosApp(game), leaveApp(game)]
  game.apps ??= []
  const back = el(
      'button',
      { type: 'button', className: 'phone-back', onclick: home },
      picture('M14.5 5.5 8 12l6.5 6.5'),
      'Home',
    ),
    title = el('h2', { id: 'phone-title', tabIndex: -1 }),
    key = keyCap('KeyI'),
    away = el(
      'button',
      { type: 'button', className: 'phone-away', ariaLabel: 'Put the phone away', onclick: close },
      'Close ',
      key,
    ),
    screen = el('div', { className: 'phone-screen' }),
    time = el('b'),
    // Drawn only. Signal and battery are always full.
    status = el('div', { className: 'phone-status' }, time, el('span', {}, signal(), battery())),
    bar = el('button', { type: 'button', className: 'phone-bar', onclick: () => (on ? home() : close()) })
  status.setAttribute('aria-hidden', 'true')
  shell.append(
    el(
      'div',
      { className: 'phone-case' },
      el('div', { className: 'phone-glass' }, status, el('header', {}, back, title, away), screen, bar),
      el('i', { className: 'phone-camera' }),
    ),
  )
  const clock = () => game.clock?.t ?? vancouver(Date.now())
  let big = null, // the time on the home screen
    wrote = ''
  function tellTime() {
    const now = sayTime(clock())
    if (now === wrote) return
    wrote = time.textContent = now
    if (big) big.textContent = now
  }

  // What the open app asked to have done when it closes.
  let tidy = null,
    posing = false,
    up = false,
    on = '' // the app that is open, or '' for the home screen
  function leave() {
    const run = tidy
    tidy = null
    try {
      run?.()
    } catch (e) {
      console.error('An app did not close', e)
    }
  }
  function show(name, wide) {
    // Esc was pressed a moment ago, and the browser has not said so yet.
    if (!shell.open) down()
    leave()
    title.textContent = name
    shell.classList.toggle('wide', Boolean(wide))
    shell.classList.remove('home')
    big = null
    const page = el('div', { className: 'phone-page' })
    screen.replaceChildren(page)
    if (!up) {
      up = true
      document.exitPointerLock?.()
      keys.clear()
      // Other people see you looking at it, unless you are busy with something else.
      posing = !me.act
      if (posing) me.act = 'phone'
      if (!shell.open) shell.showModal()
    }
    title.focus()
    return page
  }
  function icon(a) {
    return el(
      'button',
      { type: 'button', onclick: () => open(a.id) },
      Object.assign(el('i', {}, a.icon ? picture(a.icon) : a.name[0].toUpperCase()), { className: `app-${a.id}` }),
      el('span', { textContent: a.name }),
    )
  }
  function home() {
    const page = show('Phone')
    shell.classList.add('home')
    on = ''
    keyCap('KeyI', key)
    bar.setAttribute('aria-label', 'Put the phone away')
    back.hidden = true
    const near = game.nearestBuilding()?.name,
      t = clock(),
      { line, then } = moment(t),
      all = appsOf(own, game.apps),
      docked = DOCK.map(id => all.find(a => a.id === id)).filter(Boolean)
    big = el('strong')
    wrote = ''
    tellTime()
    page.append(
      el(
        'div',
        { className: 'phone-now' },
        big,
        el('span', { textContent: shortDate(Math.floor(t / 1440)) }),
        el('p', {}, el('b', { textContent: line }), then && ` ${then}`),
        el('p', { textContent: near ? `Near ${near}` : game.region?.() || campus.name }),
      ),
      el('div', { className: 'phone-apps' }, ...all.filter(a => !docked.includes(a)).map(icon)),
      el('div', { className: 'phone-apps phone-dock' }, ...docked.map(icon)),
    )
  }
  function open(id) {
    const app = appsOf(own, game.apps).find(a => a.id === id)
    if (!app) return home()
    const page = show(app.name, app.wide)
    on = id
    keyCap(id === 'map' ? 'KeyM' : 'KeyI', key)
    back.hidden = false
    bar.setAttribute('aria-label', 'Home')
    try {
      const done = app.open(page)
      if (typeof done === 'function') tidy = done
    } catch (e) {
      console.error(`The app ${id} did not open`, e)
      page.replaceChildren(el('p', { className: 'phone-note', textContent: 'Couldn’t open this app. Try again.' }))
    }
  }
  function close() {
    if (shell.open) shell.close()
    down()
  }
  // Runs once each time it is put away, by us or by the browser's own Esc.
  function down() {
    if (!up) return
    up = false
    leave()
    screen.replaceChildren()
    if (posing && me.act === 'phone') me.act = ''
    keys.clear()
    game.resume()
  }
  shell.addEventListener('close', () => shell.open || down())
  shell.addEventListener('keydown', e => {
    const code = game.codeOf(e)
    if (
      (code !== 'KeyI' && code !== 'KeyM') ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target.matches('input, textarea, select')
    )
      return
    // The walk must not hear it too, or it would raise the phone again.
    e.stopPropagation()
    e.preventDefault()
    if (e.repeat) return
    // The map key goes to the map first if something else is open.
    if (code === 'KeyM' && on !== 'map') open('map')
    else close()
  })
  // A click on the campus behind it puts it away.
  shell.addEventListener('pointerdown', e => {
    if (e.target === shell) close()
  })
  $('phone-button').onclick = home
  Object.assign(game, { openApp: open, closePhone: close })
  return {
    key(code) {
      if (code !== 'KeyM' && code !== 'KeyI') return false
      if (code === 'KeyM') open('map')
      else home()
      return true
    },
    update() {
      if (up) tellTime()
    },
  }
}
