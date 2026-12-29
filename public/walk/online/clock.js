// One time for everyone in a server. It says when it is there, so computers with wrong clocks still agree, and in a private
// server the host can set another time for all. The clock itself is crowd/clock-logic.js, on game.clock.
import { put } from '../engine/page.js'
import { sayTime } from '../crowd/crowd-plan.js'
import { shortDate } from '../crowd/timebar-logic.js'

const GAP = 250, // ms between telling the server
  REST = 200, // ms the slider has to be still, so holding an arrow key down sets the time once
  SCALE = ['Midnight', '6 am', 'Noon', '6 pm', 'Midnight']

export default function sharedClock(game) {
  const { clock, lobby, others, el, toast } = game,
    controls = new Set()
  let told = 0, // the last time the server heard, as clock.ahead
    at = -Infinity,
    shared = false // older servers don't pass the time on
  const day = () => Math.floor(clock.t / 1440),
    today = () => day() === Math.floor((clock.t - clock.ahead) / 1440)

  others.ears.push(message => {
    if (message.t === 'room') {
      clock.joined(message)
      told = clock.ahead
      shared = Boolean(message.now)
    } else if (message.t === 'rules') {
      // The host is ahead of what the server last heard, so only the others follow it.
      if (lobby.hosting) clock.follow({ now: message.now })
      else if (clock.follow(message))
        toast(
          clock.ahead
            ? `The host set the time to ${sayTime(clock.t)}${today() ? '' : ` on ${shortDate(day())}`}.`
            : 'The host set the time back to now.',
        )
    }
  })

  // For the time bar and the phone: a slider for whoever may set the time. Everyone else reads why they can't, and in the public
  // server where they can.
  function control() {
    const time = el('output'),
      date = el('span'),
      slider = el('input', { type: 'range', min: 0, max: 1435, step: 5, ariaLabel: 'Time of day' }),
      scale = el('div', { className: 'time-scale' }, ...SCALE.map(textContent => el('span', { textContent }))),
      button = (textContent, onclick) =>
        el('button', { type: 'button', className: 'people-button', textContent, onclick }),
      now = button('Now', () => clock.set(null)),
      next = button('Next class change', () => clock.set(clock.next())),
      set = el('div', { className: 'time-slide' }, slider, scale, el('div', { className: 'people-do' }, now, next)),
      note = el('p', { className: 'hint' }),
      own = button('Private server', () => game.openMenu('people')),
      node = el(
        'section',
        { className: 'time-set' },
        el('p', { className: 'time-shown' }, time, ' ', date),
        set,
        note,
        own,
      )
    scale.setAttribute('aria-hidden', 'true')
    let held = false, // it stays where your thumb is until the time is set
      rest = 0
    slider.oninput = () => {
      held = true
      draw()
    }
    slider.onchange = slider.onpointerup = () => {
      clearTimeout(rest)
      rest = setTimeout(() => {
        if (held) clock.set(slider.valueAsNumber)
        held = false
      }, REST)
    }
    function draw() {
      const may = clock.mine,
        said = sayTime(held ? slider.valueAsNumber : clock.t),
        minutes = String(Math.floor(clock.minutes / 5) * 5)
      put(time, said)
      put(date, shortDate(day()))
      set.hidden = !may
      if (!held && slider.value !== minutes) slider.value = minutes
      if (slider.ariaValueText !== said) slider.ariaValueText = said
      now.disabled = !clock.ahead
      put(
        note,
        !lobby?.id
          ? ''
          : lobby.open
            ? 'The public server follows real time. In a private server, the host sets its time. Always bright in Settings keeps campus light.'
            : !may
              ? 'The host sets the time for everyone here.'
              : shared
                ? 'Everyone on this server sees this time.'
                : '',
      )
      note.hidden = !note.textContent
      own.hidden = !lobby?.id || !lobby.open
    }
    draw()
    controls.add({ node, draw })
    return node
  }
  clock.control = control
  ;(game.apps ??= []).push({
    id: 'time',
    name: 'Time',
    icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
    open: page => page.append(control()),
  })

  return {
    // Leaving a server for a walk by yourself. In a new server its own time follows right after this.
    fresh: () => lobby?.id || clock.joined({}),
    update(dt, now) {
      if (!lobby?.hosting) told = clock.ahead
      else if (clock.ahead !== told && now - at > GAP) {
        told = clock.ahead
        at = now
        others.send({ t: 'time', ahead: told })
      }
      for (const c of controls) c.node.isConnected ? c.draw() : controls.delete(c)
    },
  }
}
