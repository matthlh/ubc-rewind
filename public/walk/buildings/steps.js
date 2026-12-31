// The steps and landings outside the buildings modelled by hand are things to stand on. See perches in mods.js.
import { outside } from './handbuilt.js'

export default function make(game) {
  const { buildings, state } = game
  for (const b of buildings.filter(b => b.hand?.floor)) {
    const high = outside(b.hand)
    ;(game.perches ??= []).push((x, z) => (b.year <= state.year ? high(x, z) : -Infinity))
  }
  return {}
}
