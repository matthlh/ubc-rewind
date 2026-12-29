// When the server is full you walk alone, see why, and get a Connect button when there is room. The rules are in queue-logic.js.
// A server that does not answer is none of this: people.js keeps trying it as always.
import { SERVER } from '../../api.js'
import { keyCap } from '../screen/bindings.js'
import { after, asks, FULL, gap, readHealth, SORRY, textOf } from './queue-logic.js'

const PATIENCE = 2500 // ms
const KEY = 'KeyJ'
const ask = () =>
  fetch(`${SERVER.replace(/^ws/, 'http')}/api/health`, { cache: 'no-store', signal: AbortSignal.timeout(PATIENCE) })
    .then(r => r.json())
    .then(readHealth)
    .catch(() => 'down')

export default function make(game) {
  if (!SERVER) return {}
  const { $, el, others, toast } = game
  const box = el('div', { className: 'queue', hidden: true })
  box.setAttribute('role', 'status')
  $('company').after(box)
  let state = '',
    due = 0 // when to ask again

  function move(event) {
    const was = state
    state = after(was, event)
    if (asks(state)) {
      // Only Connect joins from here.
      clearTimeout(others.retry)
      others.lost = false
      due = performance.now() + gap()
    } else if (asks(was) && event === 'down') {
      // Back to trying the server as usual.
      others.lost = true
      others.onCount(null)
      others.join(others.campus, others.name, others.look)
    }
    if (state === was) return
    box.hidden = !state
    box.replaceChildren(...(state ? notice() : []))
    for (const f of game.lobby?.changed ?? []) f()
  }
  function connect() {
    if (state !== 'room') return
    move('press')
    game.lobby.back()
    game.resume()
  }
  // The message, and Connect once there is room. The corner has one, and so does the Private server page, which the mouse can reach.
  function notice() {
    if (state === 'full') {
      const say = el('button', { type: 'button', className: 'queue-say', textContent: FULL }),
        tip = el('span', { className: 'queue-tip', textContent: SORRY })
      say.setAttribute('aria-description', SORRY)
      tip.setAttribute('aria-hidden', true)
      // Touch has no hover, so a tap shows it, and another hides it.
      say.onclick = e => {
        tip.classList.toggle('on')
        // Or the space bar would press it again instead of only jumping.
        if (e.detail && !game.busy()) game.canvas.focus()
      }
      return [say, tip]
    }
    const go = el(
      'button',
      { type: 'button', className: 'primary', disabled: state === 'joining', onclick: connect },
      'Connect',
      !game.phone && keyCap(KEY),
    )
    return [el('p', { textContent: textOf(state) }), go]
  }

  others.onLost = async () => {
    const answer = await ask()
    // If it is already trying again, that try ends here too.
    if (!others.ws) move(answer)
  }
  others.ears.push(() => state && move('in'))
  game.queue = {
    get state() {
      return state
    },
    get text() {
      return textOf(state)
    },
    notice,
    // Whether there is no place for a new lobby. Says so if there isn't. Whoever is in a lobby keeps their place in it.
    async full() {
      if ((await ask()) !== 'full') return false
      if (others.campus && !others.ws) move('full')
      toast(FULL)
      return true
    },
  }
  return {
    key(code) {
      if (code !== KEY || state !== 'room') return
      connect()
      return true
    },
    // Frames stop while the tab is hidden, so nothing is asked then.
    update(dt, now) {
      if (!asks(state) || others.ws || now < due) return
      due = now + gap()
      ask().then(answer => asks(state) && !others.ws && move(answer))
    },
  }
}
