// Crouching. Hold C, or tap Crouch on a phone and tap it again to stand up. me.low is how far down you are, from 0 to 1.
// It is not a pose of its own, so you can still throw, wave or look at your phone. Other players are sent 'crouch' when
// you have no other pose, and limbs-motion.js bends the knees.
// The poses that still work from down there. Anything else, such as dancing or riding, stands you up.
const FREE = new Set(['', 'phone', 'throw', 'catch', 'push', 'wave', 'point', 'clap', 'cheer'])

export const canCrouch = (me, { limp, riding, flying } = {}) =>
  FREE.has(me.act ?? '') && !limp && !riding && !flying && me.up <= (me.on ?? 0) + 0.05
// What other players are told you are doing.
export const shown = me => me.act || (me.low > 0.5 ? 'crouch' : '')

export default function make(game) {
  const { me, body, keys, phone, state } = game
  let tapped = false
  me.low = 0
  const button =
    phone &&
    game.button('Crouch', () => {
      tapped = !tapped
      button.setAttribute('aria-pressed', tapped)
    })
  return {
    camera(dt) {
      const riding = Boolean(game.ride?.kind)
      if (tapped && riding) {
        tapped = false
        button.setAttribute('aria-pressed', false)
      }
      const down =
        state.started &&
        (tapped || keys.has('KeyC')) &&
        canCrouch(me, { limp: body.userData.limp, riding, flying: game.cheat.fly })
      me.low += ((down ? 1 : 0) - me.low) * (1 - Math.exp(-dt * 14))
      if (me.low < 0.002) me.low = 0
    },
  }
}
