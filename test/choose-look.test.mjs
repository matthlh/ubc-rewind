// Choosing your character. A look is a number, as it always was, and maybe a few parts you chose yourself. What is chosen
// goes to everyone else, so it is checked as strictly as the number is.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { student } from '../public/walk/crowd/students.js'
import { fair } from '../public/walk/online/fair.js'
import { avatar } from '../public/walk/people/avatar.js'
import { style } from '../public/walk/people/limbs-shape.js'
import {
  choose,
  cleanChosen,
  join,
  PARTS,
  savedLook,
  saveLook,
  split,
  told,
  worn,
} from '../public/walk/people/look-logic.js'
import { makePerson } from '../public/walk/people/person.js'
import { serve, until, wait } from './helpers/server.mjs'

const part = id => PARTS.find(p => p.id === id),
  at = (id, value) => part(id).values.findIndex(v => v[0] === value),
  pick = (look, id, value) => {
    assert.ok(at(id, value) >= 0, `${id} ${value}`)
    return choose(look, id, at(id, value))
  }
const print = (of, n) => {
  const h = createHash('sha256')
  for (let i = 0; i < n; i++) h.update(JSON.stringify(of(i)))
  return h.digest('hex')
}

test('nobody in the crowd changed, and neither did anyone with only a number', () => {
  // Taken from the game before looks could be chosen: main as it was on 2026-12-29, with the faces that move.
  assert.equal(print(style, 5000), 'f56d3a7d60d06d9affca41de877f5f604ae361f187ff68c23d18f7fe8cbab987')
  assert.equal(print(student, 5000), 'fad2bf8d85eb74369a343bcb1bd9eb6bc3b8704527081bd07c3c4aeaf23f0ddb')
})

test('what you choose replaces that part, and the rest of you stays', () => {
  const { colors, ...plain } = style(12345)
  assert.equal(plain.hair, 'bun')
  const { colors: dyed, ...rest } = style(pick(12345, 'hairColour', 0x6b4526))
  assert.deepEqual(rest, plain)
  assert.deepEqual(dyed, { ...colors, hair: 0x6b4526 })
  for (const p of PARTS)
    p.values.forEach(([value], i) => {
      for (const look of [3, 12345, 99998]) {
        const now = style(choose(look, p.id, i)),
          was = style(look)
        if (!(p.id === 'bottom' && now.top === 'coat')) assert.equal(p.of(now), value, `${p.id} ${value}`)
        assert.deepEqual([now.seed, now.bag, now.colors.shoe], [was.seed, was.bag, was.colors.shoe])
      }
    })
})

test('choosing again replaces the choice, and choices add up', () => {
  const a = pick(pick(7, 'skin', 0x573522), 'body', true),
    b = pick(a, 'skin', 0xd9a585)
  assert.equal(style(b).colors.skin, 0xd9a585)
  assert.equal(style(b).slight, true)
  assert.equal(pick(pick(7, 'body', true), 'skin', 0x573522), a, 'the order does not matter')
  assert.equal(choose(7, 'skin', 99), 7)
  assert.equal(choose(7, 'constructor', 0), 7)
})

test('parts that go together stay together', () => {
  for (let look = 0; look < 400; look++) {
    const coat = style(pick(look, 'top', 'coat'))
    assert.ok(['trousers', 'slim'].includes(coat.bottom), 'nothing bare under a coat')
    assert.equal(style(pick(pick(look, 'top', 'coat'), 'bottom', 'skirt')).bottom, 'trousers')
    // A hat the number rolled would hide the hair you asked for.
    assert.equal(style(pick(look, 'hair', 'curls')).hat, '')
    const shorts = style(pick(pick(look, 'bottom', 'shorts'), 'skin', 0x573522))
    assert.equal(shorts.colors.shin, 0x573522)
  }
})

test('the row shows what you have, chosen or not', () => {
  for (let look = 0; look < 300; look++)
    for (const p of PARTS) assert.ok(p.values[worn(p.id, style(look))], `${look} ${p.id}`)
  assert.equal(worn('hair', style(pick(5, 'hair', 'bob'))), at('hair', 'bob'))
  assert.equal(worn('legsColour', style(pick(5, 'legsColour', 0x5b5346))), at('legsColour', 0x5b5346))
})

