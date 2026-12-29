// Hats and outfits: what there is, its colours, and how you get it. The shapes are in costumes-shape.js.
// The server reads this file too, to check what people say they are wearing, so it must not import anything.
//
// To add one: a line here and a shape under the same id in costumes-shape.js. Then give it one way to get it:
//   free: true               yours from the start
//   at: [x, z], area: '...'  it stands somewhere on campus. area is the hint, and finishes "Look ..."
//   nothing                  an achievement gives it: put its id in `gives` in achievements-data.js
// No crests, logos or official marks, and nothing from any First Nation: no regalia, patterns or designs.
//
// colors repaint parts of a person: top trim legs shoe sole hat under shin, cap, cap2, cap3 for a hat, and gear, gear2, gear3 for an outfit.
// shine is how rough each looks, from 0 (a mirror) to 1. over: true is for things that sit on top of hair without pressing it flat.
// prints are words on it, as prints.js draws them.
// An outfit can also set what the person wears under it: top, bottom, bag. hood: true covers the hair and any hat,
// and hands is the colour of the gloves.
export const HATS = [
  { id: 'toque', name: 'Striped toque', free: true, colors: { cap: 0x17375e, cap2: 0xe9e4d6 } },
  {
    id: 'hard-hat',
    name: 'Hard hat',
    at: [237.5, 341.5],
    area: 'near the engineering buildings',
    colors: { cap: 0xf2b90f, cap2: 0x2a2c31 },
    shine: { cap: 0.35 },
  },
  {
    id: 'grad-cap',
    name: 'Graduation cap',
    at: [-199, -418],
    area: 'outside the Chan Centre, where people graduate',
    colors: { cap: 0x16171b, cap2: 0xd9a92c },
  },
  { id: 'rain-hat', name: 'Rain hat', colors: { cap: 0xe9b21c }, shine: { cap: 0.4 } },
  {
    id: 'bucket-hat',
    name: 'Bucket hat',
    at: [-668.3, 347.2],
    area: 'down on Wreck Beach',
    colors: { cap: 0x6f8f7a, cap2: 0xe3ddcc },
  },
  {
    id: 'straw-hat',
    name: 'Straw hat',
    at: [1069, 1610],
    area: 'at the UBC Farm',
    colors: { cap: 0xd9b869, cap2: 0x7c2f28 },
  },
  { id: 'bike-helmet', name: 'Bike helmet', colors: { cap: 0x2b8f8a, cap2: 0x1d2024 }, shine: { cap: 0.4 } },
  { id: 'goggles', name: 'Lab goggles', over: true, colors: { cap: 0xa9d3df, cap2: 0x2a2f36 }, shine: { cap: 0.12 } },
  { id: 'headphones', name: 'Headphones', over: true, colors: { cap: 0x22252a, cap2: 0xc8ccd0 } },
  {
    id: 'flower-crown',
    over: true,
    name: 'Flower crown',
    at: [-322, -411],
    area: 'in the Rose Garden',
    colors: { cap: 0x4d7440, cap2: 0xe58aa5, cap3: 0xf6e9da },
  },
]
export const OUTFITS = [
  {
    id: 'ubc-hoodie',
    name: 'UBC hoodie',
    bag: false,
    top: 'hoodie',
    colors: { top: 0x002145, trim: 0x002145 },
    prints: { front: { design: 'block', ink: 0xf29d08 }, back: { design: 'block', ink: 0xf29d08 } },
  },
  {
    id: 'engineer',
    name: 'Engineer’s red jacket',
    top: 'jacket',
    colors: { top: 0xb5161b, trim: 0xf0ece4, under: 0xf0ece4, gear: 0xf0ece4 },
  },
  {
    id: 'lab-coat',
    name: 'Lab coat',
    at: [-12.1, -76.9],
    area: 'around the Chemistry buildings',
    top: 'coat',
    colors: { top: 0xf1f0ec, under: 0x5d7f9e, gear: 0x5d7f9e, gear2: 0x23262d, gear3: 0xb5332c },
  },
  {
    id: 'grad-gown',
    name: 'Graduation gown',
    bag: false,
    top: 'jacket',
    colors: {
      top: 0x17181c,
      trim: 0x17181c,
      under: 0xf0ece4,
      legs: 0x1f2126,
      shoe: 0x17181c,
      gear: 0x1f4f94,
      gear2: 0xd9a92c,
    },
  },
  {
    id: 'rain-gear',
    name: 'Rain gear',
    at: [312, -228],
    area: 'near the bus loop',
    bag: false,
    top: 'coat',
    bottom: 'slim',
    colors: {
      top: 0xe9b21c,
      under: 0x2b3440,
      legs: 0x26303f,
      shoe: 0x1f4a3c,
      sole: 0xd8c9a0,
      gear: 0x1f4a3c,
      gear2: 0xdfe3e2,
    },
    shine: { top: 0.42, shoe: 0.4, gear: 0.4, gear2: 0.3 },
  },
  {
    id: 'goose',
    name: 'Goose costume',
    at: [560, 1080],
    area: 'on the grass by the Thunderbird Stadium',
    hood: true,
    hands: 'gear',
    bag: false,
    top: 'jacket',
    bottom: 'slim',
    colors: {
      top: 0x66574a,
      trim: 0x66574a,
      under: 0x17181b,
      legs: 0x24252a,
      shoe: 0x24252a,
      sole: 0x1b1c20,
      gear: 0x17181b,
      gear2: 0xf0ece2,
      gear3: 0x4f4338,
    },
  },
  {
    id: 'raccoon',
    name: 'Raccoon costume',
    hood: true,
    hands: 'gear2',
    bag: false,
    top: 'jacket',
    bottom: 'trousers',
    colors: {
      top: 0x80848a,
      trim: 0x80848a,
      under: 0x80848a,
      legs: 0x74787e,
      shoe: 0x26282c,
      sole: 0x1b1c20,
      gear: 0x80848a,
      gear2: 0x26282c,
      gear3: 0xe6e3db,
    },
  },
]
export const COSTUMES = [...HATS, ...OUTFITS]
// Whether choosing this part of your own clothes ends trying a costume on: an outfit would only hide what you chose.
export const endsTry = (costume, part) =>
  OUTFITS.includes(costume) && ['top', 'topColour', 'bottom', 'legsColour'].includes(part)
