// A new player's first day: a student waits at each stop, and a card gives six small errands that end in Photos. The bar fills
// as you do each, then it is ticked off and the next one comes. The words are in guide-cards.js, the rules in guide-logic.js,
// the card itself in guide-card.js, the one before you walk in guide-welcome.js and the student in guide-student.js. items.js
// draws the ring around the ball or bike a card means.
import { inGame, makeCard, makeLight } from './guide-card.js'
import { visit } from './first-visit-logic.js'
import { ERRANDS, LABEL } from './guide-cards.js'
import { BESIDE, findBall, FirstDay, SHORT, STOPS, swung } from './guide-logic.js'
import { makeStudent } from './guide-student.js'
import { distance, doorstep, reachable } from './waypoint-logic.js'
import { welcome } from './guide-welcome.js'

const NEAR = 60, // metres from the E that the ball may have rolled
  WAVED = 45, // metres from which the guide waves you over
  NEST = 'VBL10407'

export default function guide(game) {
  const { $, el, me, body, land, state, store, phone, buildings } = game
  const nest = buildings.find(b => b.id === NEST),
    door = nest && reachable(doorstep(nest), buildings),
    // Before the Nest was built, there is nowhere to go.
    built = () => Boolean(nest) && state.year >= nest.year,
    ready = () => built() && !inGame(game)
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

  /* ---------- The card and the light ---------- */
  const card = makeCard(game),
    light = makeLight(game)
  function show(now) {
    const { last, errand } = day.card
    card.show(day, {
      count: last ? LABEL.day : `${errand} of ${ERRANDS}`,
      say: day.says(now).say,
      skip: last ? [LABEL.skip, free] : [LABEL.all, skip],
      picks: last && [
        ['Digit1', LABEL.quests, () => (stop(), game.quests?.start())],
        ['Digit2', LABEL.free, free],
      ],
      whole: !last,
    })
    light.dark()
    lead()
  }
  function lead() {
    const stop = STOPS[day.card.light]
    light.lead(stop === STOPS.nest ? { ...door, name: stop.name } : stop)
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
    light.dark()
    card.hide(day)
  }
  function skip() {
    const now = look()
    day.skip(now)
    mark(null)
    show(now)
  }
  // Also what Skip on the last card means, so quests go off even if they were on before.
  function free() {
    stop()
    game.quests?.stop()
  }
  const offer = { text: LABEL.start, d: 0, act: start }
  let begun = false,
    asking = false // whether the card before you walk is up
  game.guide = {
    get on() {
      return day.on
    },
    // Whether there is a first day to start just now, also from its last card. label is what a button for it says.
    get ready() {
      return (!day.on || day.card.last) && ready()
    },
    label: LABEL.start,
    // From Start until the first day is over. voice.js keeps its question until then.
    get newcomer() {
      return asking || day.on || (!begun && visit.day)
    },
    start,
    card,
    // The card before a new player walks, once. Start calls it before the mouse is taken.
    welcome() {
      if (!visit.first) return
      visit.first = false
      store.set('rewind-shown', true)
      asking = true
      welcome(game, () => (asking = false))
    },
  }
  return {
    key: code => card.key(day, code),
    offer() {
      if (day.on || !ready() || !student.free || student.d > BESIDE - 0.8 || game.ride?.kind) return null
      offer.d = student.d
      return offer
    },
    update(dt) {
      if (!begun && state.started && !asking) {
        begun = true
        store.set('rewind-shown', true)
        if (visit.day) start()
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
        if (what === 'ticked') card.tick(day)
        else if (what === 'next') show(now)
        else card.fill(day, day.full)
        if (!day.done) {
          lead()
          card.say(day, day.says(now).say)
        }
        mark(meant(now))
      }
      // From the ride on they wait at the Nest, and by the E otherwise.
      const at = !built() ? null : day.card?.errand >= 5 || (day.card?.last && day.finished) ? STOPS.nest : STOPS.e,
        waving = STOPS[day.card?.light] === at && !day.done && student.d > BESIDE && student.d < WAVED
      student.update(dt, at, waving)
    },
  }
}
