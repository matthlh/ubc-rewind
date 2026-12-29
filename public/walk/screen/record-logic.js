// The sums behind the yearly photo record: what each year has, what it is missing, and which photos to compare.
// A year of null means all years.
import { matchedByEye } from '../buildings/facade.js'
import { FEATURED, VIEWS } from './record-data.js'

export const inYear = (memories, year) => (year === null ? memories : memories.filter(m => m.year === year))
export const outsidePhotos = memories => memories.filter(m => m.kind === 'outside' && m.mediaType === 'image')

// Which views of one building have a photo. One outside photo of any view is enough for it to count as photographed.
export function viewsOf(memories, year) {
  const photos = inYear(outsidePhotos(memories), year),
    seen = new Set(photos.map(m => m.view)),
    keys = Object.keys(VIEWS)
  return {
    photographed: photos.length > 0,
    has: keys.filter(k => seen.has(k)),
    missing: keys.filter(k => !seen.has(k)),
    unsorted: photos.filter(m => !m.view).length,
  }
}

// Was it there yet? A building whose year we don't know counts as there.
export const stoodIn = (building, year) => year === null || !(building.year > year)

// Every featured building for a year, the ones with the most views missing first. places is what the map knows. One that was
// not built yet is left out, unless someone has a photo that says otherwise.
export function coverage(places, memories, year) {
  const list = FEATURED.map(id => places.find(p => p.id === id))
    .filter(Boolean)
    .map(place => ({
      place,
      ...viewsOf(
        memories.filter(m => m.placeId === place.id),
        year,
      ),
    }))
    .filter(o => o.photographed || stoodIn(o.place.b, year))
    .sort((a, b) => a.photographed - b.photographed || b.missing.length - a.missing.length)
  return { list, all: list.length, done: list.filter(o => o.photographed).length }
}
export const coverageLine = ({ done, all }, year) =>
  all
    ? `${done} of ${all} featured buildings photographed ${year === null ? 'in any year' : `for ${year}`}`
    : `None of the featured buildings were here yet in ${year}`

// The years to offer, newest first: this one, any with a photo, and the one being looked at even if it has none.
export const yearsToShow = (memories, latest, chosen) =>
  [...new Set([latest, chosen ?? latest, ...memories.filter(m => m.mediaType === 'image').map(m => m.year)])].sort(
    (a, b) => b - a,
  )

/* ---- Comparing ---- */
export const yearsToCompare = memories => [...new Set(outsidePhotos(memories).map(m => m.year))].sort((a, b) => a - b)

// One photo from each year: two of the same view if there are any, else the newest of each.
export function pairOf(memories, then, now) {
  const from = year => inYear(outsidePhotos(memories), year).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [olds, news] = [from(then), from(now)]
  if (!olds.length || !news.length) return null
  for (const view of Object.keys(VIEWS)) {
    const pair = [olds, news].map(list => list.find(m => m.view === view))
    if (pair.every(Boolean)) return pair
  }
  return [olds[0], news[0]]
}
export const sameView = ([a, b]) => Boolean(a.view) && a.view === b.view
export function viewNote([a, b]) {
  if (sameView([a, b])) return ''
  return a.view && b.view
    ? 'These photos show different views, so they don’t line up.'
    : 'We don’t know if these photos show the same view.'
}

/* ---- The 3D model ---- */
// How real a building looks in the game. It comes from how the building is drawn and never from the photos people add.
export function modelStatus(building) {
  if (building.hand)
    return { id: 'hand', text: 'Modelled by hand from UBC’s map, a height scan and photos. Some details are guessed.' }
  if (matchedByEye(building))
    return { id: 'eye', text: 'The walls and windows are matched by eye to photos. They are close, not exact.' }
  return { id: 'estimate', text: 'The walls and windows are a guess from its age and use.' }
}
