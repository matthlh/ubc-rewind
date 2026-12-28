// The edge of the map: a plain line about what is out there when you reach it. Also notices when you first stand on the sand.
// The turning back itself happens in glide in you.js, with the rules in edge-logic.js.
import { beyond, FADE, room } from './edge-logic.js'

export default function make(game) {
  const { me, land, state, toast } = game
  if (game.id !== 'ubcv') return {}
  let wait = 0,
    told = false,
    sand = false
  game.region = (at = me.pos) => (onSand(land, at.x, at.z) ? 'Wreck Beach' : '')
  return {
    update(dt) {
      if ((wait -= dt) > 0 || !state.started) return
      wait = 0.4
      const { x, z } = me.pos,
        { d } = room(x, z)
      if (d < FADE * 0.6 && !told) toast(beyond(x, z))
      // Say it again only after a real walk back in.
      told = d < FADE * 0.6 || (told && d < 80)
      if (!sand && onSand(land, x, z)) {
        sand = true
        game.award?.('found-wreck-beach')
      }
    },
  }
}
export const onSand = (land, x, z) => x < 170 && land.at(x, z) < 4.2 && !land.deck(x, z)
