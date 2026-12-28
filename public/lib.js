// Pure helpers, kept apart from the page so they can be tested in Node.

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

export function bounds(geometry) {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  for (const poly of ringsOf(geometry))
    for (const [x, y] of poly[0]) {
      b[0] = Math.min(b[0], x)
      b[1] = Math.min(b[1], y)
      b[2] = Math.max(b[2], x)
      b[3] = Math.max(b[3], y)
    }
  return b
}
export const centre = geometry => {
  const [w, s, e, n] = bounds(geometry)
  return [(w + e) / 2, (s + n) / 2]
}

export function contains(geometry, [x, y]) {
  return ringsOf(geometry).some(poly => {
    let inside = false
    for (const ring of poly)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i],
          [xj, yj] = ring[j]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
      }
    return inside
  })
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
    for (const poly of ringsOf(f.geometry))
      for (const p of poly[0]) {
        const d = metres(p, point)
        if (d < distance) {
          distance = d
          best = f
        }
      }
  }
  return best
}

export function groupByPlace(memories) {
  const map = new Map()
  for (const m of memories) {
    if (!map.has(m.placeId)) map.set(m.placeId, [])
    map.get(m.placeId).push(m)
  }
  return map
}

// The oldest and newest outside photos, when they are from different years.
export function thenAndNow(memories) {
  const shots = memories.filter(m => m.kind === 'outside' && m.mediaType === 'image').sort((a, b) => a.year - b.year)
  const first = shots[0],
    last = shots.at(-1)
  return first && first.year !== last.year ? [first, last] : null
}
