import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Far, ROWS } from '../public/walk/crowd/crowd-far.js'
import { BONES, FACE, style } from '../public/walk/people/limbs-shape.js'
import { makePerson } from '../public/walk/people/people.js'
import { design, FACULTIES, PLACES, PRINT_SLOTS, writePrints } from '../public/walk/people/prints.js'
import { student } from '../public/walk/crowd/students.js'

const crowd = Array.from({ length: ROWS }, (_, i) => student(i)),
  skins = p => p.children.filter(m => m.isSkinnedMesh && m.visible)
// WCAG's measure of how far apart two colours are.
const light = c => {
  const { r, g, b } = new THREE.Color(c)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const apart = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05)

test('about three in ten students wear UBC, wherever you look in the crowd, and mostly just one thing', () => {
  const wears = crowd.map(s => Boolean(s.prints || s.scarf)),
    share = list => list.filter(Boolean).length / list.length
  assert.ok(share(wears) > 0.22 && share(wears) < 0.36, `${share(wears)}`)
  for (let i = 0; i + 16 <= ROWS; i += 8) {
    const here = share(wears.slice(i, i + 16))
    assert.ok(here >= 0.18 && here <= 0.45, `from ${i}: ${here}`)
  }
  // More of them than one crowd has, for what only a few wear.
  const many = Array.from({ length: 1000 }, (_, i) => student(i)).filter(s => s.prints),
    things = s => Object.keys(s.prints).length + (s.scarf ? 1 : 0),
    big = many.filter(s => s.prints.front)
  assert.ok(share(many.map(s => things(s) <= 2)) > 0.8)
  assert.ok(share(big.map(s => Boolean(s.prints.back))) < 0.6, 'most have nothing on the back')
  assert.ok(new Set(big.map(s => s.prints.front.design)).size > 7)
  assert.deepEqual([...new Set(big.map(s => s.top))].sort(), ['crew', 'hoodie', 'jacket', 'tee'])
  for (const place of PLACES)
    assert.ok(
      many.some(s => s.prints[place]),
      place,
    )
})

test('the same student always has the same look, on the same body as before', () => {
  for (let i = 0; i < ROWS; i++) assert.deepEqual(student(i), crowd[i])
  assert.ok(new Set(crowd.map(s => s.hair)).size > 5 && new Set(crowd.map(s => s.colors.skin)).size > 4)
})

test('letters stand out from the cloth they are on, and every design exists', () => {
  const on = { front: 'top', back: 'top', bag: 'bag', leg: 'legs' }
  for (const [i, s] of crowd.entries())
    for (const [place, p] of Object.entries(s.prints ?? {})) {
      assert.ok(design(p.design), `${i} ${place} ${p.design}`)
      const cloth =
        s.colors[place === 'sleeve' ? (s.arms ?? 'top') : place === 'hat' && s.gear ? 'cap' : (on[place] ?? place)]
      assert.ok(apart(cloth, p.ink) > 3, `${i} ${place}: ${cloth.toString(16)} ${p.ink.toString(16)}`)
    }
  for (const id in FACULTIES) assert.ok(design(id), id)
  assert.equal(design('crest'), 0)
})

test('players keep their looks: nothing is printed on them unless they put it on', () => {
  for (const look of [0, 7, 1234]) {
    assert.equal(style(look).prints, undefined)
    const p = makePerson(look),
      [body] = skins(p),
      prints = body.skeleton.boneMatrices.slice((FACE - PRINT_SLOTS) * 4, FACE * 4)
    assert.equal(prints.length, PRINT_SLOTS * 4)
    assert.ok(prints.every(v => v === 0))
    p.userData.dress('+ubc-hoodie')
    const worn = body.skeleton.boneMatrices.includes(design('block'))
    assert.ok(worn)
  }
})

test('prints fit in the spare room of the bone texture', () => {
  const { boneTexture } = skins(makePerson(student(0)))[0].skeleton,
    prints = FACE - PRINT_SLOTS // the bones and the colours come first, and the face right after
  assert.ok(prints > BONES.length * 4 && boneTexture.image.width * boneTexture.image.height >= FACE + 3)
  const into = new Float32Array(PRINT_SLOTS * 4 + 8).fill(9)
  writePrints(into, 4, { back: { design: 'arc', ink: 0xffffff, edge: 0 }, bag: { design: 'plain', ink: 0xffffff } })
  assert.deepEqual([...into.slice(0, 5), ...into.slice(-4)], [9, 9, 9, 9, 0, 9, 9, 9, 9])
  assert.equal(into[4 + 12], design('arc'))
  assert.deepEqual([into[4 + 12 + 11], into[4 + 36 + 11]], [1, 0]) // one has an outline, the other does not
})

test('a student costs no more to draw than anyone else', () => {
  const corners = p => skins(p).reduce((n, m) => n + m.geometry.attributes.position.count, 0),
    most = Math.max(...Array.from({ length: 40 }, (_, i) => corners(makePerson(i))))
  for (let i = 0; i < ROWS; i++) {
    const p = makePerson(student(i))
    assert.equal(skins(p).length, 2)
    assert.equal(skins(p)[0].material, skins(makePerson(3))[0].material)
    assert.ok(corners(p) < most * 1.25, `${i}`)
    p.userData.plain(true)
    assert.equal(skins(p).length, 1)
  }
})

test('from far away they have the same colours and words on', () => {
  const far = new Far({ scene: new THREE.Scene(), uniforms: { uTime: { value: 0 } }, most: 4, shadows: false }),
    wide = far.map.image.width,
    near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6)
  for (let i = 0; i < ROWS; i++) {
    const body = makePerson(crowd[i])
    far.dress(i, body)
    const row = far.colours.slice(i * wide * 4, (i + 1) * wide * 4)
    assert.ok(near([...new THREE.Color(crowd[i].colors.top)], [...row]), `${i} top`)
    assert.ok(near([...new THREE.Color(crowd[i].colors.skin)], [...row.slice(4)]), `${i} skin`)
    const prints = new Float32Array(PRINT_SLOTS * 4)
    writePrints(prints, 0, crowd[i].prints)
    assert.deepEqual(row.slice(-PRINT_SLOTS * 4), prints)
  }
})
