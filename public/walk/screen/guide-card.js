// The one card in the corner that says what to do next. The first day (guide.js) and quests (play/quests.js) take turns with it:
// whoever shows it last has it, and only they can fill it, tick it or put it away. Also the light that leads to where a card
// means, and whether a game has the screen to itself.
import { keyCap, onKeys } from './bindings.js'
import { distance } from './waypoint-logic.js'
import { note } from '../engine/sounds.js'
import { atCourt } from '../play/volley-logic.js'

const FAR = 25 // metres from a place before a light is needed

export function makeCard({ $, el, phone, keyName, resume }) {
  const count = el('span', { className: 'guide-count', role: 'status' }),
    text = el('p'),
    more = el('small'),
    skip = el('button', { type: 'button', className: 'quiet' }),
    picks = el('div', { className: 'guide-picks', hidden: true }),
    fill = el('i'),
    bar = el('div', { className: 'guide-bar' }, fill),
    tick = el('div', { className: 'guide-tick' }),
    box = el(
      'div',
      { className: 'guide', hidden: true },
      el('div', { className: 'guide-top' }, count, skip),
      el('div', { className: 'guide-say', role: 'status' }, text, more),
      picks,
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

  let owner = null,
    full = 0,
    keys = {}, // what each key does while this card is up
    say = null
  // A phone has no key for it.
  const press = (code, word, act) => {
    keys[code] = act
    return phone ? [word] : [`${word} · `, keyCap(code)]
  }
  const words = () => ([text.textContent, more.textContent] = say({ phone, key: keyName }))
  function fillTo(n) {
    const share = Math.round(n * 100)
    if (share === full) return
    full = share
    fill.style.transform = `scaleX(${share / 100})`
    // In quarters, or a screen reader would say every step you take.
    const quarter = Math.floor(n * 4) * 25
    if (bar.getAttribute('aria-valuenow') !== String(quarter)) bar.setAttribute('aria-valuenow', quarter)
  }
  onKeys(() => owner && words())
  return {
    // Puts a card up. say is as in guide-cards.js, skip is [word, act] or nothing, and picks are buttons under the words:
    // [key, word, act]. whole is false for a card with nothing to fill up.
    show(who, card) {
      owner = who
      keys = {}
      // Before the words, or a screen reader has nothing to read them from.
      box.hidden = false
      full = -1
      fillTo(0)
      count.textContent = card.count
      say = card.say
      words()
      skip.hidden = !card.skip
      if (card.skip) {
        const [word, act] = card.skip
        skip.replaceChildren(...press('KeyG', word, act))
        skip.onclick = () => (act(), resume())
      }
      picks.replaceChildren(
        ...(card.picks ?? []).map(([code, word, act]) =>
          el('button', { type: 'button', onclick: () => (act(), resume()) }, ...press(code, word, act)),
        ),
      )
      picks.hidden = !card.picks
      bar.hidden = card.whole === false
      box.classList.remove('ticked')
      // Starts the little slide over again.
      box.classList.remove('next')
      void box.offsetWidth
      box.classList.add('next')
    },
    // Other words on the same card.
    say(who, next) {
      if (who !== owner || say === next) return
      say = next
      words()
    },
    fill(who, n) {
      if (who === owner) fillTo(n)
    },
    tick(who) {
      if (who !== owner) return
      box.classList.add('ticked')
      note(587, 587, 0.13, { type: 'triangle', loud: 0.035 })
      note(880, 880, 0.3, { type: 'triangle', loud: 0.035, wait: 0.1 })
    },
    hide(who) {
      if (who !== owner) return
      owner = null
      box.hidden = true
    },
    // Whether the card is theirs just now.
    has: who => who === owner,
    // A key went down. True if it is one of the card's.
    key(who, code) {
      if (who !== owner || !Object.hasOwn(keys, code)) return false
      keys[code]()
      return true
    },
  }
}

// Leads the way for one feature, and leaves a light you set yourself alone.
export function makeLight(game) {
  let lit = null, // where our own light leads
    out = false // whether you put ours out yourself, so it stays out until the next card
  return {
    dark() {
      if (lit && game.waypoint.at === lit) game.waypoint.clear()
      lit = null
      out = false
    },
    // Every frame, because you may wander off, or be done with a light of your own. to is { x, z, name }, or null for no light.
    lead(to) {
      const { waypoint, me } = game
      if (!to || !waypoint) return
      if (waypoint.at) {
        if (waypoint.at !== lit) lit = null
        return
      }
      const near = distance(me.pos, to) < FAR
      // Near a stop it goes out by itself. Anywhere else, that was you.
      if (lit && !near) out = true
      lit = null
      if (near || out) return
      waypoint.set({ x: to.x, z: to.z, name: to.name })
      lit = waypoint.at
    },
  }
}

// A game needs the room, and your attention: volleyball once the ball is in play and you are in the team, or a game that says so.
export function inGame({ volley, me, modes }) {
  const { S, folk } = volley ?? {}
  if (S && S.phase !== 'idle' && atCourt(me.pos) && folk.some(p => p.me)) return true
  return Boolean(modes?.some(m => m.playing?.()))
}
