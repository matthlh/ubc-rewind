// What people type when they look for a place: its other names, and places that are not buildings.
// Only names students really use go in here. test/places.test.mjs checks that every one points at something on campus.
import { BY_E } from '../play/hoop-logic.js'
import { COURT } from '../play/volley-logic.js'

// also    other names for the same place. The map shows these.
// words   things to find it by that are not its name, such as what is inside
// The key is UBC's building id, or the name of a landmark in landmarks-data.js.
export const NAMES = {
  VBL10080: { also: ['IKB'] }, // Irving K. Barber Learning Centre
  VBL10407: { also: ['The Nest'] }, // AMS Student Nest
  VBL10154: { also: ['Koerner'] }, // Walter C. Koerner Library
  VBL10323: { also: ['Buch'] }, // Buchanan Building
  VBL10067: { words: ['Sauder'] }, // Henry Angus Building, home of the Sauder School of Business
  VBL10078: { also: ['ICICS'] }, // the Computer Science building
  VBL10405: { also: ['Freddy Wood'] }, // Frederic Wood Theatre
  VBL10354: { also: ['Bus loop'] }, // UBC Exchange
  VBL10248: { also: ['Old SUB'], words: ['Student Union Building'] }, // UBC Life Building
  VBL10307: { words: ['Thunderbird Arena'] }, // Doug Mitchell Thunderbird Sports Centre, which has the arena in it
  VBL10125: { words: ['Birdcoop'] }, // Student Recreation Centre
  VBL10249: { words: ['Koerner’s Pub'] }, // Thea Koerner House, the graduate student centre
  VBL10086: { words: ['Beaty Museum', 'Beaty Biodiversity Museum'] }, // Beaty Biodiversity Centre
  // Places with many buildings: the one to go to first.
  VBL10231: { words: ['Totem', 'Totem Park'] },
  VBL10108: { words: ['Vanier', 'Place Vanier'] },
  VBL10263: { words: ['Gage'] },
  VBL10088: { words: ['Marine Drive'] },
  VBL10245: { words: ['UBC Farm'] },
  VBL10419: { words: ['Botanical Garden', 'UBC Botanical Garden'] },
  VBL10132: { words: ['TRIUMF'] },
  'Engineers’ Cairn': { also: ['The E'], words: ['Cairn'] },
  'Martha Piper Fountain': { words: ['Martha Piper Plaza', 'Fountain'] },
}

// Open places known by the board that stands in them: its id in ubcv.spots.json, and what to call the place.
export const OPEN = { rose: 'Rose Garden', knoll: 'The Knoll', skate: 'Skate park' }

// Shown before anyone types. By name, as the map has them.
export const SUGGESTED = [
  'AMS Student Nest',
  'Irving K. Barber Learning Centre',
  'Engineers’ Cairn',
  'Martha Piper Fountain',
  'Rose Garden',
  'Wreck Beach',
]

// Things to do. turn is the side you walk up from, and back how many metres short of it you stop.
export const TO_DO = [
  { id: 'hoop', name: 'Basketball hoop', by: 'By the E', x: BY_E.x, z: BY_E.z, turn: BY_E.turn, back: 6 },
  {
    ...{ id: 'volleyball', name: 'Volleyball court', by: 'By the basketball hoop' },
    ...{ x: COURT.x, z: COURT.z, turn: COURT.turn + Math.PI, back: COURT.long + 4 },
  },
]

// The beach, from its own trails: where the stairs start, and the sand at the foot of Trail 6. You look the way they go.
const facing = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
export function beachPlaces(trails) {
  const out = trails.map(({ name, line }) => ({
    ...{ id: name.toLowerCase().replace(' ', '-'), name, by: 'Down to the beach', back: 0 },
    ...{ x: line[0].x, z: line[0].z, turn: facing(line[0], line[Math.min(8, line.length - 1)]) },
    words: name === 'Trail 6' ? ['Wreck Beach stairs'] : [],
  }))
  const line = trails.find(t => t.name === 'Trail 6')?.line
  if (line) {
    const { x, z } = line.at(-1)
    out.push({
      id: 'wreck-beach',
      name: 'Wreck Beach',
      by: 'At the foot of Trail 6',
      x,
      z,
      turn: facing(line[0], { x, z }),
      back: 0,
    })
  }
  return out
}
