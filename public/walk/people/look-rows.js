// The rows you choose your looks from: one for each part, on the start screen and in the wardrobe. What there is to choose
// is in look-logic.js. It comes before the campus does, so it needs nothing from the game.
import { el } from '../engine/page.js'
import { avatar } from './avatar.js'
import { style } from './limbs-shape.js'
import { choose, LONG, PARTS, worn } from './look-logic.js'

const hex = c => `#${c.toString(16).padStart(6, '0')}`

// ids: which parts. get(): your look now. pick(look, id): you chose this one, by that part. cover(style): { top: 'why you can't see it' }.
// Put nodes on the page, and call show() whenever the look has changed some other way.
export function lookRows({ ids, get, pick, cover = () => ({}) }) {
  const rows = ids.map(id => {
    const part = PARTS.find(p => p.id === id),
      note = el('small'),
      buttons = part.values.map(([value, name], i) => {
        const b = el('button', { type: 'button', onclick: () => pick(choose(get(), id, i), id) })
        if (part.colour) b.style.setProperty('--is', hex(value))
        else if (id === 'hair') b.append(el('img', { alt: '', width: 40, height: 40, draggable: false }))
        else b.textContent = name
        if (b.textContent) return b
        b.title = name
        b.setAttribute('aria-label', name)
        return b
      }),
      kind = part.colour ? 'colours' : id === 'hair' ? 'heads' : 'words',
      node = el(
        'div',
        { className: 'look-row' },
        el('span', { textContent: part.name }),
        el('div', { className: kind }, ...buttons),
        note,
      )
    node.setAttribute('role', 'group')
    node.setAttribute('aria-label', part.name)
    return { id, node, note, buttons }
  })
  function show() {
    const look = get(),
      own = style(look),
      why = cover(own)
    for (const { id, note, buttons } of rows) {
      const on = worn(id, own)
      buttons.forEach((b, i) => {
        b.setAttribute('aria-pressed', String(i === on))
        if (id === 'hair') b.firstChild.src = avatar(choose(look, id, i))
        if (id === 'bottom')
          b.disabled = own.top === 'coat' && !LONG.includes(PARTS.find(p => p.id === id).values[i][0])
      })
      note.textContent = why[id] ?? (buttons.some(b => b.disabled) ? 'Shorts and skirts don’t go with a coat.' : '')
      note.hidden = !note.textContent
    }
  }
  show()
  return { nodes: rows.map(r => r.node), show }
}
