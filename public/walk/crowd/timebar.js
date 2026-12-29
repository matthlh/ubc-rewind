// The bar at the top: the time on campus, what is happening now, and the day as a line with a gap at every class change.
// The students follow the same clock, so when it says classes just let out, you can see it.
import { modesOf } from '../play/board.js'
import { pastYear } from '../online/rewind-logic.js'
import { sayTime, vancouver } from './crowd-plan.js'
import { classesOn, moment, placeOf, shortDate, shortDay } from './timebar-logic.js'

const SAVED = 'rewind-timebar'

export default function timebar(game) {
  const { $, el, store } = game
  const span = className => el('span', { className }),
    time = el('strong'),
    day = span('time-day'),
    year = span('time-year'), // only when campus is not in today's
    line = span('time-line'),
    then = span('time-then'),
    thenText = span(''),
    thenKey = el('kbd', { hidden: true }),
    hint = span('time-hint'),
    hintKey = el('kbd'),
    classes = el('div'),
    now = el('i', { className: 'time-now' }),
    track = el('div', { className: 'time-track' }, classes, now),
    // A name for screen readers, and no live region, or they would read it out every minute.
    bar = el('div', { className: 'time-bar', role: 'group', ariaLabel: 'Campus time' })
  track.setAttribute('aria-hidden', 'true')
  hint.setAttribute('aria-hidden', 'true')
  then.append(thenText, thenKey)
  hint.append(hintKey, ' skip ahead')
  bar.append(el('div', { className: 'time-at' }, time, ' ', day, ' ', year), line, then, hint, track)
  $('hud').append(bar)

  const wanted = () => store.get(SAVED, true) !== false
  let on = wanted(),
    looked = -Infinity,
    drawn = NaN
  game.settings?.push({
    name: 'Time bar',
    on: wanted,
    set(yes) {
      store.set(SAVED, yes)
      on = yes
      looked = -Infinity
    },
  })

  // The page is only touched when something changed.
  const said = new Map()
  function write(node, text) {
    if (said.get(node) === text) return
    said.set(node, text)
    node.textContent = text
  }
  function show(node, yes) {
    if (node.hidden === yes) node.hidden = !yes
  }
  function drawDay(d) {
    drawn = d
    // The marker stays where it is, or it would jump and not glide.
    classes.replaceChildren(
      ...classesOn(d).map(([from, to]) => {
        const block = el('i')
        block.style.left = `${from * 100}%`
        block.style.width = `${(to - from) * 100}%`
        return block
      }),
    )
  }
  function draw() {
    const real = vancouver(Date.now()),
      t = game.clock?.t ?? real,
      ahead = Boolean(game.clock?.ahead),
      d = Math.floor(t / 1440),
      m = moment(t),
      key = game.keyName('KeyN'),
      skips = Boolean(game.clock?.skip)
    write(time, sayTime(t))
    write(day, d === Math.floor(real / 1440) ? shortDay(d) : shortDate(d))
    write(year, pastYear(game.state) || '')
    write(line, m.line)
    // Skipped ahead, this isn't the real time. The time turns orange, and this says how to get back.
    write(thenText, ahead ? 'Back to now' : m.then)
    write(thenKey, key)
    show(thenKey, skips && (ahead || m.near))
    write(hintKey, key)
    show(hint, skips && !ahead && m.then !== '')
    bar.classList.toggle('ahead', ahead)
    if (d !== drawn) drawDay(d)
    // A tenth of a percent is about a minute.
    const place = `translateX(${(placeOf(t) * 100).toFixed(1)}%)`
    if (now.style.transform !== place) now.style.transform = place
  }
  return {
    update(dt, ms) {
      if (ms - looked < 250) return
      looked = ms
      // A game has its score in this spot.
      const up = on && !modesOf(game).some(m => m.playing?.())
      show(bar, up)
      game.timeShown = up
      if (up) draw()
    },
  }
}
