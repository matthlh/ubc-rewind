import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { LEVELS, levelOf } from '../public/walk/engine/graphics-logic.js'
import { seeded } from '../public/walk/engine/maths.js'
import {
  BLOSSOM,
  blossoms,
  choices,
  CONIFER,
  drift,
  FLAT,
  isBare,
  isFlat,
  LATE,
  LEAFY,
  monthOf,
  MOST,
  NAMES,
  NARROW,
  nearShed,
  pick,
  seasonOf,
  SEASONS,
  shedMap,
  SMALL,
  SPECK,
  SQUARE,
  START,
  tintOf,
  turns,
  TWIG,
} from '../public/walk/ground/seasons-logic.js'
import makeSeasons from '../public/walk/ground/seasons.js'
import { seedOf, treeLook } from '../public/walk/ground/trees.js'

const KINDS = [LEAFY, SMALL, CONIFER, NARROW]
// The same spread of trees for every test: a and b as trees.js makes them.
const trees = n => Array.from({ length: n }, (_, i) => [seeded(i + 11), seeded(i * 3 + 5)])
const read = file => readFileSync(new URL(`../public/walk/${file}`, import.meta.url), 'utf8')

test('Auto goes by the month: three months to a season, and December to February is winter', () => {
  const got = Array.from({ length: 12 }, (_, m) => seasonOf(m))
  assert.deepEqual(got, [
    ...['winter', 'winter', 'spring', 'spring', 'spring', 'summer'],
    ...['summer', 'summer', 'fall', 'fall', 'fall', 'winter'],
  ])
  for (const m of [-1, 12, 3.7]) assert.ok(SEASONS.includes(seasonOf(m)), `month ${m}`)
})

test("the month comes off the game's Vancouver clock", () => {
  const minutes = (y, m, d, h = 0) => Date.UTC(y, m, d, h) / 6e4
  assert.equal(monthOf(minutes(2027, 0, 5, 9)), 0)
  assert.equal(monthOf(minutes(2027, 2, 31, 23)), 2)
  assert.equal(monthOf(minutes(2027, 3, 1, 0)), 3)
  assert.equal(seasonOf(monthOf(minutes(2026, 11, 28, 12))), 'winter')
  assert.equal(seasonOf(monthOf(minutes(2027, 9, 15, 12))), 'fall')
})

test('the switch: Auto follows the date, and a picked season stays whatever the date', () => {
  assert.deepEqual(pick('auto', 3), { name: 'spring', auto: true })
  assert.deepEqual(pick('auto', 9), { name: 'fall', auto: true })
  for (const s of SEASONS)
    for (let m = 0; m < 12; m++) assert.deepEqual(pick(s, m), { name: s, auto: false }, `${s} in month ${m}`)
  // Something this browser saved long ago, or nothing at all, is Auto.
  for (const odd of [undefined, null, '', 'monsoon', 7]) assert.deepEqual(pick(odd, 6), { name: 'summer', auto: true })
  assert.ok(START === 'auto' || SEASONS.includes(START))
})

test('the list in Settings is Auto, then the four seasons, and Auto says which season it is now', () => {
  const list = choices(9)
  assert.deepEqual(
    list.map(([value]) => value),
    ['auto', 'spring', 'summer', 'fall', 'winter'],
  )
  assert.equal(list[0][1], 'Auto (Fall)')
  assert.equal(choices(0)[0][1], 'Auto (Winter)')
  assert.deepEqual(
    list.slice(1).map(([, name]) => name),
    SEASONS.map(s => NAMES[s]),
  )
})

test('conifers never turn: the same green in every season, and never dyed', () => {
  for (const [a, b] of trees(2000)) {
    const summer = tintOf('summer', CONIFER, a, b)
    assert.ok(!isFlat(summer))
    assert.ok(summer[1] >= summer[0] - 0.4 && summer[1] > 0.8, 'green')
    for (const s of SEASONS) assert.deepEqual(tintOf(s, CONIFER, a, b), summer, `${s} ${a} ${b}`)
    assert.ok(!blossoms(CONIFER, a) && !turns(CONIFER, a))
  }
})

