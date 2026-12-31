// Turning campus back to an earlier year, with R or in the Private server app. A private lobby has one year, set by its host.
// The buildings follow game.state.year by themselves. From a public lobby, both ways start a private one first, after asking.
import { clamp } from '../engine/maths.js'
import { track } from '../engine/usage.js'
import { put } from '../engine/page.js'
import { keyCap } from '../screen/bindings.js'
import { FIRST_YEAR, HOLD, mayRewind, mustLeave, pastYear, wayFrom } from './rewind-logic.js'

const PACE = 13, // years a second
  GAP = 250 // ms between telling the lobby

export default function rewind(game) {
  const { $, state, lobby, others, calm, el, setYear, toast } = game,
    controls = new Set()
  let way = 0, // -1 while the years go back, 1 while they go forward
    told = state.latest, // the last year the lobby heard
    at = -Infinity,
    since = null, // when R went down in a public lobby, or null
    starting = false, // finding out if there is room for your private lobby
    soon = false // the years start going back once it is open

  // The lobby you are in. When the line to the server drops you walk by yourself, but game.lobby still has the old one.
  const here = () => (others.ws?.readyState === 1 ? lobby : null)
  // The year of the lobby you are in. Today in a public one, and by yourself.
  function follow() {
    way = 0
    setYear(lobby?.year || state.latest)
    told = state.year
  }
  // The host is ahead of what the lobby last heard, so only the others follow it.
  lobby?.changed.add(() => mayRewind(here()) || follow())

  // Counted once the player has stopped on a year, not for every year on the way there.
  let counting
  function settled() {
    clearTimeout(counting)
    counting = setTimeout(() => track('year changed', { year: Math.round(state.year) }), 1500)
  }
  function press() {
    way = wayFrom(way, state.year)
    if (!way) setYear(Math.round(state.year))
    else if (calm) {
      setYear(way < 0 ? FIRST_YEAR : state.latest)
      way = 0
    }
    if (!way) settled()
  }
  function play(dt) {
    setYear(state.year + way * dt * PACE)
    if (state.year <= FIRST_YEAR || state.year >= state.latest) {
      way = 0
      settled()
    }
  }

  /* ---------- Out of a public lobby ---------- */
  const bar = el('i'),
    warning = el(
      'div',
      { className: 'toast leaving', role: 'status', hidden: true },
      el('p', {}, 'Keep holding ', keyCap('KeyR'), ' to leave this server and rewind.'),
      bar,
    )
  $('toast').after(warning)
  async function leave() {
    if (starting) return
    starting = true
    toast('Starting a private server…')
    soon = await lobby.start()
    starting = false
  }
  // By the clock, not by frames, so a slow computer doesn't make you hold it longer.
  function hold(now) {
    const holding = game.keys.has('KeyR') && !game.busy() && mustLeave(here()),
      part = clamp((now - since) / 1000 / HOLD)
    bar.style.transform = `scaleX(${part})`
    warning.hidden = !holding || part === 1
    if (!warning.hidden) return
    since = null
    if (holding) leave()
    else if (!game.busy() && mustLeave(here()))
      toast(`Rewind needs a private server. Hold ${game.keyName('KeyR')} to leave this server and start one.`)
  }
  // The same on the Private server page, where the first press says what will happen and the second does it.
  function wayOut() {
    let sure = false,
      asked = 0 // when you were last asked
    const say = el('p', { className: 'hint', role: 'status' }),
      go = el('button', {
        type: 'button',
        className: 'people-button',
        // Holding Enter presses a button over and over. In braces, as giving back false would stop the first press too.
        onkeydown: e => {
          if (e.repeat) e.preventDefault()
        },
        onclick: () => {
          if (!sure) return ask(true)
          // A double click or tap is one press, not a yes.
          if (performance.now() - asked < 500) return
          game.closeMenu()
          game.closePhone()
          leave()
        },
      }),
      stay = el('button', {
        type: 'button',
        className: 'people-button',
        textContent: 'Stay here',
        onclick: () => {
          ask(false)
          go.focus()
        },
      })
    function ask(again) {
      sure = again
      asked = performance.now()
      stay.hidden = !sure
      put(go, sure ? 'Leave and rewind' : 'Rewind campus')
      put(
        say,
        sure
          ? 'You’ll leave this server and start a private one. Friends need a new invite link to come along.'
          : 'Rewinding starts a private server, where everyone sees the same year.',
      )
    }
    ask(false)
    return el(
      'div',
      { className: 'people-leave' },
      el('h3', { textContent: 'Rewind' }),
      say,
      el('div', { className: 'people-do' }, go, stay),
    )
  }

  // For the Private server app: a slider for whoever may change the year. In a private lobby everyone else reads which year the host
  // set, and in a public one they can start their own.
  function control() {
    const year = el('output'),
      slider = el('input', { type: 'range', min: FIRST_YEAR, max: state.latest, step: 1 }),
      label = el('label', {}, el('span', {}, 'Rewind campus ', year), slider),
      note = el('p', { className: 'hint' }),
      out = wayOut(),
      node = el('section', { className: 'people-year' }, label, note, out)
    slider.oninput = () => {
      if (!mayRewind(here())) return
      way = 0
      setYear(slider.valueAsNumber)
    }
    slider.onchange = () => mayRewind(here()) && settled()
    function draw() {
      const may = mayRewind(here()),
        leaving = mustLeave(here()),
        now = String(Math.round(state.year))
      node.hidden = !may && !leaving && !pastYear(state)
      label.hidden = !may
      note.hidden = leaving
      out.hidden = !leaving
      put(year, now)
      if (slider.value !== now) slider.value = now
      put(note, !may ? `The host set the year to ${now}.` : here()?.id ? 'Everyone on this server sees this year.' : '')
    }
    draw()
    controls.add({ node, draw })
    return node
  }
  game.rewind = { control }

  return {
    fresh() {
      follow()
      if (soon && lobby.hosting) press()
      soon = false
    },
    key(code) {
      if (code !== 'KeyR') return false
      if (starting) return true
      if (mayRewind(here())) press()
      else if (mustLeave(here())) {
        toast('')
        since = performance.now()
      } else toast('Only the host can rewind.')
      return true
    },
    update(dt, now) {
      if (way) play(dt)
      if (since !== null) hold(now)
      const year = Math.round(state.year)
      if (lobby?.hosting && year !== told && now - at > GAP) {
        told = year
        at = now
        others.send({ t: 'year', year })
      }
      for (const c of controls) c.node.isConnected ? c.draw() : controls.delete(c)
    },
  }
}
