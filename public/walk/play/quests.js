// Quests: one goal at a time, on the same corner card as the first day, with the light showing the way. The rules and the words
// are in quests-logic.js. What you did comes from what the game reports already, through game.award and game.region.
import { LABEL } from '../screen/guide-cards.js'
import { inGame, makeLight } from '../screen/guide-card.js'
import { closer, findBall } from '../screen/guide-logic.js'
import { distance } from '../screen/waypoint-logic.js'
import { BEACH, BUS_STOP } from './achievements-data.js'
import { firstOf, mayShow, nearestTo, OPEN, Quests, QUESTS } from './quests-logic.js'

const NEAR = 60 // metres from a hoop that a ball for it may be

export default function make(game) {
  const { me, state, store, posters } = game,
    card = game.guide?.card
  if (!card) return {}
  const quests = new Quests(store),
    light = makeLight(game)
  let was = Infinity, // metres to where the light leads, when this card came
    full = 0,
    wait = 0,
    to = null,
    shown = null // the quest whose card is up

  /* ---------- Where each one is ---------- */
  const balls = h => findBall(game.hands?.list ?? [], h, NEAR, me.pos)
  const PLACES = {
    'carry-e': () => game.cairn && { x: game.cairn.x, z: game.cairn.z, name: 'The E' },
    'ride-99': () => BUS_STOP,
    'wreck-beach': () => BEACH,
    basket() {
      const all = game.hoops?.list ?? [],
        h = nearestTo(me.pos, game.hands?.item?.kind === 'basketball' ? all : all.filter(balls))
      return h && { x: h.x, z: h.z, name: 'Basketball hoop' }
    },
    'read-board'() {
      // One with a post on it, and not the markers that hang by a door.
      const up = (game.mods.find(m => m.spots)?.spots ?? []).filter(
          s => s.p.kind === 'board' && s.p.posts.length && s.year <= state.year,
        ),
        mark = nearestTo(
          me.pos,
          up.map(s => s.mark),
        )
      return mark && { x: mark.x, z: mark.z, name: 'r/UBC board' }
    },
  }
  const place = () => PLACES[quests.quest.id]?.() ?? null

  /* ---------- The card ---------- */
  function show() {
    const { quest } = quests
    light.dark()
    to = place()
    was = to ? distance(me.pos, to) : Infinity
    full = 0
    card.show(quests, {
      count: `${QUESTS.indexOf(quest) + 1} of ${QUESTS.length}`,
      say: quest.say,
      skip: [quest.last ? LABEL.close : LABEL.skip, skip],
      picks: quest.last && [['Digit1', OPEN, () => game.openApp?.('photos')]],
      whole: !quest.last,
    })
    light.lead(to)
  }
  function hide() {
    if (!shown) return
    shown = null
    card.hide(quests)
    light.dark()
    if (game.hands && !game.guide.on) game.hands.mark = null
  }
  function skip() {
    if (quests.skip() === 'over') hide()
  }

  /* ---------- What you did ---------- */
  const { award } = game
  game.award = id => {
    quests.hear(id)
    return award?.(id)
  }
  const { leave } = game.memories
  game.memories.leave = async (...given) => {
    const m = await leave(...given),
      up = [...posters.items.values()].map(i => i.m)
    if (firstOf(m, up)) quests.hear('add-photo')
    return m
  }

  game.quests = {
    get on() {
      return quests.on
    },
    get left() {
      return quests.undone
    },
    start: () => quests.start(),
    stop() {
      quests.stop()
      hide()
    },
  }
  game.settings?.push({
    id: 'quests',
    name: LABEL.quests,
    on: () => quests.on,
    set: on => (on ? game.quests.start() : game.quests.stop()),
  })
  return {
    key: code => card.key(quests, code),
    update(dt) {
      const { on } = quests
      if (!mayShow({ on, guide: game.guide.on, started: state.started, playing: on && inGame(game) })) return hide()
      if (shown !== quests.quest || !card.has(quests)) {
        shown = quests.quest
        show()
      }
      const what = quests.step(game.busy(), dt)
      if (what === 'ticked') {
        card.fill(quests, 1)
        card.tick(quests)
      }
      if (what === 'over') hide()
      if (what || quests.ticking) return
      if ((wait -= dt) <= 0) {
        wait = 0.25
        if (game.region?.() === BEACH.name) quests.hear('found-wreck-beach')
        to = place()
        if (to) card.fill(quests, (full = Math.max(full, closer(was, distance(me.pos, to), 3))))
      }
      light.lead(to)
      // The ring around the ball to pick up, which items.js draws.
      if (game.hands)
        game.hands.mark = quests.quest.id === 'basket' && !game.hands.item && to ? (balls(to) ?? null) : null
    },
  }
}
