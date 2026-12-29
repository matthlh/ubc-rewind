// Turning campus back to an earlier year, with R or in the Friends app. A private lobby has one year, set by its host.
// The buildings follow game.state.year by themselves. From a public lobby, both ways start a private one first, after asking.
import { clamp } from '../engine/maths.js'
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
    soon = false // the years start going back once your private lobby is open

  // The year of the lobby you are in. Today in a public one, and by yourself.
  function follow() {
    way = 0
    setYear(lobby?.year || state.latest)
    told = state.year
  }
  lobby?.changed.add(() => {
    // The host is ahead of what the lobby last heard, so only the others follow it.
    if (!mayRewind(lobby)) return follow()
    if (!soon || !lobby.hosting) return
    soon = false
    press()
  })

  function press() {
    way = wayFrom(way, state.year)
    if (!way) setYear(Math.round(state.year))
    else if (calm) {
      setYear(way < 0 ? FIRST_YEAR : state.latest)
      way = 0
    }
  }
  function play(dt) {
    setYear(state.year + way * dt * PACE)
    if (state.year <= FIRST_YEAR || state.year >= state.latest) way = 0
  }

  /* ---------- Out of a public lobby ---------- */
  const bar = el('i'),
    warning = el(
      'div',
      { className: 'toast leaving', role: 'status', hidden: true },
      el('p', {}, 'Keep holding ', keyCap('KeyR'), ' to leave this lobby and rewind.'),
      bar,
    )
  $('toast').after(warning)
  async function leave() {
    toast('Starting a private lobby…')
    soon = await lobby.start()
  }
  // By the clock, not by frames, so a slow computer doesn't make you hold it longer.
  function hold(now) {
    const holding = game.keys.has('KeyR') && !game.busy() && mustLeave(lobby),
      part = clamp((now - since) / 1000 / HOLD)
    bar.style.transform = `scaleX(${part})`
    warning.hidden = !holding || part === 1
    if (!warning.hidden) return
    since = null
    if (holding) leave()
    else if (!game.busy() && mustLeave(lobby))
      toast(`Rewind needs a private lobby. Hold ${game.keyName('KeyR')} to leave this lobby and start one.`)
  }
  // The same on the Friends page, where the first press says what will happen and the second does it.
  function door() {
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
    function ask(now) {
      sure = now
      asked = performance.now()
      stay.hidden = !sure
      put(go, sure ? 'Leave and rewind' : 'Rewind campus')
      put(
        say,
        sure
          ? 'You’ll leave this lobby and start a private one. Friends need a new invite link to come along.'
          : 'Rewinding starts a private lobby, where everyone sees the same year.',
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

  // For the Friends app: a slider for whoever may change the year. In a private lobby everyone else reads which year the host
  // set, and in a public one they can start their own.
  function control() {
    const year = el('output'),
      slider = el('input', { type: 'range', min: FIRST_YEAR, max: state.latest, step: 1 }),
      label = el('label', {}, el('span', {}, 'Rewind campus ', year), slider),
      note = el('p', { className: 'hint' }),
      out = door(),
      node = el('section', { className: 'people-year' }, label, note, out)
    slider.oninput = () => {
      if (!mayRewind(lobby)) return
      way = 0
      setYear(slider.valueAsNumber)
    }
    function draw() {
      const may = mayRewind(lobby),
        leaving = mustLeave(lobby),
        now = String(Math.round(state.year))
      node.hidden = !may && !leaving && !pastYear(state)
      label.hidden = !may
      note.hidden = leaving
      out.hidden = !leaving
      put(year, now)
      if (slider.value !== now) slider.value = now
      put(note, !may ? `The host set the year to ${now}.` : lobby?.id ? 'Everyone in this lobby sees this year.' : '')
    }
    draw()
    controls.add({ node, draw })
    return node
  }
  game.rewind = { control }

  return {
    fresh() {
      follow()
      if (lobby.open) soon = false
    },
    key(code) {
      if (code !== 'KeyR') return false
      if (mayRewind(lobby)) press()
      else if (mustLeave(lobby)) {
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