test('summer is what the game drew before there were seasons', () => {
  const before = (kind, a, b) =>
    kind !== 2 && a > 0.9 ? [1.5 + b * 0.5, 0.92 + b * 0.2, 0.5] : [0.82 + a * 0.32, 0.85 + b * 0.26, 0.8 + a * 0.2]
  for (const kind of KINDS)
    for (const [a, b] of trees(500)) assert.deepEqual(tintOf('summer', kind, a, b), before(kind, a, b))
})

test('in spring only small ornamental trees flower, about the share BLOSSOM says, pink or white', () => {
  const all = trees(4000)
  for (const kind of [LEAFY, NARROW]) for (const [a, b] of all) assert.ok(!isFlat(tintOf('spring', kind, a, b)))
  const flowering = all.map(([a, b]) => tintOf('spring', SMALL, a, b)).filter(isFlat)
  assert.ok(Math.abs(flowering.length / all.length - BLOSSOM) < 0.05, `${flowering.length} of ${all.length}`)
  for (const c of flowering) {
    const [r, g, b] = c.map(v => v - FLAT)
    assert.ok(r > 0.9 && g >= 0.45 && b > g && b < r, `pink or white: ${r} ${g} ${b}`)
  }
  assert.ok(flowering.some(c => c[1] - FLAT > 0.8) && flowering.some(c => c[1] - FLAT < 0.7), 'both pink and white')
})

test('in fall most leafy trees turn yellow, orange, red or brown, and a few stay green', () => {
  const all = trees(4000)
  for (const kind of [LEAFY, SMALL, NARROW]) {
    const turned = all.map(([a, b]) => tintOf('fall', kind, a, b)).filter(isFlat)
    assert.ok(Math.abs(turned.length / all.length - (1 - LATE)) < 0.05, `kind ${kind}: ${turned.length}`)
    for (const c of turned) {
      const [r, g, b] = c.map(v => v - FLAT)
      assert.ok(r > g && g > b && b >= 0 && r <= 1, `warm: ${r} ${g} ${b}`)
    }
  }
  // The narrow kind only goes yellow.
  for (const [a, b] of all) {
    const c = tintOf('fall', NARROW, a, b)
    if (isFlat(c)) assert.ok(c[1] - FLAT > 0.5, `yellow: ${c}`)
  }
})

test('in winter leafy trees are bare, a cool grey-brown, and conifers are not', () => {
  for (const season of SEASONS)
    for (const kind of KINDS)
      assert.equal(isBare(season, kind), season === 'winter' && kind !== CONIFER, `${season} ${kind}`)
  // The twigs are drawn in their own colour, so a tree is only a shade lighter or darker, and near and far ones match.
  const [r, g, b] = TWIG
  assert.ok(r > g && g > b && r - b < 0.08 && r < 0.35, `grey more than brown: ${TWIG}`)
  for (const kind of [LEAFY, SMALL, NARROW])
    for (const [a, b] of trees(500)) {
      const c = tintOf('winter', kind, a, b)
      assert.ok(!isFlat(c) && c[0] === c[1] && c[1] === c[2] && c[0] > 0.8 && c[0] < 1.2, `${c}`)
    }
})

test('a dyed colour can never be taken for a tint, or a tint for a dyed colour', () => {
  for (const s of SEASONS)
    for (const kind of KINDS)
      for (const [a, b] of trees(300)) {
        const c = tintOf(s, kind, a, b)
        for (const v of c) assert.ok(Number.isFinite(v) && v >= 0)
        if (isFlat(c)) for (const v of c) assert.ok(v >= FLAT && v <= FLAT + 1, `${s} ${kind}: ${c}`)
        else assert.ok(c[0] < 2.1, `${s} ${kind}: ${c}`)
      }
})

test('tintOf writes into the list it is given, so painting thousands of trees makes nothing new', () => {
  const out = [0, 0, 0]
  for (const s of SEASONS) for (const kind of KINDS) assert.equal(tintOf(s, kind, 0.3, 0.4, out), out)
})

