// The seasons: which one a date falls in, the colour of each kind of tree in each, and how much drifts down near you.
// It draws nothing, so tests can run it. trees.js paints with tintOf, and seasons.js does the rest.
// What is real and what is guessed here is in docs/BUILDING.md, under Seasons. Nearly all of it is guessed.

export const SEASONS = ['spring', 'summer', 'fall', 'winter']
export const NAMES = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' }
// What a player who never touched the switch gets. 'auto' follows the game's date. Any of SEASONS keeps to that one.
export const START = 'auto'
// Where the browser keeps what they picked.
export const KEY = 'rewind-season'

// Guessed: Auto goes by the month alone. March to May is spring, June to August summer, September to November fall, and
// December to February winter. Real blossom and real colour last a few weeks each, and we have no sourced dates for campus.
// month is 0 for January.
export const seasonOf = month => SEASONS[Math.floor(((((Math.floor(month) + 10) % 12) + 12) % 12) / 3)]
// minutes is game.clock.t: minutes on a Vancouver clock, counted from 1970.
export const monthOf = minutes => new Date(Math.floor(minutes / 1440) * 864e5).getUTCMonth()

// What the switch means: { name, auto }, which is game.season.
export const pick = (choice, month) =>
  SEASONS.includes(choice) ? { name: choice, auto: false } : { name: seasonOf(month), auto: true }
// The list in Settings.
export const choices = month => [['auto', `Auto (${NAMES[seasonOf(month)]})`], ...SEASONS.map(s => [s, NAMES[s]])]

// The four kinds of tree in the campus file, as treeKind() in scripts/build-campus.mjs sorts UBC's survey. The file keeps
// the kind and not the species. SMALL is the small ornamental trees: cherries and plums (Prunus), and also dogwood, magnolia,
// crab apple, hawthorn, Japanese maple and more. So the game can't tell which trees are cherries.
export const LEAFY = 0,
  SMALL = 1,
  CONIFER = 2,
  NARROW = 3

// Guessed: 6 in 10 of the small ornamental trees flower in spring, and 7 in 10 of those are pink, the rest white.
export const BLOSSOM = 0.6
const PINK = 0.7
// Guessed: about 1 leafy tree in 8 is still green in fall.
export const LATE = 0.12

// A colour with FLAT added is not a tint over green leaves. trees.js turns those leaves grey and gives them the colour
// itself. Green can't be tinted pink, so blossom and fall colour go this way. A plain tint never reaches 2.5.
export const FLAT = 3
export const isFlat = c => c[0] > 2.5
const flat = (out, r, g, b) => {
  out[0] = FLAT + r
  out[1] = FLAT + g
  out[2] = FLAT + b
  return out
}
const green = (out, a, b) => {
  out[0] = 0.82 + a * 0.32
  out[1] = 0.85 + b * 0.26
  out[2] = 0.8 + a * 0.2
  return out
}
export const blossoms = (kind, a) => kind === SMALL && a < BLOSSOM
export const turns = (kind, a) => kind !== CONIFER && a >= LATE

// Guessed: in winter every leafy tree is bare. trees.js then draws a few thin twigs in place of its leaves, in this colour: red,
// green and blue, linear.
export const isBare = (season, kind) => season === 'winter' && kind !== CONIFER
export const TWIG = [0.115, 0.098, 0.087]

// The colour of one tree. a and b are from 0 to 1 and always the same for the same tree. Writes into out and returns it,
// so nothing is made each time. Conifers are green all year. Summer is what the game drew before there were seasons.
export function tintOf(season, kind, a, b, out = [0, 0, 0]) {
  if (kind === CONIFER) return green(out, a, b)
  if (season === 'spring') {
    if (!blossoms(kind, a)) return green(out, a, b)
    return b < PINK ? flat(out, 1, 0.5 + b * 0.2, 0.62 + b * 0.16) : flat(out, 1, 0.86, 0.88)
  }
  if (season === 'fall') {
    if (!turns(kind, a)) return green(out, a, b)
    // Guessed: the narrow kind (birch, poplar, ginkgo and others) goes yellow, the rest anything from yellow to red.
    const k = kind === NARROW ? b * 0.3 : b
    if (k < 0.35) return flat(out, 0.95, 0.56 + k * 0.3, 0.06)
    if (k < 0.7) return flat(out, 0.9, 0.42 - k * 0.2, 0.04)
    if (k < 0.88) return flat(out, 0.62, 0.09, 0.05)
    return flat(out, 0.42, 0.2, 0.07)
  }
  // Bare trees have the colour of their twigs already, and are only a little lighter or darker than each other.
  if (isBare(season, kind)) return out.fill(0.85 + b * 0.3)
  // Summer: mostly green, with the odd tree turning early.
  if (a > 0.9) {
    out[0] = 1.5 + b * 0.5
    out[1] = 0.92 + b * 0.2
    out[2] = 0.5
    return out
  }
  return green(out, a, b)
}

// What drifts down: petals in spring, leaves in fall, nothing the rest of the year.
export const SPECK = { spring: [1, 0.62, 0.72], fall: [0.8, 0.36, 0.05] }
export const MOST = 300
// How many specks. trees is the trees line of a graphics level: see LEVELS and levelOf() in graphics-logic.js. Phones and
// Low draw full trees less far, and get fewer specks by the same measure.
export const drift = (season, trees) => (SPECK[season] ? Math.min(MOST, Math.round((trees?.reach ?? 0) * 4)) : 0)

// Specks only fall near a tree that is in flower or has turned. This sorts those trees into squares of SQUARE metres.
// trees is the campus list of [x, z, height, kind], and seedOf(i) the first number tintOf gets for tree i.
export const SQUARE = 32
const key = (x, z) => (Math.floor(x / SQUARE) + 512) * 1024 + Math.floor(z / SQUARE) + 512
export function shedMap(trees, seedOf) {
  const spring = new Set(),
    fall = new Set()
  trees.forEach(([x, z, , kind], i) => {
    const a = seedOf(i)
    if (blossoms(kind, a)) spring.add(key(x, z))
    if (turns(kind, a)) fall.add(key(x, z))
  })
  return { spring, fall }
}
// True if a tree that sheds is in your square or one beside it.
export function nearShed(squares, x, z) {
  if (!squares) return false
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) if (squares.has(key(x + i * SQUARE, z + j * SQUARE))) return true
  return false
}
