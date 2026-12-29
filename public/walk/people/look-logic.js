// Who you are: a number, which style() in limbs-shape.js turns into a whole person, and whatever parts you chose yourself.
// In the browser a look is that number, or a number with choices after it, like '12345b1s2'. Between players and in your
// saves the two travel apart, so a server or a game from before choices still finds the number and shows who that is.
// The server reads this file too, so it imports nothing.

/* ---------- What there is ---------- */
// style() rolls from these. Changing a list, or its order, changes how everyone looks.
export const CLOTH = [
    0x1f3a5f, 0x7a2e2b, 0x3c4a3a, 0x3f4147, 0xb0762c, 0x5a4468, 0x2f6a6b, 0x8d939b, 0xc9c2b2, 0x24262b, 0x9c5a4a,
    0x4d6d8f,
  ],
  COATS = [0x8a6f4d, 0x2b2d33, 0x565b63, 0x3a3f35, 0x6f5a48],
  TEES = [0xd8d5cc, 0x2c3038, 0x7d8f7a, 0xb65a44, 0x3e5c86, 0xc99c3d],
  LEGS = [0x23262d, 0x33435f, 0x5b5346, 0x4b5c78, 0x3a3d42, 0x7a7059],
  SKIN = [0xd9a585, 0xcc936c, 0xbd8258, 0xa36a42, 0x7d4c2e, 0x573522],
  HAIR = [0x17120f, 0x1d1613, 0x3a2416, 0x6b4526, 0x9a7a4d, 0x7a3b20, 0x55504c],
  LONG = ['trousers', 'slim'] // the only bottoms that go under a coat

// What you can choose: [what style() calls it, what players read]. A choice is sent as the part's letter and a place in
// its list, so only ever add to the end. of says which one someone has on.
export const PARTS = [
  {
    ...{ id: 'body', key: 'b', name: 'Body', of: s => s.slight },
    values: [
      [false, 'Masculine'],
      [true, 'Feminine'],
    ],
  },
  {
    ...{ id: 'skin', key: 's', name: 'Skin', colour: true, of: s => s.colors.skin },
    values: [
      [SKIN[0], 'Lightest'],
      [SKIN[1], 'Light'],
      [SKIN[2], 'Tan'],
      [SKIN[3], 'Brown'],
      [SKIN[4], 'Dark'],
      [SKIN[5], 'Darkest'],
    ],
  },
  {
    ...{ id: 'hair', key: 'h', name: 'Hair', of: s => s.hair },
    values: [
      ['crop', 'Cropped'],
      ['short', 'Short'],
      ['curls', 'Curls'],
      ['bob', 'Bob'],
      ['long', 'Long'],
      ['tail', 'Ponytail'],
      ['bun', 'Bun'],
    ],
  },
  {
    ...{ id: 'hairColour', key: 'c', name: 'Hair colour', colour: true, of: s => s.colors.hair },
    // The second black in the list is too close to the first to choose between.
    values: [
      [HAIR[0], 'Black'],
      [HAIR[2], 'Dark brown'],
      [HAIR[3], 'Brown'],
      [HAIR[4], 'Blond'],
      [HAIR[5], 'Red'],
      [HAIR[6], 'Grey'],
    ],
  },
  {
    ...{ id: 'top', key: 't', name: 'Top', of: s => s.top },
    values: [
      ['tee', 'T-shirt'],
      ['hoodie', 'Hoodie'],
      ['jacket', 'Jacket'],
      ['coat', 'Coat'],
    ],
  },
  {
    ...{ id: 'topColour', key: 'u', name: 'Top colour', colour: true, of: s => s.colors.top },
    values: [
      [TEES[0], 'White'],
      [CLOTH[8], 'Cream'],
      [CLOTH[7], 'Light grey'],
      [CLOTH[3], 'Dark grey'],
      [CLOTH[9], 'Black'],
      [CLOTH[0], 'Navy'],
      [CLOTH[11], 'Blue'],
      [CLOTH[6], 'Teal'],
      [TEES[2], 'Light green'],
      [CLOTH[2], 'Dark green'],
      [TEES[5], 'Yellow'],
      [CLOTH[4], 'Mustard'],
      [TEES[3], 'Orange'],
      [CLOTH[1], 'Dark red'],
      [CLOTH[5], 'Purple'],
      [COATS[0], 'Camel'],
    ],
  },
  {
    ...{ id: 'bottom', key: 'l', name: 'Bottom', of: s => s.bottom },
    values: [
      ['trousers', 'Trousers'],
      ['slim', 'Slim trousers'],
      ['shorts', 'Shorts'],
      ['skirt', 'Skirt'],
    ],
  },
  {
    ...{ id: 'legsColour', key: 'p', name: 'Bottom colour', colour: true, of: s => s.colors.legs },
    values: [
      [LEGS[0], 'Black'],
      [LEGS[4], 'Grey'],
      [LEGS[1], 'Navy'],
      [LEGS[3], 'Blue'],
      [LEGS[2], 'Brown'],
      [LEGS[5], 'Khaki'],
    ],
  },
]
export const START = ['body', 'skin', 'hair', 'hairColour'] // the ones on the start screen