test('petals and leaves: none in summer or winter, fewer on Low and on phones, never more than MOST', () => {
  for (const phone of [false, true]) {
    const n = Object.keys(LEVELS).map(id => drift('spring', levelOf(id, phone).trees))
    assert.ok(n[0] > 0 && n[0] <= n[1] && n[1] <= n[2] && n[2] <= MOST, `${phone}: ${n}`)
    for (const id in LEVELS) {
      const level = levelOf(id, phone).trees
      assert.equal(drift('summer', level), 0)
      assert.equal(drift('winter', level), 0)
      assert.equal(drift('fall', level), drift('spring', level))
      if (phone) assert.ok(drift('fall', level) < drift('fall', levelOf(id, false).trees), id)
    }
  }
  assert.ok(drift('spring', LEVELS.low.trees) < drift('spring', LEVELS.high.trees))
  assert.equal(drift('spring', null), 0)
  assert.deepEqual(Object.keys(SPECK), ['spring', 'fall'])
})

test('petals and leaves only fall near a tree that sheds them', () => {
  // A cherry that flowers, a conifer, and a big leafy tree far away. The seeds are picked so each does what it says.
  const list = [
      [10, 10, 5, SMALL],
      [500, 500, 20, CONIFER],
      [-900, 300, 12, LEAFY],
    ],
    seedOf = i => [0.2, 0.5, 0.5][i],
    { spring, fall } = shedMap(list, seedOf)
  assert.ok(nearShed(spring, 12, 14))
  assert.ok(nearShed(spring, 10 + SQUARE, 10), 'one square over')
  assert.ok(!nearShed(spring, 10 + SQUARE * 3, 10))
  assert.ok(!nearShed(spring, 500, 500), 'no petals from a conifer')
  assert.ok(!nearShed(fall, 500, 500), 'no leaves from a conifer')
  assert.ok(!nearShed(spring, -900, 300), 'a big leafy tree is not in flower')
  assert.ok(nearShed(fall, -900, 300) && nearShed(fall, 10, 10))
  assert.ok(!nearShed(undefined, 10, 10), 'summer and winter have no list')
  // A small tree that is not one of the ones in flower.
  assert.ok(!nearShed(shedMap([[10, 10, 5, SMALL]], () => 0.9).spring, 10, 10))
})

