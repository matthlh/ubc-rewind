// Says so when you stand at a door you can't go through. Buildings you can walk into have inside.js instead.
import { modesOf } from '../play/board.js'
import { doorFinder, lived } from './doors-logic.js'

const AGAIN = 6 // metres to walk away from a door before it is said again

export default function make(game) {
  const { me, body, buildings, state, toast, $ } = game
  const find = doorFinder(
    buildings
      .filter(b => !b.indoors)
      .flatMap(b => b.doors.map(({ x, z, nx, nz }) => ({ x, z, nx, nz, year: b.year, lived: lived(b) }))),
  )
  let wait = 0,
    last = null, // the door you were at a moment ago
    told = null
  // On your own two feet, outdoors and not in the middle of something. Whatever is on screen already goes first.
  const free = () =>
    state.started &&
    !me.act &&
    me.up < 0.5 &&
    !body.userData.limp &&
    !game.ride?.kind &&
    !game.cheat?.fly &&
    !state.offer &&
    !state.near &&
    !game.busy() &&
    !$('toast').textContent &&
    !game.indoors?.() &&
    !modesOf(game).some(m => m.playing?.())
  return {
    update(dt) {
      if ((wait -= dt) > 0) return
      wait = 0.25
      const { x, z } = me.pos
      if (told && Math.hypot(told.x - x, told.z - z) > AGAIN) told = null
      const door = told ? null : find(x, z, me.yaw, state.year),
        stayed = door && door === last
      last = door
      // Only once you have stopped at it, not on your way past.
      if (!stayed || !free()) return
      told = door
      toast(door.lived ? 'People live here, so you can’t go inside.' : 'You can’t go inside this building yet.')
    },
  }
}
