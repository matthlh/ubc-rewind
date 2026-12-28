// Showing a new player around: four things to do, one at a time. A bar fills as you do each, then it is ticked off and the
// next one comes. After the last is one thing to try first. Off unless you ask for it. How full the bar is comes from
// guide-logic.js, and items.js draws the ring around the ball a step means.
import { keyCap, onKeys } from './bindings.js'
import { findBall, nearing, threw, walker } from './guide-logic.js'
import { note } from '../engine/sounds.js'

const NEAR = 60,
  E = [132, 365],
  TICKED = 1.15, // seconds a finished step stays
  LAST = 20, // and the card at the end
  GONE = 4 // seconds without a ball before its step is left out

export default function guide(game) {
  const { $, el, me, state, store, phone } = game
  const key = game.keyName
  const holding = () => game.hands?.item
  const ball = () => findBall(game.hands?.list ?? [], E, NEAR, me.pos)
  const app = name => $('phone').open && $('phone').querySelector(name)
  let onFoot = false,
    since = null // how many things you had thrown when you picked the ball up
  // Each has what to do, one more line that helps, and begin(), which gives a function saying how far along you are: 1 is done.
  // Both lines are asked for again if a key changes, or what you hold. skip(): leave it out from here. ball: it needs one.
  const STEPS = [
    {
      text: () =>
        phone
          ? 'Walk with your left thumb. Look around with your right.'
          : `Walk with ${['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(key).join(' ')}. Move the mouse to look.`,
      more: () => (phone ? '' : `${key('ShiftLeft')} runs and ${key('Space')} jumps.`),
      begin() {
        const walked = walker()
        return () => walked(me.pos, onFoot)
      },
    },
    {
      ball: true,
      text: () => 'Pick up the basketball by the E.',
      more() {
        if (holding() && holding().kind !== 'basketball')
          return phone ? 'Tap Drop first. Your hands are full.' : `Press ${key('KeyQ')} first. Your hands are full.`
        return phone
          ? 'It has a ring around it. Walk up to it, then tap the button that comes up.'
          : `It has a ring around it. Walk up to it and press ${key('KeyE')}.`
      },
      skip: () => holding()?.kind === 'basketball' || !ball() || Math.hypot(me.pos.x - E[0], me.pos.z - E[1]) > NEAR,
      begin() {
        const near = nearing()
        let best = 0
        return () => {
          if (holding()?.kind === 'basketball') {
            since = game.hands.thrown
            return 1
          }
          const o = ball()
          if (o) best = near(Math.hypot(o.x - me.pos.x, o.z - me.pos.z))
          return best
        }
      },
    },
    {
      ball: true,
      text: () => (phone ? 'Throw it with the Throw button.' : 'Throw it with a click.'),
      more() {
        if (!holding() || holding().kind === 'marker') return 'Pick the ball up again first.'
        return phone
          ? 'Hold for longer to throw harder.'
          : `Hold for longer to throw harder. ${key('KeyQ')} puts it down.`
      },
      // You may well have thrown it before this card came. That counts.
      skip: () => since === null && holding()?.kind !== 'basketball',
      begin() {
        const from = since ?? game.hands.thrown
        return () => threw(from, game.hands.thrown)
      },
    },
    {
      text: () => (phone ? 'Open your phone, then Map.' : `Press ${key('KeyM')} for the map on your phone.`),
      more: () => 'Pick any building to go there.',
      begin() {
        let best = 0
        return () => (best = Math.max(best, app('.map-app') ? 1 : $('phone').open ? 0.5 : 0))
      },
    },
    {
      text: () => 'First thing to try: find a place with no photo yet.',
      more: () =>
        phone
          ? 'Photos on your phone lists some. Your photos help make campus look real.'
          : `Press ${key('KeyI')}, then Photos, to see some. Your photos help make campus look real.`,
      last: true,
    },
  ]
  const count = el('span', { className: 'guide-count' }),
    text = el('p'),
    more = el('small'),
    way = el('span'),
    skip = el('button', { type: 'button', className: 'quiet', onclick: () => (stop(), game.resume()) }, way, ' ', keyCap('KeyG')), // prettier-ignore
    // While you play, a mouse can't reach it, so it is only for thumbs.
    photos = el('button', {
      type: 'button',
      className: 'primary',
      textContent: 'Open Photos',
      hidden: true,
      onclick: () => game.openApp('photos'),
    }),
    fill = el('i'),
    bar = el('div', { className: 'guide-bar' }, fill),
    tick = el('div', { className: 'guide-tick' }),
    box = el(
      'div',
      { className: 'guide', hidden: true },
      el('div', { className: 'guide-top' }, count, skip),
      el('div', { className: 'guide-say', role: 'status' }, text, more),
      photos,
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
  // How tall the card is, so that the line for E can stay above it on a phone. See touch.css.
  new ResizeObserver(() => $('hud').style.setProperty('--guide', `${box.offsetHeight}px`)).observe(box)

  let at = -1,
    left = 0, // seconds until this card goes, once it is finished
    done = false,
    full = 0,
    far = null,
    held = null, // what you held when the card was last written
    gone = 0, // seconds there has been no ball
    begun = false
  function say() {
    held = holding()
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
    left = s.last ? LAST : TICKED
    gone = 0
    far = s.begin?.()
    full = -1
    fillTo(0)
    count.textContent = s.last ? 'What next' : `${i + 1} of ${STEPS.length - 1}`
    say()
    way.textContent = s.last ? 'Close' : 'Skip'
    bar.hidden = Boolean(s.last)
    photos.hidden = !(s.last && phone)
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
  function start() {
    since = null
    show(0)
  }
  function mark(o) {
    if (game.hands) game.hands.mark = o
  }
  function stop() {
    at = -1
    mark(null)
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
    // Whatever carries you takes over before this is asked, so it only hears about your own legs.
    move(dt, { f, s }) {
      onFoot = Boolean(f || s)
      return false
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
      if (STEPS[at].last && app('.photos-app')) return stop()
      if (!STEPS[at].last && !done) {
        const n = far()
        fillTo(n)
        done = n >= 1
      }
      onFoot = false
      if (holding() !== held) say()
      const o = STEPS[at].ball && !done && !holding() ? ball() : null
      mark(o)
      // Somebody else has it, so go on without.
      gone = STEPS[at].ball && !done && !holding() && !o ? gone + dt : 0
      if (gone > GONE) return show(at + 1)
      // The map covers this. It is ticked off once you can see it.
      if (game.busy() || !(done || STEPS[at].last)) return
      if (done && !box.classList.contains('ticked')) ticked()
      if ((left -= dt) < 0) STEPS[at].last ? stop() : show(at + 1)
    },
  }
}
