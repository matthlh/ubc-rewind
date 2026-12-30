// A new player's first day: a student waits by the E and at the Nest, and a card gives six small errands that end with a sample
// photo of IKB. The bar fills as you do each, then it is ticked off and the next one comes. After that the student sits on a
// bench by the E with a mark over them while quests are off and some are left, and the card asks about quests: once as you start to walk,
// and from the student. The words are in guide-cards.js, the rules in guide-logic.js, the card itself in guide-card.js, the one
// before you walk in guide-welcome.js and the student in guide-student.js. items.js draws the ring around the ball or bike a card
// means.
import { inGame, makeCard, makeLight } from './guide-card.js'
import { visit } from './first-visit-logic.js'
import { dressIkb } from '../buildings/ikb-look.js'
import { IKB, ikbLook } from '../buildings/ikb-look-logic.js'
import { ASK, ERRANDS, GUIDE, LABEL } from './guide-cards.js'
import { makeGlow } from './guide-glow.js'
import { asksAtStart, BESIDE, findBall, FirstDay, glows, marked, placeOf, SHORT, STOPS, swung } from './guide-logic.js'
import { makeMark } from './guide-mark.js'
import { makeStudent } from './guide-student.js'
import { distance, doorstep, reachable } from './waypoint-logic.js'
import { welcome } from './guide-welcome.js'

const NEAR = 60, // metres from the E that the ball may have rolled
  WAVED = 45, // metres from which the guide waves you over
  NEST = 'VBL10407'

export default function guide(game) {
  const { $, me, body, land, state, store, phone, buildings } = game
  const nest = buildings.find(b => b.id === NEST),
    door = nest && reachable(doorstep(nest), buildings),
    ikb = buildings.find(b => b.id === IKB),
    ikbDoor = ikb && reachable(doorstep(ikb), buildings),
    // Before the Nest was built, there is nowhere to go.
    built = () => Boolean(nest) && state.year >= nest.year,
    ready = () => built() && !inGame(game)
  const day = new FirstDay(),
    before = !visit.first, // settled now, since welcome() changes visit.first
    student = makeStudent(game),
    question = {}, // holds the card while it asks about quests outside the first day
    above = makeMark(game)
  const app = name => $('phone').open && $('phone').querySelector(name)

  /* ---------- How things stand ---------- */
  let fives = 0,
    samples = 0,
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
      ikb: ikbDoor ? distance(me.pos, ikbDoor) : Infinity,
      holding: game.hands?.item?.kind ?? null,
      ride: game.ride?.kind ?? null,
      thrown: game.hands?.thrown ?? 0,
      fives,
      app: app('.map-app') ? 'map' : app('.photos-app') ? 'photos' : $('phone').open ? 'other' : '',
      led: Boolean(led) && distance(led, door) < 5,
      samples,
      busy: game.busy(),
    }
  }

  /* ---------- The card and the light ---------- */
  const card = makeCard(game),
    light = makeLight(game)
  function show(now) {
    const { last, tells, errand } = day.card
    card.show(day, {
      count: errand ? `${errand} of ${ERRANDS}` : LABEL.day,
      say: day.says(now).say,
      skip: last ? [LABEL.skip, free] : tells ? null : [LABEL.all, skip],
      picks: last
        ? [
            ['Digit1', LABEL.quests, () => (stop(), game.quests?.start())],
            ['Digit2', LABEL.free, free],
          ]
        : tells && [['Digit1', LABEL.next, next]],
      whole: Boolean(errand),
    })
    light.dark()
    lead()
  }
  function lead() {
    const to = day.card.light
    light.lead(
      to === 'nest' ? { ...door, name: STOPS.nest.name } : to === 'ikb' ? { ...ikbDoor, name: 'IKB' } : STOPS[to],
    )
  }
  // What a card sends you to, for the arrow at the edge of the screen, or null.
  function aim(now) {
    if (!day.on || day.done) return null
    const { id } = day.says(now)
    if (id === 'walk-to-guide' || id === 'high-five') return student.at ?? STOPS.e
    if (id === 'pick-up-basketball') return ball()
    if (id === 'take-bike') return now.ride || now.bike > SHORT ? null : game.ride.nearest('bike')
    if (id === 'show-way-to-nest' || id === 'ride-to-nest') return door
    if (id === 'go-to-ikb') return ikbDoor
    // So that you see it change.
    return id === 'about-photos' && ikb ? { x: (ikb.box[0] + ikb.box[1]) / 2, z: (ikb.box[2] + ikb.box[3]) / 2 } : null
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
  function next() {
    const now = look()
    day.next(now)
    show(now)
  }
  // The question about quests, outside the first day. Leaving it changes nothing.
  function ask(say, close, ...picks) {
    const shut = act => () => (card.hide(question), act?.())
    card.show(question, {
      count: GUIDE,
      say,
      skip: [close, shut()],
      picks: picks.map(([word, act], i) => [`Digit${i + 1}`, word, shut(act)]),
      whole: false,
    })
  }
  const quests = [LABEL.quests, () => game.quests.start()]
  // Also what Skip on the last card means, so quests go off even if they were on before.
  function free() {
    stop()
    game.quests?.stop()
  }
  // With quests on, their card is up already, so only the first day is left to offer.
  function offers() {
    if (!game.quests || game.quests.on) return { text: LABEL.start, act: start }
    return { text: LABEL.ask, act: () => ask(ASK.bench, LABEL.close, quests, [LABEL.day, start]) }
  }
  let begun = false,
    asks = false, // whether the question for someone who starts to walk is still to come
    target = null,
    glow = null, // made the first time the Nest glows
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
    // Where the card sends you just now, as { x, z }, or null. edge-arrow.js points there.
    get target() {
      return target
    },
    // While a card asks for the sample photo: the building it is for, and add() to add it. phone-photos.js shows it.
    get sample() {
      if (day.card?.id !== 'add-sample-photo' || day.done) return null
      return { id: IKB, add: () => (samples++, game.closePhone?.()) }
    },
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
    key: code => card.key(day, code) || card.key(question, code),
    offer() {
      if (day.on || !ready() || !student.free || student.d > BESIDE - 0.8 || game.ride?.kind) return null
      if (card.has(question)) return null
      return { ...offers(), d: student.d }
    },
    update(dt) {
      if (!begun && state.started && !asking) {
        begun = true
        store.set('rewind-shown', true)
        if (visit.day) start()
        asks = asksAtStart({ coming: visit.day, before, quests: game.quests })
      }
      if (me.act !== 'pair') asked = ''
      const swing = asked === 'five' && swung(body.userData.pair)
      if (swing && !swinging) fives++
      swinging = swing
      if (day.on && !ready()) stop()
      if (card.has(question) && inGame(game)) card.hide(question)
      if (asks && !game.busy() && !inGame(game)) {
        asks = false
        if (!day.on && !game.quests.on) ask(ASK.start, LABEL.skip, quests, [LABEL.free])
      }
      target = null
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
        target = aim(now)
      }
      const coming = !begun && visit.day,
        errands = day.on && !day.card.last
      // It changes once the phone is away, so that you see it.
      dressIkb(ikbLook({ coming, errands, added: day.finished }), !begun ? Infinity : game.busy() ? 0 : dt)
      const lit = glows(day)
      if (lit) glow ??= makeGlow(game, nest)
      glow?.update(dt, lit)
      const at = built() ? placeOf(day, coming) : null,
        waving = STOPS[day.card?.light] === at && !day.done && student.d > BESIDE && student.d < WAVED
      student.update(dt, at, waving)
      above.update(dt, marked({ day, coming, quests: game.quests }) ? student.at : null)
    },
  }
}
