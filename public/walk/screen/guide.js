// A new player's first day: a student waits at each stop, and a card gives six small errands that end in Photos. The bar fills
// as you do each, then it is ticked off and the next one comes. The words are in guide-cards.js, the rules in guide-logic.js
// and the student in guide-student.js. items.js draws the ring around the ball or bike a card means.
import { keyCap, onKeys } from './bindings.js'
import { ERRANDS, LABEL } from './guide-cards.js'
import { BESIDE, findBall, FirstDay, SHORT, STOPS, swung } from './guide-logic.js'
import { makeStudent } from './guide-student.js'
import { distance, doorstep, reachable } from './waypoint-logic.js'
import { note } from '../engine/sounds.js'
import { atCourt } from '../play/volley-logic.js'

const NEAR = 60, // metres from the E that the ball may have rolled
  FAR = 25, // metres from a stop before a light is needed
  WAVED = 45, // metres from which the guide waves you over
  NEST = 'VBL10407'

export default function guide(game) {
  const { $, el, me, body, land, state, store, phone, buildings } = game
  const nest = buildings.find(b => b.id === NEST),
    door = nest && reachable(doorstep(nest), buildings),
    // Before the Nest was built, there is nowhere to go.
    built = () => Boolean(nest) && state.year >= nest.year,
    ready = () => built() && !inGame()
  const day = new FirstDay(),
    student = makeStudent(game)
  const app = name => $('phone').open && $('phone').querySelector(name)

  /* ---------- How things stand ---------- */
  let fives = 0,
    asked = '', // the emote for two you picked last
    swinging = false
  const { pair } = game
  if (pair)
    game.pair = name => {
      const on = pair(name)
      if (on) asked = name
      return on
    }
  const ball = () => findBall(game.hands?.list ?? [], STOPS.e, NEAR, me.pos)
  function look() {
    const free = ball(),
      bike = game.ride?.nearest('bike'),
      led = game.waypoint?.at
    return {
      guide: distance(me.pos, STOPS.e),
      ball: free ? distance(me.pos, free) : Infinity,
      bike: bike ? distance(me.pos, bike) : Infinity,
      nest: distance(me.pos, door),
      holding: game.hands?.item?.kind ?? null,
      ride: game.ride?.kind ?? null,
      thrown: game.hands?.thrown ?? 0,
      fives,
      app: app('.map-app') ? 'map' : app('.photos-app') ? 'photos' : $('phone').open ? 'other' : '',
      led: Boolean(led) && distance(led, door) < 5,
      missing: Boolean(app('.photos-app .photos-views button')),
      busy: game.busy(),
    }
  }

  /* ---------- The card ---------- */
  const count = el('span', { className: 'guide-count', role: 'status' }),
    text = el('p'),
    more = el('small'),
    skip = el('button', { type: 'button', className: 'quiet', onclick: () => (stop(), game.resume()) }),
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
  // How tall the card is, so that the line for E can stay above it on a phone. See touch.css.
  new ResizeObserver(() => $('hud').style.setProperty('--guide', `${box.offsetHeight}px`)).observe(box)

  let full = 0
  function fillTo(n) {
    const share = Math.round(n * 100)
    if (share === full) return
    full = share
    fill.style.transform = `scaleX(${share / 100})`
    // In quarters, or a screen reader would say every step you take.
    const quarter = Math.floor(n * 4) * 25
    if (bar.getAttribute('aria-valuenow') !== String(quarter)) bar.setAttribute('aria-valuenow', quarter)
  }
  let said = null // the card whose words are up
  function say(card) {
    said = card
    ;[text.textContent, more.textContent] = card.say({ phone, key: game.keyName })
  }
  function show(now) {
    const { card } = day,
      word = card.last ? LABEL.close : LABEL.skip
    // Before the words, or a screen reader has nothing to read them from.
    box.hidden = false
    full = -1
    fillTo(0)
    count.textContent = card.last ? LABEL.day : `${card.errand} of ${ERRANDS}`
    say(day.says(now))
    // A phone has no key for it.
    skip.replaceChildren(...(phone ? [word] : [`${word} · `, keyCap('KeyG')]))
    bar.hidden = Boolean(card.last)
    box.classList.remove('ticked')
    // Starts the little slide over again.
    box.classList.remove('next')
    void box.offsetWidth
    box.classList.add('next')
    dark()
    out = false
    light()
  }
  function ticked() {
    box.classList.add('ticked')
    note(587, 587, 0.13, { type: 'triangle', loud: 0.035 })
    note(880, 880, 0.3, { type: 'triangle', loud: 0.035, wait: 0.1 })
  }
  onKeys(() => day.on && say(said))

  /* ---------- The light and the ring ---------- */
  let lit = null, // where our own light leads, so that one you set yourself is left alone
    out = false // whether you put ours out yourself, so it stays out until the next card
  function dark() {
    if (lit && game.waypoint.at === lit) game.waypoint.clear()
    lit = null
  }
  // Every frame, because you may wander off, or be done with a light of your own.
  function light() {
    const stop = STOPS[day.card.light],
      { waypoint } = game
    if (!stop || !waypoint) return
    if (waypoint.at) {
      if (waypoint.at !== lit) lit = null
      return
    }
    const to = stop === STOPS.nest ? door : stop,
      near = distance(me.pos, to) < FAR
    // Near a stop it goes out by itself. Anywhere else, that was you.
    if (lit && !near) out = true
    lit = null
    if (near || out) return
    waypoint.set({ x: to.x, z: to.z, name: stop.name })
    lit = waypoint.at
  }
  // The thing a card means, for items.js to draw a ring around.
  function meant(now) {
    if (!day.on || day.done) return null
    const { id } = day.card
    if (id === 'pick-up-basketball' || id === 'throw-basketball') return now.holding ? null : ball()
    if (id !== 'take-bike' || now.ride || now.bike > SHORT) return null
    const { x, z } = game.ride.nearest('bike')
    return { x, y: land.at(x, z) + 0.55, z, k: { r: 0.75 } }
  }
  const mark = o => {
    if (game.hands) game.hands.mark = o
  }

  function start() {
    if (!ready()) return
    const now = look()
    day.start(now)
    show(now)
  }
  function stop() {
    day.stop()
    mark(null)
    dark()
    box.hidden = true
  }
  // A game needs the room, and your attention: volleyball once the ball is in play and you are in the team, or a game that says so.
  function inGame() {
    const { S, folk } = game.volley ?? {}
    if (S && S.phase !== 'idle' && atCourt(me.pos) && folk.some(p => p.me)) return true
    return Boolean(game.modes?.some(m => m.playing?.()))
  }
  const ask = $('shown'),
    offer = { text: LABEL.start, d: 0, act: start }
  let begun = false
  game.guide = {
    get on() {
      return day.on
    },
    // Whether there is a first day to start just now. label is what a button for it says.
    get ready() {
      return !day.on && ready()
    },
    label: LABEL.start,
    start,
  }
  return {
    key(code) {
      if (code !== 'KeyG' || !day.on) return false
      stop()
      return true
    },
    offer() {
      if (day.on || !ready() || !student.free || student.d > BESIDE - 0.8 || game.ride?.kind) return null
      offer.d = student.d
      return offer
    },
    update(dt) {
      if (!begun && state.started) {
        begun = true
        store.set('rewind-shown', true)
        if (ask.checked) start()
      }
      if (me.act !== 'pair') asked = ''
      const swing = asked === 'five' && swung(body.userData.pair)
      if (swing && !swinging) fives++
      swinging = swing
      if (day.on && !ready()) stop()
      if (day.on) {
        const now = look(),
          what = day.step(now, dt)
        if (what && day.finished) game.award?.('first-day')
        if (what === 'ticked') ticked()
        else if (what === 'next') show(now)
        else if (what === 'over') stop()
        else fillTo(day.full)
        if (day.on && !day.done) {
          light()
          if (day.says(now) !== said) say(day.says(now))
        }
        mark(meant(now))
      }
      // From the ride on they wait at the Nest, and by the E otherwise.
      const at = !built() ? null : day.card?.errand >= 5 || day.card?.last ? STOPS.nest : STOPS.e,
        waving = STOPS[day.card?.light] === at && !day.done && student.d > BESIDE && student.d < WAVED
      student.update(dt, at, waving)
    },
  }
}
