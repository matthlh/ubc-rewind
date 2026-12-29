// Hold T for a wheel of poses, move the mouse to one and let go. After a quick tap the wheel stays open instead, and a click
// or T again picks. Esc, or any other key, puts it away. On a phone the Emote button opens it, and you tap one.
// The three that take two people sit together on the right, in their own colour. pairs.js does those.
import { isOurs } from '../screen/bindings.js'
import { icon } from './emotes-icons.js'
import { aimed, FAR, letGo } from './emotes-logic.js'
import { KINDS, TITLES } from './pairs-logic.js'

const WHEEL = [
  ...[
    ['wave', 'Wave'],
    ['clap', 'Clap'],
    ['cheer', 'Cheer'],
  ],
  ...KINDS.map((name, i) => [name, TITLES[i]]),
  ...[
    ['point', 'Point'],
    ['shrug', 'Shrug'],
    ['flex', 'Flex'],
  ],
  ...[
    ['dance', 'Dance'],
    ['jacks', 'Star jumps'],
    ['pushups', 'Push-ups'],
    ['lie', 'Lie down'],
    ['sit', 'Sit'],
    ['bow', 'Bow'],
  ],
]
// The ring, and the thick piece of it beside the one you point at, which is as long as each one's share of the circle.
const share = Math.PI / WHEEL.length,
  end = `${(50 * Math.sin(share)).toFixed(2)} ${(-50 * Math.cos(share)).toFixed(2)}`,
  RING = '<circle r="50"/>',
  ARC = `<path d="M-${end}A50 50 0 0 1 ${end}"/>`

export default function make(game) {
  const { el, $, phone } = game
  let open = false,
    chosen = -1,
    since = null, // when the key went down, for as long as it is held
    x = 0,
    y = 0
  const middle = el('b', { className: 'says', role: phone ? 'button' : null }),
    ring = el('div', {
      className: 'ring',
      innerHTML: `<svg viewBox="-50 -50 100 100" aria-hidden="true"><g>${RING}</g>${RING}<g class="arc"><g>${ARC}</g>${ARC}</g></svg>`,
    }),
    spokes = WHEEL.map(([name, text], i) => {
      const b = el('button', { type: 'button', ariaLabel: text, tabIndex: -1, onclick: () => close(name) }, icon(name)),
        a = (i / WHEEL.length) * Math.PI * 2
      // A mouse shows the name in the middle. A thumb can't, so there each has its own.
      if (phone) b.append(el('span', { textContent: text }))
      b.classList.toggle('two', KINDS.includes(name))
      b.style.setProperty('--x', Math.sin(a).toFixed(3))
      b.style.setProperty('--y', (-Math.cos(a)).toFixed(3))
      return b
    }),
    wheel = el('div', { className: 'wheel drawn', hidden: true }, ring, middle, ...spokes)
  if (phone)
    wheel.onclick = e => {
      if (e.target === wheel || e.target === middle) close()
    }
  $('hud').append(wheel)

  // What the middle says: what is chosen, or what to do.
  function label() {
    const [name, text] = WHEEL[chosen] ?? [],
      todo = phone
        ? 'Close'
        : since === null
          ? 'Point at one, then click or press again'
          : `Hold ${game.keyName('KeyT')}, point at one, then let go`
    middle.replaceChildren(text ?? todo)
    if (KINDS.includes(name)) middle.append(el('small', { textContent: 'with someone close by' }))
  }
  function choose(i) {
    spokes[chosen]?.classList.remove('on')
    chosen = i
    spokes[i]?.classList.add('on')
    wheel.classList.toggle('chosen', i >= 0)
    if (i >= 0) ring.style.setProperty('--turn', `${(i / WHEEL.length) * 360}deg`)
    label()
  }
  function show() {
    open = true
    x = y = 0
    choose(-1)
    wheel.hidden = false
  }
  function close(name) {
    open = false
    since = null
    wheel.hidden = true
    // Those say for themselves why not.
    if (KINDS.includes(name)) game.pair?.(name)
    else if (name && !game.emote?.(name)) game.toast('Stand still with nothing in the way first')
  }
  const pick = () => close(WHEEL[chosen]?.[0])
  function aim(e) {
    if (!open || phone) return
    // The view stays still while you choose.
    e.stopPropagation()
    if (document.pointerLockElement) {
      x += e.movementX
      y += e.movementY
    } else {
      // With the mouse free, it is wherever you see it.
      x = e.clientX - innerWidth / 2
      y = e.clientY - innerHeight / 2
    }
    const d = Math.hypot(x, y)
    if (d > FAR) {
      x *= FAR / d
      y *= FAR / d
    }
    const i = aimed(x, y, WHEEL.length, chosen)
    if (i !== chosen) choose(i)
  }
  addEventListener('mousemove', aim, true)
  // The click that picks must not also throw what you hold, or draw with it. It picks at the very end, when the button is up.
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
    addEventListener(
      type,
      e => {
        if (!open || phone) return
        e.stopPropagation()
        e.preventDefault()
        if (type !== 'click') return
        aim(e)
        pick()
      },
      true,
    )
  addEventListener('blur', () => open && close())
  // While the mouse is free, Esc reaches the page. It closes the wheel and nothing else.
  addEventListener(
    'keydown',
    e => {
      if (!open || e.code !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      close()
    },
    true,
  )
  addEventListener('keyup', e => {
    if (since === null || game.codeOf(e) !== 'KeyT') return
    const then = letGo(performance.now() - since, chosen)
    since = null
    if (then === 'pick') pick()
    else if (then === 'close') close()
    else label()
  })
  if (phone) game.button('Emote', show)
  game.wheel = {
    get open() {
      return open
    },
    close: () => close(),
  }

  return {
    // controls.js leaves out the repeats of a held key, so a second press here is a real one.
    key(code) {
      if (code === 'KeyT') {
        if (open) pick()
        // It would hide rock, paper and scissors while the time to choose runs out.
        else if (!document.body.classList.contains('pairing')) {
          if (!phone) since = performance.now()
          show()
        }
        return true
      }
      // Anything else you do, such as walking off, puts the wheel away and still happens. Running doesn't count.
      if (open && !code.startsWith('Shift') && (isOurs(code) || code.startsWith('Arrow'))) close()
      return false
    },
  }
}
