// Turning with the keyboard, for anyone who can't use a mouse or a touch screen. Hold a key to keep turning.
const SPEED = 1.8 // radians a second, at the normal mouse speed

export default function make(game) {
  const { me, keys } = game
  return {
    update(dt) {
      if (game.busy()) return
      me.yaw += (keys.has('Comma') - keys.has('Period')) * SPEED * game.mouse * dt
    },
  }
}