test('trees.js and the game agree on the kinds, and the season is in the list of features', () => {
  const build = readFileSync(new URL('../scripts/build-campus.mjs', import.meta.url), 'utf8')
  assert.match(build, /Thuja\|Pseudotsuga\|Pinus[^]*?return 2/, 'conifers are kind 2')
  assert.match(build, /Prunus[^]*?return 1/, 'cherries are in kind 1')
  const trees = read('ground/trees.js')
  assert.match(trees, /tintOf\(treeLook\.season, t\.kind, seedOf\(t\.i\)/)
  // The shadow's material has no colours to read, so the dye must stay out of it.
  assert.match(trees, /\$\{lit \? DYE : ''\}/)
  const mods = read('mods.js')
  assert.match(mods, /import seasons from '\.\/ground\/seasons\.js'/)
  assert.match(mods, /\n {2}seasons,\n/)
})

// The real feature, with a made-up game round it and nothing drawn.
function play({ saved, month = 0, trees = [], level = LEVELS.medium.trees } = {}) {
  const kept = new Map(saved === undefined ? [] : [['rewind-season', saved]]),
    scene = new THREE.Scene(),
    game = {
      THREE,
      scene,
      camera: new THREE.PerspectiveCamera(60, 1.6, 0.1, 2000),
      renderer: { domElement: { height: 800 } },
      uniforms: { uTime: { value: 0 } },
      store: { get: (k, d) => kept.get(k) ?? d, set: (k, v) => kept.set(k, v) },
      settings: [],
      land: { trees },
      clock: { t: Date.UTC(2027, month, 15, 12) / 6e4 },
    }
  treeLook.season = 'summer'
  treeLook.detail = level
  const mod = makeSeasons(game)
  return { game, mod, kept, scene, setting: game.settings.find(s => s.name === 'Season') }
}

test('the switch in Settings: starts on Auto, changes the trees, and is remembered', () => {
  const { game, kept, setting } = play({ month: 0 })
  assert.equal(setting.on(), START)
  assert.deepEqual(game.season, { name: 'winter', auto: true })
  assert.equal(treeLook.season, 'winter')
  assert.deepEqual(
    setting.choices().map(([value]) => value),
    ['auto', ...SEASONS],
  )
  assert.equal(setting.choices()[0][1], 'Auto (Winter)')
  setting.set('spring')
  assert.deepEqual(game.season, { name: 'spring', auto: false })
  assert.equal(treeLook.season, 'spring')
  assert.equal(setting.on(), 'spring')
  assert.equal(kept.get('rewind-season'), 'spring')
  setting.set('auto')
  assert.deepEqual(game.season, { name: 'winter', auto: true })
  // Next visit: what was saved comes back, and rubbish is Auto.
  assert.deepEqual(play({ saved: 'fall', month: 5 }).game.season, { name: 'fall', auto: false })
  assert.deepEqual(play({ saved: 'monsoon', month: 5 }).game.season, { name: 'summer', auto: true })
  assert.equal(play({ saved: 'monsoon' }).setting.on(), 'auto')
})

test('changing the season repaints the trees once, and picking the same one again does nothing', () => {
  const { setting } = play({ month: 6 })
  let painted = 0
  treeLook.repaint = () => painted++
  setting.set('fall')
  setting.set('fall')
  assert.equal(painted, 1)
  setting.set('summer')
  assert.equal(painted, 2)
  treeLook.repaint = null
})

test('Auto moves on when the month turns while you play', () => {
  const { game, mod } = play({ month: 1 })
  assert.equal(game.season.name, 'winter')
  game.clock.t = Date.UTC(2027, 2, 1, 0, 5) / 6e4
  mod.update(0.6)
  assert.deepEqual(game.season, { name: 'spring', auto: true })
  assert.equal(treeLook.season, 'spring')
})

test('petals show by a tree in flower, fade in, and stay away far from it, indoors and in summer', () => {
  // The first tree whose seed says it flowers is a small ornamental one at 5, 5. The rest are conifers far away.
  const flowers = Array.from({ length: 40 }, (_, i) => i).find(i => blossoms(SMALL, seedOf(i)))
  const trees = Array.from({ length: flowers + 1 }, (_, i) => [
    i === flowers ? 5 : 900,
    5,
    6,
    i === flowers ? SMALL : CONIFER,
  ])
  const { game, mod, scene, setting } = play({ month: 3, trees })
  const specks = scene.children.find(c => c.isPoints)
  assert.ok(specks && !specks.visible)
  assert.ok(specks.geometry.attributes.position.count <= MOST)
  mod.update(0.6)
  assert.equal(specks.geometry.drawRange.count, drift('spring', LEVELS.medium.trees))
  for (let i = 0; i < 120; i++) mod.update(1 / 60)
  assert.ok(specks.visible && specks.material.uniforms.uShow.value === 1)
  // Walk far from it, and they go.
  game.camera.position.set(600, 2, -700)
  for (let i = 0; i < 200; i++) mod.update(1 / 60)
  assert.ok(!specks.visible)
  // Back by the tree, but inside a building.
  game.camera.position.set(5, 2, 5)
  game.indoors = () => ({ id: 1 })
  for (let i = 0; i < 200; i++) mod.update(1 / 60)
  assert.ok(!specks.visible)
  game.indoors = () => null
  for (let i = 0; i < 200; i++) mod.update(1 / 60)
  assert.ok(specks.visible)
  setting.set('summer')
  for (let i = 0; i < 200; i++) mod.update(1 / 60)
  assert.ok(!specks.visible)
  assert.equal(specks.geometry.drawRange.count, 0)
  assert.equal(scene.children.length, 1, 'one cloud, however often the season changes')
})

test('the dye sits where three.js has a colour to read, and stays out of shadows', () => {
  const lit = THREE.ShaderLib.standard.fragmentShader,
    shadow = THREE.ShaderLib.depth.fragmentShader
  assert.ok(lit.includes('#include <color_pars_fragment>'))
  assert.ok(lit.indexOf('#include <map_fragment>') < lit.indexOf('#include <color_fragment>'))
  assert.ok(lit.indexOf('#include <map_fragment>') > lit.indexOf('#include <color_pars_fragment>'))
  assert.ok(
    !shadow.includes('#include <color_pars_fragment>'),
    'a shadow has no vColor, so DYE there would not compile',
  )
  assert.match(THREE.ShaderChunk.color_pars_fragment, /varying vec[34] vColor/)
  assert.match(THREE.ShaderChunk.color_fragment, /diffuseColor(\.rgb)? \*= vColor/)
})
