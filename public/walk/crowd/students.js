// What the students around campus wear. About three in ten have something from UBC on, and mostly just the one thing. The rest
// wear their own clothes.
// Their bodies, hair and skin still come from style() in limbs-shape.js. Players never look like this by accident: only the
// crowd asks for it.
import { style } from '../people/limbs-shape.js'
import { chance, mix } from '../engine/maths.js'

export const NAVY = 0x002145,
  GOLD = 0xf29d08,
  WHITE = 0xf1eee6,
  GREY = 0xa3a8ad,
  RED = 0xb5161b
// Colours of a top, its letters and their outline. The first ones are the ones you see most.
const CLOTH = [
  [[NAVY, GOLD], 24],
  [[NAVY, WHITE], 22],
  [[NAVY, WHITE, GOLD], 6],
  [[GREY, NAVY, WHITE], 16],
  [[GOLD, NAVY], 16],
  [[WHITE, NAVY, GOLD], 8],
  [[WHITE, NAVY], 8],
]
// Engineers wear red, the colour of the red jackets their student society sells.
const IN_RED = [RED, WHITE]
const NAMES = [
  ['engineering', 9],
  ['science', 9],
  ['arts', 9],
  ['sauder', 7],
  ['forestry', 5],
  ['kin', 5],
  ['nursing', 5],
  ['medicine', 3],
  ['law', 3],
  ['education', 3],
]

