// Showing a new player around: four things to do, one at a time, each ticked off by doing it. Off unless you ask for it.
const NEAR = 60,
  E = [132, 365]

export default function guide(game) {
  const { $, el, me, state, store, phone } = game
  const holding = () => game.hands?.item
  // Each has what to do, and done(): true once it is. skip(): leave it out from here.
  const STEPS = [
    {
      text: phone
        ? 'Walk with your left thumb. Look around with your right.'
        : 'Walk with W A S D. Move the mouse to look.',
      done: () => Math.hypot(me.pos.x - from.x, me.pos.z - from.z) > 8,
    },
    {
      text: `Pick something up. There’s a basketball on the grass by the E. ${phone ? 'Tap the button that comes up.' : 'Press E beside it.'}`,
      skip: () => !game.hands || Math.hypot(me.pos.x - E[0], me.pos.z - E[1]) > NEAR,
      done: holding,
    },
    {
      text: phone ? 'Throw it with the Throw button.' : 'Throw it. Hold the mouse button for longer to throw harder.',
      skip: () => !holding(),
      done: () => !holding(),
    },
    {
      text: phone
        ? 'Open your phone. Its map can take you anywhere on campus.'
        : 'Press M for your phone. Its map can take you anywhere on campus.',
      done: () => $('phone').open,
    },
    {
      text: `That’s all you need. Go where you like. ${phone ? 'Settings is on your phone.' : 'Esc has every key.'}`,
      last: true,
    },
  ]
  const from = { x: 0, z: 0 },
    count = el('span'),
    text = el('p'),
    skip = el(
      'button',
      { type: 'button', className: 'quiet', onclick: () => (stop(), game.resume()) },
      'Skip ',
      el('kbd', { textContent: 'G' }),
    ),
    box = el('div', { className: 'guide', hidden: true, role: 'status' }, count, text, skip)
  $('hud').append(box)

  let at = -1,
    left = 0,
    begun = false
  function show(i) {
    while (STEPS[i].skip?.()) i++
    at = i
    left = 9
    count.textContent = STEPS[i].last ? 'Done' : `Showing you around, ${i + 1} of ${STEPS.length - 1}`
    text.textContent = STEPS[i].text
    skip.hidden = Boolean(STEPS[i].last)
    box.hidden = false
  }
  function start() {
    from.x = me.pos.x
    from.z = me.pos.z
    show(0)
  }
  function stop() {
    at = -1
    box.hidden = true
    store.set('rewind-shown', true)
  }
  const ask = $('shown')
  ask.checked = !store.get('rewind-shown', false)
  game.guide = {
    get on() {
      return at >= 0
    },
    toggle: () => (at >= 0 ? stop() : start()),
  }
  return {
    key(code) {
      if (code !== 'KeyG' || at < 0) return false
      stop()
      return true
    },
    update(dt) {
      if (!begun && state.started) {
        begun = true
        if (ask.checked) start()
        else store.set('rewind-shown', true)
      }
      if (at < 0) return
      // A race needs the room, and your attention.
      if (game.modes?.some(m => m.playing?.())) return stop()
      const s = STEPS[at]
      if (s.last) {
        if (!game.busy() && (left -= dt) < 0) stop()
      } else if (s.done()) show(at + 1)
    },
  }
}
