// T opens a wheel of poses. Move the mouse to one, then click or press T again. Esc, or any other key, puts it away.
// On a phone the Emote button opens it, and you tap one.
// The three that take two people sit together on the right, in their own colour. pairs.js does those.
import { isOurs } from '../screen/bindings.js'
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
  ],
  ENOUGH = 26, // how far the mouse has to go before it counts
  FAR = 90

export default function make(game) {
  const { el, $, phone } = game
  let open = false,
    chosen = -1,
    x = 0,
    y = 0
  const middle = el('b', {}),
    spokes = WHEEL.map(([name, text], i) => {
      const b = el('button', { type: 'button', textContent: text, tabIndex: -1, onclick: () => close(name) }),
        a = (i / WHEEL.length) * Math.PI * 2
      b.classList.toggle('two', KINDS.includes(name))
      b.style.setProperty('--x', Math.sin(a).toFixed(3))
      b.style.setProperty('--y', (-Math.cos(a)).toFixed(3))
      return b
    }),
    wheel = el('div', { className: 'wheel', hidden: true }, middle, ...spokes)
  if (phone)
    wheel.onclick = e => {
      if (e.target === wheel || e.target === middle) close()
    }
  $('hud').append(wheel)

  function show() {
    open = true
    chosen = -1
    x = y = 0
    middle.textContent = phone ? 'Close' : 'Point, then click'
    for (const b of spokes) b.classList.remove('on')
    wheel.hidden = false
  }
  function close(name) {
    open = false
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
    if (d < ENOUGH) return
    const n = WHEEL.length,
      now = (Math.round((Math.atan2(x, -y) / (Math.PI * 2)) * n) + n) % n
    if (now === chosen) return
    spokes[chosen]?.classList.remove('on')
    chosen = now
    spokes[chosen].classList.add('on')
    const [name, text] = WHEEL[chosen]
    middle.replaceChildren(
      text,
      ...(KINDS.includes(name) ? [el('small', { textContent: 'with someone close by' })] : []),
    )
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
  if (phone) game.button('Emote', show)
  game.wheel = {
    get open() {
      return open
    },
    close: () => close(),
  }

  return {
    key(code) {
      if (code === 'KeyT') {
        if (open) pick()
        else show()
        return true
      }
      // Anything else you do, such as walking off, puts the wheel away and still happens. Running doesn't count.
      if (open && !code.startsWith('Shift') && (isOurs(code) || code.startsWith('Arrow'))) close()
      return false
    },
  }
}