// The nth student, always the same one. Kinds take turns, so any few in a row are a fair mix.
export function student(n) {
  const own = style(mix(n, 4177) % 99999),
    roll = chance(mix(n, 911)),
    // One of a list of [thing, how likely].
    odds = pairs => {
      let r = roll() * pairs.reduce((sum, p) => sum + p[1], 0)
      for (const [v, w] of pairs) if ((r -= w) < 0) return v
      return pairs[0][0]
    },
    dice = { roll, odds }
  const turn = (n * 0.61803398875 + 0.1) % 1
  // Their own clothes, but nothing made up to look like ours: no letters at all.
  if (turn > 0.3) return own
  const s = { ...own, colors: { ...own.colors }, prints: {} },
    { colors, prints } = s,
    small = turn > 0.21 // only a scarf, a hat or a bag from UBC
  if (!small) wearTop(s, n, dice)
  wearHat(s, small, dice)
  carryBag(s, small, dice)
  // The straps of a backpack run down both sides of the chest, so the words fit between them.
  if (s.bag && s.bag !== 'tote' && prints.front && s.top !== 'jacket')
    prints.front.at = [0, s.top === 'tee' ? 1.285 : 1.26, 0.2]
  if (small && !prints.bag && !prints.hat) {
    s.scarf = true
    colors.gear = NAVY
    colors.gear2 = roll() < 0.75 ? GOLD : WHITE
  }
  return s
}
function wearTop(s, n, { roll, odds }) {
  const { colors } = s,
    // Only a few have it on the back as well, or down a sleeve or a leg.
    loud = roll() < 0.3
  s.top = odds([
    ['hoodie', 44],
    ['crew', 20],
    ['tee', 15],
    ['jacket', 21],
  ])
  const name = roll() < 0.42 ? odds(NAMES) : '',
    red = name === 'engineering' && roll() < 0.75,
    [cloth, ink, edge] = red ? IN_RED : odds(CLOTH),
    big =
      name ||
      odds([
        ['block', 40],
        ['arc', 22],
        ['bars', 16],
        ['plain', 12],
        ['city', 12],
      ]),
    look = { name, red, cloth, ink, big, loud, words: { ink, edge } }
  if (red && n % 2 === 0) s.top = 'jacket' // so there is always one of those jackets about
  colors.top = cloth
  colors.trim = s.top === 'jacket' ? (edge ?? ink) : cloth
  // Skirts and shorts keep their colour. Long trousers go quiet, so the top is what you see.
  if (s.top === 'jacket') printJacket(s, look, odds)
  else printShirt(s, look, { roll, odds })
  if (loud) printLimbs(s, look, roll)
}
// A zip runs down the middle, so the front has small letters on one side and the back has it all.
function printJacket(s, { name, red, cloth, big, words }, odds) {
  s.prints.front = { design: 'plain', ...words, at: [0.082, 1.32, 0.12] }
  s.prints.back = { design: big, ...words, at: [0, 1.25, name ? 0.27 : 0.34] }
  if (red) {
    s.shine = { top: 0.5 }
    return
  }
  s.arms = 'gear3'
  const onNavy = [
    [GOLD, 4],
    [WHITE, 3],
    [GREY, 3],
  ]
  s.colors.gear3 = cloth === NAVY ? odds(onNavy) : NAVY
}
function printShirt(s, { name, cloth, big, loud, words }, { roll, odds }) {
  const { prints } = s
  prints.front = { design: big, ...words }
  if (loud) {
    const plainBack = [
      [big, 2],
      ['block', 2],
      ['city', 1],
    ]
    prints.back = { design: name ? 'block' : odds(plainBack), ...words }
  }
  if (s.top === 'crew' && loud) prints.back.at = [0, 1.27, 0.34]
  if (s.top === 'tee') {
    prints.front.at = [0, 1.28, 0.29]
    if (loud) prints.back.at = [0, 1.28, 0.33]
    return
  }
  if (name || roll() >= 0.35) return
  s.arms = 'gear3'
  const onNavy = [
    [GOLD, 2],
    [GREY, 2],
  ]
  s.colors.gear3 = cloth === NAVY ? odds(onNavy) : NAVY
}
// Letters down a sleeve and down a leg.
function printLimbs(s, { cloth, ink }, roll) {
  const { colors, prints } = s,
    onNavy = ink === NAVY ? GOLD : ink
  if (s.top !== 'tee' && roll() < 0.5) {
    const sleeve = colors[s.arms ?? 'top']
    prints.sleeve = {
      design: 'stack',
      ink: sleeve === NAVY ? onNavy : sleeve === RED ? WHITE : NAVY,
      at: [roll() < 0.6 ? 0 : 1, 1.29, 0.2],
    }
  }
  if (s.bottom === 'trousers' && roll() < 0.4) {
    const grey = cloth === NAVY && roll() < 0.6
    colors.legs = grey ? 0x8b9096 : NAVY
    prints.leg = { design: 'stack', ink: grey ? NAVY : onNavy, at: [roll() < 0.5 ? -1 : 1, 0.68, 0.3] }
  }
}
function wearHat(s, small, { roll, odds }) {
  const { colors, prints } = s,
    [main, second] = odds([
      [[NAVY, GOLD], 5],
      [[GOLD, NAVY], 3],
      [[WHITE, NAVY], 2],
    ])
  if (s.hat && (small || roll() < 0.12)) {
    colors.hat = main
    prints.hat = { design: 'plain', ink: second }
    return
  }
  if (s.hat || roll() >= (small ? 0.45 : 0.04)) return
  // The striped toque, a plain one or a cap. Only the toque goes over big hair.
  const kinds = [
      ['toque', 4],
      ['beanie', 3],
      ['cap', 3],
    ],
    kind = s.hair === 'curls' || s.hair === 'bun' ? 'toque' : odds(kinds)
  if (kind === 'toque') s.gear = 'toque'
  else s.hat = kind
  colors.hat = colors.cap = main
  colors.cap2 = second
  prints.hat = { design: 'plain', ink: second }
}
function carryBag(s, small, { roll, odds }) {
  const { colors, prints } = s,
    hasOne = small ? !prints.hat && roll() < 0.65 : s.bag && roll() < 0.12
  if (!hasOne) return
  const tote = roll() < 0.3,
    colours = [
      [[NAVY, GOLD], 5],
      [[GOLD, NAVY], 3],
      [[WHITE, NAVY], tote ? 6 : 2],
    ],
    [cloth, ink] = odds(colours.filter(([[cloth]]) => small || cloth !== colors.top))
  s.bag = tote ? 'tote' : true
  colors.bag = cloth
  prints.bag = { design: tote ? 'plain' : 'block', ink, at: tote ? [-0.08, 0.92, 0.25] : undefined }
}
