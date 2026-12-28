// Showing a new player around: four things to do, one at a time. A bar fills as you do each, then it is ticked off and the
// next one comes. Off unless you ask for it. How full the bar is comes from guide-logic.js.
import { keyCap, onKeys } from './bindings.js'
import { nearing, walker } from './guide-logic.js'
import { note } from '../engine/sounds.js'

const NEAR = 60,
  E = [132, 365],
  TICKED = 1.15 // seconds a finished step stays

export default function guide(game) {
  const { $, el, me, state, store, phone } = game
  const key = game.keyName
  const holding = () => game.hands?.item
  const ball = () => {
    let best = null
    for (const o of game.hands?.list ?? []) {
      const d = Math.hypot(o.x - me.pos.x, o.z - me.pos.z)
      if (o.kind === 'basketball' && !(best <= d)) best = d
    }
    return best ?? 0
  }
  const map = () => $('phone').open && $('phone').querySelector('.map-app')
  // Each has what to do, one more line that helps, and begin(), which gives a function saying how far along you are: 1 is done.
  // Both lines are asked for again if a key changes. skip(): leave it out from here.
  const STEPS = [
    {
      text: () =>
        phone
          ? 'Walk with your left thumb. Look around with your right.'
          : `Walk with ${['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(key).join(' ')}. Move the mouse to look.`,
      more: () => (phone ? '' : `${key('ShiftLeft')} runs and ${key('Space')} jumps.`),
      begin() {
        const walked = walker()
        return () => walked(me.pos)
      },
    },
    {
      text: () => 'Pick up the basketball on the grass by the E.',
      more: () =>
        phone
          ? 'Walk up to it, then tap the button that comes up. It says what you can use.'
          : `Walk up to it and press ${key('KeyE')}. A line comes up when there is something to use.`,
      skip: () => !game.hands || holding() || Math.hypot(me.pos.x - E[0], me.pos.z - E[1]) > NEAR,
      begin() {
        const near = nearing()
        return () => (holding() ? 1 : near(ball()))
      },
    },
    {
      text: () => (phone ? 'Throw it with the Throw button.' : 'Throw it with a click.'),
      more: () => 'Hold for longer to throw harder.',
      skip: () => !holding(),
      begin: () => () => (holding() ? 0 : 1),
    },
    {
      text: () => (phone ? 'Open your phone, then Map.' : `Press ${key('KeyM')} for the map on your phone.`),
      more: () => 'Pick any building, then Go there.',
      begin() {
        let best = 0
        return () => (best = Math.max(best, map() ? 1 : $('phone').open ? 0.5 : 0))
      },
    },
    {
      text: () => 'That’s all you need. Go where you like.',
      more: () => (phone ? 'Settings are under Menu.' : 'Esc has every key, and you can change them.'),
      last: true,
    },
  ]
  const count = el('span', { className: 'guide-count' }),
    text = el('p'),
    more = el('small'),
    skip = el('button', { type: 'button', className: 'quiet', onclick: () => (stop(), game.resume()) }, 'Skip ', keyCap('KeyG')), // prettier-ignore
    fill = el('i'),
    bar = el('div', { className: 'guide-bar' }, fill),
    tick = el('div', { className: 'guide-tick' }),
    box = el(
      'div',
      { className: 'guide', hidden: true },
      el('div', { className: 'guide-top' }, count, skip),
      el('div', { className: 'guide-say', role: 'status' }, text, more),
      bar,
      tick,
    )
  tick.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.6 4.6L19 7.6"/></svg>'
  tick.setAttribute('aria-hidden', 'true')
  bar.setAttribute('role', 'progressbar')
  bar.setAttribute('aria-label', 'This step')
  bar.setAttribute('aria-valuemin', 0)
  bar.setAttribute('aria-valuemax', 100)
  $('hud').append(box)

  let at = -1,
    left = 0, // seconds until this card goes, once it is finished
    done = false,
    full = 0,
    far = null,
    begun = false
  function say() {
    text.textContent = STEPS[at].text()
    more.textContent = STEPS[at].more()
  }
  function fillTo(n) {
    const share = Math.round(n * 100)
    if (share === full) return
    full = share
    fill.style.transform = `scaleX(${share / 100})`
    bar.setAttribute('aria-valuenow', share)
  }
  function show(i) {
    while (STEPS[i].skip?.()) i++
    const s = STEPS[i]
    at = i
    done = false
    left = s.last ? 9 : TICKED
    far = s.begin?.()
    full = -1
    fillTo(0)
    count.textContent = s.last ? 'Done' : `${i + 1} of ${STEPS.length - 1}`
    say()
    skip.hidden = bar.hidden = Boolean(s.last)
    box.classList.remove('ticked')
    // Starts the little slide over again.
    box.classList.remove('next')
    void box.offsetWidth
    box.classList.add('next')
    box.hidden = false
  }
  function ticked() {
    box.classList.add('ticked')
    note(587, 587, 0.13, { type: 'triangle', loud: 0.035 })
    note(880, 880, 0.3, { type: 'triangle', loud: 0.035, wait: 0.1 })
  }
  onKeys(() => at >= 0 && say())
  const start = () => show(0)
  function stop() {
    at = -1
    box.hidden = true
    store.set('rewind-shown', true)
  }
  const ask = $('shown')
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
      // A game needs the room, and your attention.
      if (game.modes?.some(m => m.playing?.())) return stop()
      if (!STEPS[at].last && !done) {
        const n = far()
        fillTo(n)
        done = n >= 1
      }
      // The map covers this. It is ticked off once you can see it.
      if (game.busy() || !(done || STEPS[at].last)) return
      if (done && !box.classList.contains('ticked')) ticked()
      if ((left -= dt) < 0) STEPS[at].last ? stop() : show(at + 1)
    },
  }
}