/* ---------- Checking and carrying ---------- */
const MOST = 99999,
  FORM = /^(?:[a-z](?:0|[1-9]\d?)){1,16}$/,
  WHOLE = /^(\d{1,5})((?:[a-z]\d{1,2})+)$/
// The choices as text, with nothing in them but parts we know and values they have, each once and in our order. '' if
// it is anything else. Everything from another player, or from a save, comes through here.
export function cleanChosen(v) {
  if (typeof v !== 'string' || v.length > 48 || !FORM.test(v)) return ''
  const seen = {}
  for (const [, key, i] of v.matchAll(/([a-z])(\d+)/g)) seen[key] ??= Number(i)
  return PARTS.filter(p => p.values[seen[p.key]])
    .map(p => p.key + seen[p.key])
    .join('')
}
// A look with choices is text, and one without is only the number.
export function join(look, chosen) {
  const good = cleanChosen(chosen)
  return good ? `${Number.isFinite(look) ? Math.abs(Math.trunc(look)) % (MOST + 1) : 0}${good}` : look
}
export function split(look) {
  if (typeof look !== 'string') return { look, chosen: '' }
  const [, number = 0, chosen = ''] = WHOLE.exec(look) ?? []
  return { look: Number(number), chosen: cleanChosen(chosen) }
}
// What a message says about a look. Without choices it is what it always was.
export function told(whole) {
  const { look, chosen } = split(whole)
  return chosen ? { look, chosen } : { look }
}

/* ---------- Choosing ---------- */
// { skin: 0x573522, … } from the text, for style().
export const choicesOf = chosen =>
  Object.fromEntries(
    PARTS.flatMap(p => {
      const i = new RegExp(`${p.key}(\\d+)`).exec(chosen)?.[1]
      return i === undefined ? [] : [[p.id, p.values[i][0]]]
    }),
  )
// The same look with one part changed to number i in its list.
export function choose(whole, id, i) {
  const part = PARTS.find(p => p.id === id),
    { look, chosen } = split(whole)
  return part?.values[i] ? join(look, `${part.key}${i}${chosen}`) : whole
}
const apart = (a, b) => [16, 8, 0].reduce((n, at) => n + (((a >> at) & 255) - ((b >> at) & 255)) ** 2, 0)
// Which one in its list someone has on. A number can roll a colour that is not offered: then it is the closest one.
export function worn(id, style) {
  const { of, colour, values } = PARTS.find(p => p.id === id),
    has = of(style)
  if (!colour) return values.findIndex(v => v[0] === has)
  return values.reduce((best, v, i) => (apart(v[0], has) < apart(values[best][0], has) ? i : best), 0)
}
export const anyLook = () => Math.floor(Math.random() * MOST)

/* ---------- Keeping it ---------- */
// null if there is none yet.
export function savedLook(store) {
  const look = store.get('rewind-look', null)
  return look === null ? null : join(look, store.get('rewind-chosen', ''))
}
export function saveLook(store, whole) {
  const { look, chosen } = split(whole)
  store.set('rewind-look', look)
  store.set('rewind-chosen', chosen)
}
