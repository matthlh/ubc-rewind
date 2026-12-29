import assert from 'node:assert/strict'
import test from 'node:test'
import { ACHIEVEMENTS } from '../public/walk/play/achievements-data.js'
import { Walls } from '../public/walk/buildings/campus.js'
import { HAT_SHAPES, HOOD_SHAPES, OUTFIT_SHAPES } from '../public/walk/people/costumes-shape.js'
import {
  cleanWear,
  COSTUMES,
  dressed,
  endsTry,
  HATS,
  OUTFITS,
  readWear,
  wearOf,
} from '../public/walk/people/costumes.js'
import { LANDMARKS } from '../public/walk/art/landmarks-data.js'
import { BONES, FACE, style } from '../public/walk/people/limbs-shape.js'
import { makePerson } from '../public/walk/people/people.js'
import { clear } from '../public/walk/play/spots.js'
import { projector } from '../public/walk/engine/maths.js'
import { buildings, land, read } from './helpers/campus.mjs'
import { serve, until, wait } from './helpers/server.mjs'

const skins = body => {
  const list = []
  body.traverse(o => o.isSkinnedMesh && o.visible && list.push(o))
  return list
}
const corners = list => list.reduce((n, m) => n + (m.geometry.index ?? m.geometry.attributes.position).count, 0)

test('every costume has a shape and exactly one way to get it', () => {
  assert.equal(HATS.length, 10)
  assert.equal(OUTFITS.length, 7)
  assert.equal(new Set(COSTUMES.map(c => c.id)).size, COSTUMES.length)
  for (const c of HATS) assert.equal(typeof HAT_SHAPES[c.id], 'function', c.id)
  for (const c of OUTFITS) {
    assert.equal(typeof OUTFIT_SHAPES[c.id], 'function', c.id)
    assert.equal(typeof HOOD_SHAPES[c.id] === 'function', Boolean(c.hood), c.id)
  }
  for (const c of COSTUMES) {
    const given = ACHIEVEMENTS.filter(a => a.gives === c.id && !a.retired).length
    assert.equal(given + Boolean(c.free) + Boolean(c.at), 1, c.id)
    assert.equal(Boolean(c.at), Boolean(c.area), c.id)
  }
})

test('only real costumes are accepted as wear', () => {
  for (const ok of ['toque+', '+goose', 'hard-hat+lab-coat']) assert.equal(cleanWear(ok), ok)
  const bad = [
    undefined,
    null,
    7,
    {},
    ['toque+'],
    '',
    '+',
    'toque',
    'crown+',
    '+toque',
    'goose+',
    'toque+goose+',
    'toque+nope',
    '__proto__+',
    '+constructor',
    `toque+${'x'.repeat(400)}`,
  ]
  for (const v of bad) assert.equal(cleanWear(v), '', JSON.stringify(v))
  for (const h of [null, ...HATS])
    for (const o of [null, ...OUTFITS]) assert.deepEqual(readWear(wearOf(h, o)), { hat: h, outfit: o })
})

test('choosing a top or bottom ends trying an outfit on, and nothing else does', () => {
  const [hat] = HATS,
    [outfit] = OUTFITS
  for (const part of ['top', 'topColour', 'bottom', 'legsColour']) {
    assert.equal(endsTry(outfit, part), true, part)
    assert.equal(endsTry(hat, part), false, `${part} shows under a hat`)
    assert.equal(endsTry(null, part), false)
  }
  for (const part of ['body', 'skin', 'hair', 'hairColour', undefined]) assert.equal(endsTry(outfit, part), false)
})

test('a costume adds nothing to draw, and comes off again', () => {
  for (const look of [3, 8]) {
    const plain = makePerson(look),
      before = skins(plain).map(m => m.geometry),
      most = corners(skins(plain))
    for (const c of COSTUMES) {
      const wear = HATS.includes(c) ? wearOf(c) : wearOf(null, c),
        body = makePerson(look, false, wear)
      assert.equal(skins(body).length, 2, c.id)
      const full = corners(skins(body))
      assert.ok(full < most * 1.6, `${c.id} has ${(full / most).toFixed(2)} times the corners`)
      for (const m of skins(body))
        assert.ok(
          m.geometry.attributes.position.array.every(v => Number.isFinite(v)),
          c.id,
        )
      body.userData.plain(true)
      assert.equal(skins(body).length, 1, c.id)
      assert.ok(corners(skins(body)) < full * 0.4, c.id)
      // The same body can change while it is walking around.
      plain.userData.dress(wear)
      assert.equal(skins(plain).length, 2)
    }
    plain.userData.dress('')
    assert.deepEqual(
      skins(plain).map(m => m.geometry),
      before,
    )
    plain.userData.dress('nonsense')
    assert.deepEqual(
      skins(plain).map(m => m.geometry),
      before,
    )
  }
})

test('changing clothes far away keeps the rough shape', () => {
  const body = makePerson(4)
  body.userData.plain(true)
  body.userData.dress('+raccoon')
  assert.equal(skins(body).length, 1)
  body.userData.plain(false)
  assert.equal(skins(body).length, 2)
})

