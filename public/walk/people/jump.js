// A Jump button on phones, which have no Space bar. Pressing it is pressing Space: Space is held in game.keys until you let
// go, so whatever reads input.jump sees it, each feature's key() gets it first (that is how you climb the E), and you go up
// off the ground as controls.js does it. The volleyball pad has a Jump of its own, so this one steps aside while that one
// shows. On a ride the touch buttons are put away anyway, in rides.css.
import { jumpUp } from '../screen/controls.js'

// Whether the volleyball pad's own Jump is on screen. Before a game the pad has only Setup.
export const padJumps = pad => Boolean(pad && !pad.hidden && !pad.classList.contains('idle'))

export default function make(game) {
  const { phone, keys, mods, state, $ } = game
  if (!phone) return {}
  let held = false
  const button = game.button('Jump', () => {}),
    // The same order as a Space key going down in controls.js.
    press = () => {
      if (!state.started || game.busy()) return
      held = true
      keys.add('Space')
      jumpUp(game)
      mods.some(m => m.key?.('Space'))
    },
    letGo = () => {
      if (!held) return
      held = false
      keys.delete('Space')
    }
  button.addEventListener('pointerdown', press)
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, letGo)
  button.addEventListener('contextmenu', e => e.preventDefault())
  let pad = null
  return {
    update() {
      pad ??= $('hud')?.querySelector('.volley-pad') ?? null
      const hide = padJumps(pad)
      if (button.hidden !== hide) button.hidden = hide
      // Put away while held, it would never hear the thumb come off.
      if (hide) letGo()
    },
  }
}
