// For looking at any hour, weather or season while working on the game: ?dev&hour=22.5&weather=rain&hard=0.4&season=fall.
// Without ?dev the address changes nothing, and nothing here is ever saved.
import { pretend } from './weather-logic.js'
import { SEASONS } from './seasons-logic.js'

const number = (text, low, high) => {
  const n = text?.trim() ? Number(text) : NaN
  return n >= low && n <= high ? n : null
}
// { hour, weather, season }, each null if the address does not ask for it.
export function peek(search = globalThis.location?.search ?? '') {
  const ask = new URLSearchParams(search)
  if (!ask.has('dev')) return { hour: null, weather: null, season: null }
  return {
    hour: number(ask.get('hour'), 0, 24),
    weather: pretend(ask.get('weather'), number(ask.get('hard'), 0, 1)),
    season: SEASONS.includes(ask.get('season')) ? ask.get('season') : null,
  }
}
