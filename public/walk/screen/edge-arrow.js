// A small arrow at the left or right edge of the screen, while what you are being led to is out of view. It points the way to
// turn. The rule is turnTo in waypoint-logic.js, and the look is in guide.css.
import { inGame } from './guide-card.js'
import { halfView, turnTo } from './waypoint-logic.js'

export default function edgeArrow(game) {
  const { THREE, $, el, camera, state } = game,
    arrow = el('div', { className: 'edge-arrow', hidden: true }),
    ahead = new THREE.Vector3()
  arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15.5 4.5 8 12l7.5 7.5"/></svg>'
  arrow.setAttribute('aria-hidden', 'true')
  $('hud').append(arrow)
  let side = ''
  function look() {
    const to = state.started && !game.busy() && !inGame(game) && (game.guide?.target ?? game.waypoint?.at)
    if (!to) return ''
    camera.getWorldDirection(ahead)
    return turnTo(camera.position, Math.atan2(-ahead.x, -ahead.z), halfView(camera.fov, camera.aspect), to, side)
  }
  return {
    update() {
      const next = look()
      if (next === side) return
      side = next
      arrow.hidden = !side
      arrow.classList.toggle('right', side === 'right')
    },
  }
}
