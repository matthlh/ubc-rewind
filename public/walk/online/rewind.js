// Turning campus back to an earlier year, with R or in the Friends app. A private lobby has one year, set by its host.
// The buildings follow game.state.year by themselves.
import { put } from '../engine/page.js'
import { FIRST_YEAR, mayRewind, pastYear, wayFrom } from './rewind-logic.js'

const PACE = 13, // years a second
  GAP = 250 // ms between telling the lobby

export default function rewind(game) {
  const { state, lobby, others, calm, el, setYear } = game,
    controls = new Set()
  let way = 0, // -1 while the years go back, 1 while they go forward
    told = state.latest, // the last year the lobby heard
    at = -Infinity

  // The year of the lobby you are in. Today in a public one, and by yourself.
  function follow() {
    way = 0
    setYear(lobby?.year || state.latest)
    told = state.year
  }
  // The host is ahead of what the lobby last heard, so only the others follow it.
  lobby?.changed.add(() => mayRewind(lobby) || follow())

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

  // For the Friends app: a slider for whoever may change the year. Everyone else reads which year the host set.
  function control() {
    const year = el('output'),
      slider = el('input', { type: 'range', min: FIRST_YEAR, max: state.latest, step: 1 }),
      label = el('label', {}, el('span', {}, 'Rewind campus ', year), slider),
      note = el('p', { className: 'hint' }),
      node = el('section', { className: 'people-year' }, label, note)
    slider.oninput = () => {
      if (!mayRewind(lobby)) return
      way = 0
      setYear(slider.valueAsNumber)
    }
    function draw() {
      const may = mayRewind(lobby),
        now = String(Math.round(state.year))
      node.hidden = !may && !pastYear(state)
      label.hidden = !may
      put(year, now)
      if (slider.value !== now) slider.value = now
      put(note, !may ? `The host set the year to ${now}.` : lobby?.id ? 'Everyone on this server sees this year.' : '')
    }
    draw()
    controls.add({ node, draw })
    return node
  }
  game.rewind = { control }

  return {
    fresh: follow,
    key(code) {
      if (code !== 'KeyR' || !mayRewind(lobby)) return false
      press()
      return true
    },
    update(dt, now) {
      if (way) play(dt)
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
