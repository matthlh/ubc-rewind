// Hold Z for a wheel of poses, move the mouse to one and let go. On a phone the Emote button opens it, and you tap one.
const WHEEL = [
    ...[
      ['wave', 'Wave'],
      ['clap', 'Clap'],
      ['cheer', 'Cheer'],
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
      b.style.setProperty('--x', Math.sin(a).toFixed(3))
      b.style.setProperty('--y', (-Math.cos(a)).toFixed(3))
      return b
    }),
    wheel = el('div', { className: 'wheel', hidden: true }, middle, ...spokes)
  wheel.onclick = e => {
    if (e.target === wheel || e.target === middle) close()
  }
  $('hud').append(wheel)

  function show() {
    open = true
    chosen = -1
    x = y = 0
    middle.textContent = phone ? 'Close' : 'Move the mouse'
    for (const b of spokes) b.classList.remove('on')
    wheel.hidden = false
  }
  function close(name) {
    open = false
    wheel.hidden = true
    if (name && !game.emote?.(name)) game.toast('Stand still with nothing in the way first')
  }
  function aim(e) {
    if (!open || phone) return
    // The view stays still while you choose.
    e.stopPropagation()
    x += e.movementX
    y += e.movementY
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
    middle.textContent = WHEEL[chosen][1]
  }
  addEventListener('mousemove', aim, true)
  addEventListener('keyup', e => {
    if (e.code === 'KeyZ' && open) close(WHEEL[chosen]?.[0])
  })
  addEventListener('blur', () => open && close())
  if (phone) game.button('Emote', show)
  else $('keys')?.append(' ', el('kbd', { textContent: 'Z' }), ' more moves')

  return {
    key(code) {
      if (code !== 'KeyZ') return false
      show()
      return true
    },
  }
}
