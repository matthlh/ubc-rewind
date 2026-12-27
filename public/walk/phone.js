// Your phone. M raises it on the map, the Phone button on its home screen. Any feature can put an app on it: see mods.js.
import { mapApp } from './phone-map.js'
import { photosApp } from './phone-photos.js'
import { sayTime, vancouver } from './crowd-plan.js'
import { leaveApp } from './leave.js'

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
  const back = el('button', { type: 'button', className: 'phone-back', textContent: 'Apps', onclick: home }),
    title = el('h2', { id: 'phone-title', tabIndex: -1 }),
    away = el(
      'button',
      { type: 'button', className: 'phone-away', ariaLabel: 'Put the phone away', onclick: close },
      'Close ',
      el('kbd', { textContent: 'M' }),
    ),
    screen = el('div', { className: 'phone-screen' })
  shell.append(el('div', { className: 'phone-case' }, el('header', {}, back, title, away), screen))

  // What the open app asked to have done when it closes.
  let tidy = null,
    posing = false,
    up = false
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
  function home() {
    const page = show('Phone')
    back.hidden = true
    const near = game.nearestBuilding()?.name
    page.append(
      el(
        'p',
        { className: 'phone-now' },
        el('strong', { textContent: sayTime(game.clock?.t ?? vancouver(Date.now())) }),
        el('span', { textContent: near ? `Near ${near}` : game.region?.() || campus.name }),
      ),
      el(
        'div',
        { className: 'phone-apps' },
        ...appsOf(own, game.apps).map(a =>
          el(
            'button',
            { type: 'button', onclick: () => open(a.id) },
            el('i', {}, a.icon ? picture(a.icon) : a.name[0].toUpperCase()),
            el('span', { textContent: a.name }),
          ),
        ),
      ),
    )
  }
  function open(id) {
    const app = appsOf(own, game.apps).find(a => a.id === id)
    if (!app) return home()
    const page = show(app.name, app.wide)
    back.hidden = false
    try {
      const done = app.open(page)
      if (typeof done === 'function') tidy = done
    } catch (e) {
      console.error(`The app ${id} did not open`, e)
      page.replaceChildren(el('p', { className: 'phone-note', textContent: 'This app did not open. Try again.' }))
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
    if (e.code !== 'KeyM' || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input, textarea, select')) return
    // The walk must not hear it too, or it would raise the phone again.
    e.stopPropagation()
    e.preventDefault()
    if (!e.repeat) close()
  })
  // A click on the campus behind it puts it away.
  shell.addEventListener('pointerdown', e => {
    if (e.target === shell) close()
  })
  $('phone-button').onclick = home
  Object.assign(game, { openApp: open, closePhone: close })
  return {
    key(code) {
      if (code !== 'KeyM') return false
      open('map')
      return true
    },
  }
}
