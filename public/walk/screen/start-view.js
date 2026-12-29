// The picture behind the start screen: the engineers' E, with you standing on top of it. Then the short move into your own eyes.
import { HOME } from '../play/carry-logic.js'
import { firstLook } from '../people/look.js'
import { mouseHint } from './mouse-hint.js'
import { backFor, clearing, FROM, GLIDE, glide, LOOK } from './start-view-logic.js'

export default function make(game) {
  const { me, body, camera, land, state, calm, $ } = game,
    card = $('start'),
    spot = game.mods.flatMap(m => m.spots ?? []).find(s => s.p.toy === 'cairn')
  // Someone who follows a link to a place sees that place instead.
  const onE = () => me.on > 1 && Math.hypot(me.pos.x - HOME.x, me.pos.z - HOME.z) < 1
  let t = 0,
    wait = 0,
    free = { x: 0, y: 0, tall: 1 },
    from = null, // where the start screen last looked from
    began = 0
  const hint = mouseHint(game)
  // Slides the whole picture over. Turning the camera instead would stretch the E.
  const slide = share =>
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      (-free.x * share * innerWidth) / 2,
      (free.y * share * innerHeight) / 2,
      innerWidth,
      innerHeight,
    )
  const here = () => {
    const { x, y, z } = camera.position
    return { x, y, z, pitch: camera.rotation.x, yaw: camera.rotation.y, roll: camera.rotation.z }
  }
  function leave() {
    from = null
    if (camera.view?.enabled) camera.clearViewOffset()
  }
  // The normal camera has just been placed, so this only holds it back for a moment. Nothing you do has to wait for it.
  function glideIn() {
    const now = performance.now()
    began ||= now
    if (calm || now - began >= GLIDE) return leave()
    const at = glide(from, here(), now - began)
    camera.position.set(at.x, at.y, at.z)
    camera.rotation.set(at.pitch, at.yaw, at.roll, 'YXZ')
    slide(1 - at.share)
  }
  return {
    camera(dt) {
      if (state.started && from) return glideIn()
      if (state.started || !onE()) return leave()
      t += dt
      began = 0 // the next Start glides in too
      // Asking where the card is makes the page work it out, so not every frame.
      if ((wait -= dt) < 0) {
        wait = 0.25
        free = clearing(card.getBoundingClientRect(), innerWidth, innerHeight)
        slide(1)
      }
      const a = FROM.angle + (calm ? 0 : Math.sin(t / 9) * 0.16),
        back = backFor(free.tall, camera.fov),
        x = HOME.x - Math.sin(a) * back,
        z = HOME.z - Math.cos(a) * back,
        foot = land.at(HOME.x, HOME.z),
        y = Math.max(foot + FROM.high, land.at(x, z) + 0.6)
      camera.position.set(x, y, z)
      camera.rotation.set(Math.atan2(foot + LOOK - y, back), a + Math.PI, 0, 'YXZ')
      from = here()
      // Until everything is up you are still in the picture first-look.js draws. Only one of you at a time.
      body.visible = !document.body.classList.contains('loading')
      if (body.visible) firstLook.leave()
    },
    // No marker on it yet: there is nothing to press. spots.js shows it again by itself.
    update(dt) {
      hint(dt)
      if (!state.started && spot) spot.sprite.visible = false
    },
  }
}
