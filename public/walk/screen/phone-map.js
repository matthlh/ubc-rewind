// The Map app: where you are, which way you face, and a way to anywhere.
import { campusMap } from './map-view.js'
import { goTo, search } from './map-places.js'

export const mapApp = game => ({
  id: 'map',
  name: 'Map',
  icon: 'M12 21c-4-5-6.5-8-6.5-11.5a6.5 6.5 0 0 1 13 0C18.5 13 16 16 12 21zM12 7.5a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 0 0 0-4.4z',
  wide: true,
  open(page) {
    const { el } = game,
      box = el('input', {
        type: 'text',
        placeholder: 'Search buildings and art',
        ariaLabel: 'Search buildings and art',
        autocomplete: 'off',
        enterKeyHint: 'go',
        spellcheck: false,
      }),
      list = el('ul', { className: 'map-found', hidden: true }),
      sheet = el('div', { className: 'map-sheet', hidden: true }),
      find = el('div', { className: 'map-search' }, box, list),
      map = campusMap(game, { pick: choose, above: [box] })
    let found = []
    function choose(p) {
      list.hidden = true
      map.select(p)
      sheet.hidden = !p
      if (!p) return
      const facts = [p.code, p.b?.year && `Since ${p.b.year}`, p.by, p.mark?.nation, p.home && 'Homes']
        .filter(Boolean)
        .join('. ')
      sheet.replaceChildren(
        el('div', {}, el('h3', { textContent: p.name }), facts && el('p', { className: 'hint', textContent: facts })),
        el('button', {
          type: 'button',
          className: 'primary',
          textContent: 'Go there',
          onclick: () => {
            game.closePhone()
            goTo(game, p)
          },
        }),
      )
    }
    box.oninput = () => {
      found = search(map.places, box.value)
      list.hidden = !box.value.trim()
      list.replaceChildren(
        ...(found.length
          ? found.map(p =>
              el(
                'li',
                {},
                el('button', {
                  type: 'button',
                  textContent: p.name,
                  onclick: () => {
                    box.value = p.name
                    choose(p)
                    sheet.querySelector('button').focus()
                  },
                }),
              ),
            )
          : [el('li', { textContent: 'No places match that name.' })]),
      )
    }
    box.onfocus = () => box.select()
    find.onkeydown = e => {
      const all = [...list.querySelectorAll('button')],
        i = all.indexOf(document.activeElement)
      if (e.key === 'Enter' && e.target === box) all[0]?.click()
      else if (e.key === 'ArrowDown') (all[i + 1] ?? all[i])?.focus()
      else if (e.key === 'ArrowUp') (all[i - 1] ?? box).focus()
      else return
      e.preventDefault()
    }
    page.classList.add('map-app')
    page.append(map.node, find, sheet)
  },
})