test('bad choices are refused', () => {
  const good = split(pick(pick(7, 'skin', 0x573522), 'hair', 'bob')).chosen
  assert.equal(cleanChosen(good), good)
  for (const bad of [
    ...[undefined, null, 5, NaN, {}, [], [good], true, '', ' ', 'nonsense', '<b>', '__proto__', 's', '5', 's-1'],
    ...['s1.5', 's99', 's6', 'z1', 'S1', `${good} `, `${good}\n`, 's1'.repeat(500), 's001', 's٣'],
  ])
    assert.equal(cleanChosen(bad), '', String(bad).slice(0, 20))
  // A newer game may know more. What we know of it still counts, once, in our own order.
  assert.equal(cleanChosen('z1s2s3b1'), 'b1s2')
  assert.equal(join(7, 'nonsense'), 7)
  assert.equal(join(7, undefined), 7)
  assert.deepEqual(style('nonsense'), style(0))
  assert.deepEqual(style('5s99'), style(5))
})

test('a look comes apart for sending and back together', () => {
  const look = pick(12345, 'skin', 0x573522),
    { look: number, chosen } = split(look)
  assert.equal(number, 12345)
  assert.equal(join(number, chosen), look)
  assert.deepEqual(told(12345), { look: 12345 }, 'the old message, exactly')
  assert.deepEqual(told(look), { look: 12345, chosen })
})

test('it is kept so that an older game still finds its number', () => {
  const kept = {},
    store = { get: (k, or) => kept[k] ?? or, set: (k, v) => (kept[k] = v) }
  assert.equal(savedLook(store), null)
  kept['rewind-look'] = 321
  assert.equal(savedLook(store), 321)
  const look = pick(321, 'top', 'tee')
  saveLook(store, look)
  assert.equal(kept['rewind-look'], 321)
  assert.equal(savedLook(store), look)
  saveLook(store, 55)
  assert.equal(savedLook(store), 55)
  kept['rewind-chosen'] = { bad: 1 }
  assert.equal(savedLook(store), 55)
})

test('a body and a small picture take both kinds of look', () => {
  const look = pick(pick(12345, 'hair', 'crop'), 'body', false),
    p = makePerson(look)
  assert.equal(p.userData.style.hair, 'crop')
  assert.equal(p.userData.style.slight, false)
  p.userData.become(12345)
  assert.deepEqual(p.userData.style, style(12345))
  p.userData.become(look)
  assert.equal(p.userData.style.hair, 'crop')
  assert.notEqual(avatar(look), avatar(12345))
})

test('a friend’s browser is held to the same rules', () => {
  const hear = fair(9),
    ask = m => hear(JSON.stringify(m))
  assert.equal(ask({ t: 'who', id: 1, look: 7, chosen: 's2' }).chosen, 's2')
  assert.ok(!('chosen' in ask({ t: 'who', id: 1, look: 7, chosen: '<script>' })))
  assert.deepEqual(ask({ t: 'look', id: 1, look: 7, chosen: 's2' }), { t: 'look', id: 1, look: 7, chosen: 's2' })
  for (const chosen of ['s99', 5, null, { s: 2 }, 's2'.repeat(400)])
    assert.deepEqual(ask({ t: 'look', id: 1, look: 7, chosen }), { t: 'look', id: 1, look: 7 })
  assert.equal(ask({ t: 'look', id: 1, look: -1, chosen: 's2' }), null)
})

test('others hear what you chose, and the server refuses what nobody could choose', async t => {
  const { player } = await serve(t),
    a = await player({ look: 7, chosen: 's2' }),
    b = await player({ look: 8, chosen: 'h99' }),
    looks = () => b.got.filter(m => m.t === 'look').map(({ look, chosen }) => [look, chosen])
  await until(() => b.got.some(m => m.t === 'who') && a.got.some(m => m.t === 'who'), 'each other')
  const seen = (p, look) => p.got.find(m => m.t === 'who' && m.look === look)
  assert.equal(seen(b, 7).chosen, 's2')
  assert.ok(!('chosen' in seen(a, 8)))
  const say = async m => {
    a.send({ t: 'look', ...m })
    await wait(340)
  }
  await say({ look: 7, chosen: 's2' }) // nothing new
  await say({ look: 7, chosen: 's3b1' }) // only the choices changed
  await say({ look: 7, chosen: { s: 1 } }) // refused, so back to the number
  await say({ look: 9 }) // from an older game
  await until(() => looks().length >= 3, 'the looks')
  assert.deepEqual(looks(), [
    [7, 'b1s3'],
    [7, undefined],
    [9, undefined],
  ])
})
