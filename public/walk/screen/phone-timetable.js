// The Timetable app on your phone: type in your own classes, see the walk from each to the next, and walk it.
// A timetable says where a person will be and when. So it is saved only in this browser, through engine/store.js, and
// nothing here tells the server, other players, invite links or reports about it. The one thing this file asks the web
// for is the campus's own file of paths, the same one the students use, and nothing of yours goes with that.
// The rules are in timetable-logic.js. test/timetable.test.mjs checks both.
import { Network, sayTime } from '../crowd/crowd-plan.js'
import { goTo, placesOf, search } from './map-places.js'
import {
  boxTime,
  clear,
  DAYS,
  gameSeconds,
  LABEL,
  legs,
  load,
  nameOf,
  nextClass,
  onDay,
  outside,
  put,
  save,
  sayClass,
  sayLeg,
  stopsOf,
  tour,
  wayFrom,
  WEEK,
  without,
} from './timetable-logic.js'

export default function make(game) {
  const { el, me, store } = game
  let places = null, // the game's own buildings, by name and code
    list = null, // your classes
    net = null, // the campus paths, once they are here
    asked = null,
    failed = false, // the paths were asked for and did not come. They are asked for again next time the app opens
    walk = null, // a tour() while you walk a day's route
    led = null // game.waypoint.at for the next class. If that is something else now, you were sent elsewhere or stopped it
  const buildings = () => (places ??= placesOf(game).filter(p => p.b))
  const classes = () => (list ??= load(store, buildings()))
  // The paths the students walk. Only asked for when the app is opened, and again if they did not come the last time.
  function paths() {
    if (asked) return asked
    failed = false
    return (asked = fetch(`/campuses/${game.id}.paths.json`)
      .then(r => (r.ok ? r.json() : null))
      .then(file => (net = file ? new Network(file) : null))
      .catch(() => null)
      .then(() => {
        failed = !net
        if (failed) asked = null
      }))
  }
  const today = () => game.clock?.day ?? new Date().getDay()
  const said = c => c.label || nameOf(buildings(), c.place)

  /* ---------- Walking a day's route ---------- */
  // waypoint.js shows the way to one place, and this gives it the next class each time.
  function head() {
    const s = walk.next
    if (!s) {
      stop()
      return null
    }
    game.waypoint.set({ ...outside(buildings().find(p => p.id === s.place).b, s), name: s.name })
    led = game.waypoint.at
    return s
  }
  function stop() {
    if (led && game.waypoint.at === led) game.waypoint.clear()
    walk = led = null
  }
  // fromFirst puts you at the first class and heads for the next. Otherwise you walk to the first from where you are.
  async function begin(day, fromFirst) {
    await paths()
    const first = onDay(classes(), day)[0]
    if (!first) return game.toast(`No classes on ${DAYS[day]} to walk to.`)
    if (!net) return game.toast('The campus paths did not load, so there is no route to walk.')
    const stops = stopsOf(net, classes(), day, buildings()),
      // A building with no door on the paths is not a stop, but you can still be put in front of it.
      skip = fromFirst && stops[0]?.place === first.place && stops[0].start === first.start ? 1 : 0
    game.closePhone()
    if (fromFirst)
      goTo(
        game,
        buildings().find(p => p.id === first.place),
      )
    walk = tour(stops, skip)
    // From where you stand to the first class there is a way too, if you are near a path. It leads to the door that one ends at.
    const there = !skip && stops[0] && wayFrom(net, me.pos.x, me.pos.z, stops[0].place)
    if (there) Object.assign(stops[0], { line: there.line, x: there.door.x, z: there.door.z })
    const s = head(),
      here = nameOf(buildings(), first.place)
    game.toast(
      s
        ? `Next: ${s.label || s.name}, ${sayTime(s.start)} at ${s.name}. Follow the light.`
        : fromFirst
          ? `You are at ${here}. There is nowhere else to walk to on ${DAYS[day]}.`
          : `No path on the map leads to your classes on ${DAYS[day]}.`,
    )
  }

  /* ---------- The app ---------- */
  function open(page) {
    let day = today(),
      sure = false
    page.classList.add('timetable')
    paths().then(() => page.isConnected && page.querySelector('.timetable-day') && main())
    // A browser writes null and false out as words, so they are left out.
    const show = (...nodes) => page.replaceChildren(...nodes.filter(Boolean))
    const button = (text, onclick, className = '') =>
      el('button', { type: 'button', textContent: text, onclick, className })
    function keep(next) {
      list = next
      save(store, list)
      // What you were walking may not be there any more.
      stop()
    }

    function main() {
      const all = classes(),
        mine = onDay(all, day),
        ways = net ? legs(net, all, day) : [],
        next = nextClass(all, today(), game.clock?.minutes ?? new Date().getHours() * 60 + new Date().getMinutes()),
        rows = []
      mine.forEach((c, i) => {
        if (i)
          rows.push(
            el('li', {
              className: `timetable-leg ${ways[i - 1]?.state ?? ''}`,
              textContent: ways[i - 1]
                ? `${sayLeg(ways[i - 1])}${ways[i - 1].metres ? ` About ${Math.max(1, Math.round(gameSeconds(ways[i - 1].metres) / 60))} min at the game’s pace.` : ''}`
                : failed
                  ? 'The campus paths did not load, so there is no route.'
                  : 'Finding the way…',
            }),
          )
        rows.push(
          el(
            'li',
            { className: 'timetable-class' },
            el('div', {}, el('b', { textContent: sayClass(c) }), el('span', { textContent: said(c) }), c.label && el('small', { textContent: nameOf(buildings(), c.place) })), // prettier-ignore
            button('Edit', () => form(c.at), 'quiet'),
          ),
        )
      })
      show(
        el('p', { className: 'hint', textContent: 'Saved only on this device. It is never sent to the game, to other players or to anyone else.' }), // prettier-ignore
        next &&
          el('p', {
            className: 'timetable-next',
            textContent: `${next.on ? 'On now' : 'Next class'}: ${said(next)}, ${sayTime(next.start)}, ${nameOf(buildings(), next.place)}`,
          }),
        el(
          'div',
          { className: 'timetable-days' },
          ...WEEK.map(d => {
            const b = button(DAYS[d].slice(0, 3), () => ((day = d), (sure = false), main()))
            b.setAttribute('aria-pressed', d === day)
            b.setAttribute('aria-label', DAYS[d])
            return b
          }),
        ),
        mine.length
          ? el('ul', { className: 'timetable-day' }, ...rows)
          : el('p', { className: 'phone-note timetable-day', textContent: `No classes on ${DAYS[day]} yet.` }),
        walk &&
          el('p', { className: 'timetable-next', textContent: `Walking: next is ${led.name}.` }, ' ', button('Stop the walk', () => (stop(), main()), 'quiet')), // prettier-ignore
        mine.length > 0 && button('Walk this route', () => begin(day, false), 'primary'),
        mine.length > 0 && button('Start at my first class', () => begin(day, true)),
        button('Add a class', () => form(-1), mine.length ? '' : 'primary'),
        all.length > 0 &&
          (sure
            ? el(
                'p',
                { className: 'timetable-sure' },
                'Clear every class from this device? ',
                button('Yes, clear it', () => (clear(store), (list = []), stop(), (sure = false), main())),
                ' ',
                button('Keep it', () => ((sure = false), main()), 'quiet'),
              )
            : button('Clear my timetable', () => ((sure = true), main()), 'quiet')),
      )
    }

    // at is the class being changed, or -1 for a new one.
    function form(at) {
      const old = classes()[at],
        label = el('input', { type: 'text', maxLength: LABEL, autocomplete: 'off', placeholder: 'Lecture, lab or tutorial', value: old?.label ?? '' }), // prettier-ignore
        box = el('input', {
          type: 'text',
          placeholder: 'Name or code',
          autocomplete: 'off',
          spellcheck: false,
          enterKeyHint: 'search',
          value: old ? nameOf(buildings(), old.place) : '',
        }),
        found = el('ul', { className: 'map-found', hidden: true }),
        start = el('input', { type: 'time', value: old ? boxTime(old.start) : '' }),
        end = el('input', { type: 'time', value: old ? boxTime(old.end) : '' }),
        ticks = WEEK.map(d =>
          el('input', { type: 'checkbox', value: d, checked: old ? old.days.includes(d) : d === day }),
        ),
        wrong = el('p', { className: 'timetable-wrong' }),
        field = (name, ...nodes) => el('label', {}, name, ...nodes)
      let place = old?.place ?? ''
      wrong.setAttribute('role', 'alert')
      function choose(p) {
        place = p.id
        box.value = p.name
        found.hidden = true
        start.focus()
      }
      box.oninput = () => {
        place = ''
        const hits = search(buildings(), box.value, 6)
        found.hidden = !box.value.trim()
        found.replaceChildren(
          ...(hits.length
            ? hits.map(p =>
                el(
                  'li',
                  {},
                  button(p.code ? `${p.name} (${p.code})` : p.name, () => choose(p)),
                ),
              )
            : [el('li', { textContent: 'No buildings match that name.' })]),
        )
      }
      box.onkeydown = e => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        found.querySelector('button')?.click()
      }
      function send(e) {
        e.preventDefault()
        const typed = {
            label: label.value,
            place,
            days: ticks.filter(t => t.checked).map(t => Number(t.value)),
            start: start.value,
            end: end.value,
          },
          next = put(classes(), typed, buildings(), at)
        if (!next.ok) return (wrong.textContent = next.why)
        keep(next.list)
        day = typed.days.includes(day) ? day : WEEK.find(d => typed.days.includes(d))
        main()
      }
      show(
        el(
          'form',
          { className: 'timetable-form', onsubmit: send },
          el('h3', { textContent: old ? 'Change a class' : 'Add a class' }),
          field('Building', box),
          found,
          el(
            'fieldset',
            {},
            el('legend', { textContent: 'Days' }),
            ...ticks.map((t, i) => el('label', { className: 'timetable-tick' }, t, DAYS[WEEK[i]].slice(0, 3))),
          ),
          el('div', { className: 'timetable-times' }, field('Starts', start), field('Ends', end)),
          field('What you call it (optional)', label),
          wrong,
          el('button', { type: 'submit', className: 'primary', textContent: 'Save' }),
          button('Cancel', main, 'quiet'),
          old && button('Delete this class', () => (keep(without(classes(), at)), main()), 'quiet'),
          el('p', { className: 'hint', textContent: 'Saved only on this device.' }),
        ),
      )
      ;(old ? label : box).focus()
    }
    main()
  }

  ;(game.apps ??= []).push({
    id: 'timetable',
    name: 'Timetable',
    icon: 'M5 5h14v15H5zM5 9.5h14M9 3v4M15 3v4M8.5 13h3M8.5 16.5h7',
    open,
  })
  return {
    way: () => walk?.next.line ?? null,
    update() {
      if (!walk) return
      // You stopped the way in the Map app, or asked for another.
      if (game.waypoint.at !== led) return stop()
      const got = walk.step(me.pos.x, me.pos.z)
      if (!got) return
      const s = head()
      game.toast(
        s
          ? `You are at ${got.name}. Next: ${s.label || s.name}, ${sayTime(s.start)} at ${s.name}.`
          : `You are at ${got.name}. That was the last class of the day.`,
      )
    },
  }
}
