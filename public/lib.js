// Pure helpers, kept apart from the page so they can be tested in Node.
import { inRing } from './walk/engine/lines.js'
import { addTo } from './walk/engine/maths.js'

// Paused until the idea is worked out. Set to true to bring back the year slider, the rewind button and the R key.
export const REWIND = false

// The form where players say what they think. Empty means there is no form yet, and nothing in the game mentions it.
export const FEEDBACK_FORM =
  'https://docs.google.com/forms/d/e/1FAIpQLSep61mI_vHKaJe4fZKGL7GlbI3CZwcGZHTdSngJXw2hF7vYww/viewform'

// The same form with its question about where already filled in, so a report says which spot it is about. Players can change it.
export const feedbackFrom = place =>
  FEEDBACK_FORM && `${FEEDBACK_FORM}?${new URLSearchParams({ usp: 'pp_url', 'entry.44078662': place.slice(0, 120) })}`

// The form people send photos of UBC to. Empty means there is no form yet, and nothing in the game mentions it.
export const PHOTO_FORM =
  'https://docs.google.com/forms/d/e/1FAIpQLSclyJFZN91a5-5WXdfVnsNDqVYhEVmDwc5ysm9e6pSvGnbRSA/viewform'

// Every campus the game knows. The server reads campuses/sources.json, and a test keeps the two the same.
export const CAMPUSES = [{ id: 'ubcv', name: 'UBC Vancouver', short: 'Vancouver' }]

// The most the server takes in one file.
export const MAX_UPLOAD = 60 * 1024 * 1024

export const ringsOf = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)

export function contains(geometry, [x, y]) {
  // In the outline and in none of the holes: an odd number of its rings.
  return ringsOf(geometry).some(rings => rings.filter(ring => inRing(ring, x, y)).length % 2)
}

export function metres([ax, ay], [bx, by]) {
  const k = Math.cos((((ay + by) / 2) * Math.PI) / 180)
  return Math.hypot((bx - ax) * k, by - ay) * 111320
}

// The building a photo was taken at: the one it is inside, else the nearest edge within `limit` metres.
export function nearest(features, point, limit = 80) {
  let best = null,
    distance = limit
  for (const f of features) {
    if (contains(f.geometry, point)) return f
    const corners = ringsOf(f.geometry).flatMap(([outline]) => outline),
      d = Math.min(...corners.map(p => metres(p, point)))
    if (d < distance) {
      distance = d
      best = f
    }
  }
  return best
}

export function groupByPlace(memories) {
  const map = new Map()
  for (const memory of memories) addTo(map, memory.placeId, memory)
  return map
}

// The oldest and newest outside photos, when they are from different years.
export function thenAndNow(memories) {
  const shots = memories.filter(m => m.kind === 'outside' && m.mediaType === 'image').sort((a, b) => a.year - b.year)
  const first = shots[0],
    last = shots.at(-1)
  return first && first.year !== last.year ? [first, last] : null
}
