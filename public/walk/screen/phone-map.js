// The Map app: where you are, which way you face, and a way to anywhere: straight there, or on foot with the way shown.
import { campusMap } from './map-view.js'
import { SUGGESTED } from './map-names.js'
import { goTo, knownAs, search, spotOf } from './map-places.js'
import { distance, reachable, sayFar } from './waypoint-logic.js'

export const mapApp = game => ({
  id: 'map',
  name: 'Map',
  icon: 'M12 21c-4-5-6.5-8-6.5-11.5a6.5 6.5 0 0 1 13 0C18.5 13 16 16 12 21zM12 7.5a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 0 0 0-4.4z',
  wide: true,
  open(page) {
    const { el } = game,
      box = el('input', {
        type: 'text',
        placeholder: 'Search places and things to do',
        ariaLabel: 'Search places and things to do',
        autocomplete: 'off',
        enterKeyHint: 'go',
        spellcheck: false,
      }),
      list = el('ul', { className: 'map-found', hidden: true }),
      sheet = el('div', { className: 'map-sheet', hidden: true }),
      find = el('div', { className: 'map-search' }, box, list),
      map = campusMap(game, { pick: choose, above: [box, sheet] }),
      ideas = SUGGESTED.map(name => map.places.find(p => p.name === name)).filter(Boolean)
    const button = (textContent, onclick, className = '') =>
        el('button', { type: 'button', className, textContent, onclick }),
      stop = () =>
        button('Stop showing the way', () => {
          game.waypoint.clear()
          choose(null)
        })
    // Some works share a name, so where it is counts too.
    const isLed = p => {
      const led = game.waypoint?.at
      return Boolean(led) && led.name === p.name && distance(led, reachable(spotOf(p), game.buildings)) < 5
    }
    // led is where you are being shown the way to. With nothing picked, the sheet is about that.
    function fill(p) {
      const led = game.waypoint?.at
      sheet.hidden = !p && !led
      if (sheet.hidden) return
      if (!p)
        return sheet.replaceChildren(
          el(
            'div',
            {},
            el('h3', { textContent: led.name }),
            el('p', {
              className: 'hint',
              textContent: `Showing the way. ${sayFar(distance(game.me.pos, led))} from you`,
            }),
          ),
          el('div', { className: 'map-go' }, stop()),
        )
      const facts = [
        p.also && `Also called ${p.also.join(', ')}`,
        p.code,
        p.b?.year && `Since ${p.b.year}`,
        p.by,
        p.mark?.nation,
        p.home && 'Homes',
      ]
        .filter(Boolean)
        .join('. ')
      const go = () => {
        if (isLed(p)) game.waypoint.clear()
        game.closePhone()
        goTo(game, p)
      }
      const show = () => {
        game.waypoint.set(spotOf(p))
        game.closePhone()
      }
      sheet.replaceChildren(
        el('div', {}, el('h3', { textContent: p.name }), facts && el('p', { className: 'hint', textContent: facts })),
        el(
          'div',
          { className: 'map-go' },
          button('Go there', go, 'primary'),
          game.waypoint && (isLed(p) ? stop() : button('Show the way', show)),
        ),
      )
    }
    function choose(p) {
      list.hidden = true
      fill(p)
      map.select(p)
    }
    const row = p => {
      const known = knownAs(p, box.value)
      return el(
        'li',
        {},
        el(
          'button',
          {
            type: 'button',
            onclick: () => {
              box.value = p.name
              choose(p)
              sheet.querySelector('button').focus()
            },
          },
          p.name,
          known && el('small', { textContent: known }),
        ),
      )
    }
    const empty = () => !box.value.trim()
    function look() {
      const found = empty() ? ideas : search(map.places, box.value, 8, game.me.pos)
      list.hidden = empty() && !ideas.length
      list.replaceChildren(
        ...(empty() ? [el('li', { className: 'hint', textContent: 'Places to start' })] : []),
        ...(found.length ? found.map(row) : [el('li', { textContent: 'No places match that name.' })]),
      )
    }
    box.oninput = look
    box.onfocus = () => {
      box.select()
      if (empty()) look()
    }
    // The suggestions go when you look elsewhere. Pressing one must not count as that before the click lands.
    list.onmousedown = e => e.preventDefault()
    find.addEventListener('focusout', e => {
      if (empty() && !find.contains(e.relatedTarget)) list.hidden = true
    })
    find.onkeydown = e => {
      const all = [...list.querySelectorAll('button')],
        i = all.indexOf(document.activeElement)
      if (e.key === 'Enter' && e.target === box) empty() || all[0]?.click()
      else if (e.key === 'ArrowDown') (all[i + 1] ?? all[i])?.focus()
      else if (e.key === 'ArrowUp') (all[i - 1] ?? box).focus()
      else return
      e.preventDefault()
    }
    page.classList.add('map-app')
    page.append(map.node, find, sheet)
    fill(null)
  },
})