const hats = new Map(HATS.map(c => [c.id, c])),
  outfits = new Map(OUTFITS.map(c => [c.id, c]))

// What someone has on, as one short word: "hat+outfit", either half may be missing, and '' is their own clothes.
// Anything else, from a player or from storage, comes back as ''.
export function cleanWear(v) {
  if (typeof v !== 'string' || v.length > 32) return ''
  const [hat, outfit, more] = v.split('+')
  if (more !== undefined || outfit === undefined || (hat && !hats.has(hat)) || (outfit && !outfits.has(outfit)))
    return ''
  return hat || outfit ? v : ''
}
export function readWear(v) {
  const [hat, outfit] = cleanWear(v).split('+')
  return { hat: hats.get(hat) ?? null, outfit: outfits.get(outfit) ?? null }
}
export const wearOf = (hat, outfit) => cleanWear(`${hat?.id ?? ''}+${outfit?.id ?? ''}`)

// Someone's own looks (from style(look)) with a costume over them.
export function dressed(own, wear) {
  const { hat, outfit } = readWear(wear)
  if (!hat && !outfit) return own
  const s = {
    ...own,
    ...(outfit && {
      outfit: outfit.id,
      hood: outfit.hood,
      hands: outfit.hands,
      top: outfit.top,
      bottom: outfit.bottom ?? own.bottom,
      prints: outfit.prints,
      arms: undefined,
      scarf: false,
    }),
    bag: outfit?.bag ?? own.bag,
    colors: { ...own.colors, ...hat?.colors, ...outfit?.colors },
    shine: { ...hat?.shine, ...outfit?.shine },
  }
  // A long coat hides the top of the legs, so shorts and skirts would show nothing there but skin.
  if (outfit && ['lab-coat', 'grad-gown'].includes(outfit.id) && s.bottom !== 'slim') s.bottom = 'trousers'
  // One at a time on a head, and a hood goes over everything.
  if (hat && !s.hood) Object.assign(s, { gear: hat.id, over: hat.over })
  if (s.hood || hat) s.hat = ''
  return s
}