test('your own looks come through under a hat', () => {
  const own = style(12),
    s = dressed(own, 'toque+')
  assert.equal(s.colors.skin, own.colors.skin)
  assert.equal(s.top, own.top)
  assert.equal(dressed(own, ''), own)
  assert.equal(dressed(own, 'toque+goose').gear, undefined)
})

test('a new look turns the same body into someone else, in the same costume', () => {
  for (const wear of ['', 'toque+goose']) {
    const body = makePerson(3, false, wear),
      joints = body.userData.bones
    for (const look of [8, 12, 3]) {
      const fresh = makePerson(look, false, wear)
      body.userData.become(look)
      assert.deepEqual(body.userData.style, style(look))
      assert.equal(joints.all.scale.y, style(look).tall)
      assert.deepEqual(
        skins(body).map(m => m.geometry),
        skins(fresh).map(m => m.geometry),
      )
      const [now, then] = [body, fresh].map(b => [
        ...skins(b)[0].skeleton.boneMatrices.slice(BONES.length * 16, FACE * 4),
      ])
      assert.deepEqual(now, then, 'the same colours')
      body.userData.walk(1.4, 0.016)
    }
  }
})

test('costumes stand on open ground, away from homes, sacred places and Indigenous works', () => {
  const world = read('ubcv.world'),
    spots = read('ubcv.spots'),
    ground = land(),
    all = buildings({ extras: read('ubcv.extras') }),
    walls = new Walls(all, ground.trees)
  const alone = [
    ...spots.leaveAloneAt.map(at => projector(world)(...at)),
    ...LANDMARKS.filter(l => l.nation).map(l => [l.x, l.z]),
  ]
  const quiet = all.filter(b => spots.leaveAlone.includes(b.id))
  for (const { id, at } of COSTUMES.filter(c => c.at)) {
    const [x, z] = at
    assert.ok(clear(x, z, 0.8, { buildings: all, walls }), `${id} is in the way of something`)
    assert.ok(ground.at(x, z) > 1.5, `${id} is in the sea`)
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      assert.ok(Math.abs(ground.at(x + a, z + b) - ground.at(x, z)) < 0.6, `${id} is on a slope`)
    for (const [a, b] of alone) assert.ok(Math.hypot(a - x, b - z) > 40, `${id} is too close to a place to leave alone`)
    for (const { box, name } of quiet)
      assert.ok(
        Math.hypot(Math.max(box[0] - x, 0, x - box[1]), Math.max(box[2] - z, 0, z - box[3])) > 40,
        `${id} is too close to ${name}`,
      )
  }
})

test('other players see what you wear, and when you change', async t => {
  const { player } = await serve(t),
    all = (p, type) => p.got.filter(m => m.t === type)
  const a = await player({ look: 5, wear: 'toque+goose' })
  await wait(50)
  const b = await player({ look: 6, wear: 'crown+<script>' })
  const seen = await b.heard('who')
  assert.equal(seen.wear, 'toque+goose')
  assert.equal('wear' in (await a.heard('who')), false)
  a.send({ t: 'wear', wear: 'hard-hat+' })
  assert.deepEqual(await b.heard('wear'), { t: 'wear', id: seen.id, wear: 'hard-hat+' })
  // Too soon after the last one, and then the same again: nobody hears either.
  a.send({ t: 'wear', wear: '+raccoon' })
  await wait(350)
  a.send({ t: 'wear', wear: 'hard-hat+' })
  await wait(100)
  assert.equal(all(b, 'wear').length, 1)
  // Anything that isn't a costume is their own clothes.
  a.send({ t: 'wear', wear: { hat: 'toque' } })
  await until(() => all(b, 'wear').length === 2)
  assert.equal(all(b, 'wear')[1].wear, '')
  assert.equal(all(a, 'wear').length, 0)
  const c = await player({ look: 7 })
  await until(() => all(c, 'who').length === 2)
  assert.ok(all(c, 'who').every(m => !('wear' in m)))
})

test('other players see your new look, and so does whoever comes later', async t => {
  const { player } = await serve(t)
  const a = await player({ look: 5, wear: 'toque+goose' })
  await wait(50)
  const b = await player({ look: 6 }),
    seen = await b.heard('who')
  a.send({ t: 'look', look: 777 })
  assert.deepEqual(await b.heard('look'), { t: 'look', id: seen.id, look: 777 })
  // Too soon after the last one, and then the same again: nobody hears either.
  a.send({ t: 'look', look: 778 })
  await wait(350)
  a.send({ t: 'look', look: 777 })
  await wait(100)
  assert.equal(b.got.filter(m => m.t === 'look').length, 1)
  assert.equal(a.got.filter(m => m.t === 'look').length, 0)
  const c = await player({ look: 7 })
  await until(() => c.got.filter(m => m.t === 'who').length === 2)
  const who = c.got.find(m => m.t === 'who' && m.id === seen.id)
  assert.equal(who.look, 777)
  assert.equal(who.wear, 'toque+goose')
  // Anything that isn't a look is the first one.
  a.send({ t: 'look', look: '<script>' })
  await until(() => b.got.filter(m => m.t === 'look').length === 2)
  assert.equal(b.got.filter(m => m.t === 'look')[1].look, 0)
})
