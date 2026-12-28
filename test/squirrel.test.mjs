import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LAWN, Squirrel, STARTLE, trunk } from '../public/walk/play/squirrel-logic.js'
import { JOG, WALK } from '../public/walk/people/pace.js'

const seeded = n => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646
const trees = [
    { x: LAWN.x + 13, z: LAWN.z - 8, h: 20 },
    { x: LAWN.x - 12, z: LAWN.z + 7, h: 20.7 },
  ],
  stone = (x, z, r) => Math.hypot(x - LAWN.x, z - LAWN.z) < r,
  open = (x, z) => !stone(x, z, 1.1) && trees.every(t => Math.hypot(x - t.x, z - t.z) > 0.4),
  grass = (x, z) => open(x, z) && Math.hypot(x - LAWN.x, z - LAWN.z) < 9
const make = seed => new Squirrel({ trees, grass, open, random: seeded(seed) })
const run = (s, secs, people, each) => {
  for (let t = 0; t < secs; t += 1 / 60) {
    s.step(1 / 60, typeof people === 'function' ? people(t) : people)
    each?.(t)
  }
}

test('left alone, it stays on the grass, keeps off the stone, and does a bit of everything', () => {
  for (let seed = 1; seed < 12; seed++) {
    const s = make(seed),
      seen = new Set()
    run(s, 120, [], () => {
      seen.add(s.mode)
      assert.ok(!stone(s.x, s.z, 0.8), 'went through the stone')
      assert.ok(Math.hypot(s.x - LAWN.x, s.z - LAWN.z) < 9.5)
      assert.equal(s.up, 0)
    })
    for (const m of ['stand', 'sit', 'eat', 'hop']) assert.ok(seen.has(m), `never ${m}`)
  }
})
test('it lets you walk right up to it, and pet it', () => {
  for (let seed = 1; seed < 12; seed++) {
    const s = make(seed),
      me = { x: s.x + 6, z: s.z, speed: WALK, yaw: 0 }
    let tame = false
    for (let i = 0; i < 1200 && !tame; i++) {
      const dx = s.x - me.x,
        dz = s.z - me.z,
        d = Math.hypot(dx, dz)
      me.speed = d > 1 ? WALK : 0
      me.x += ((dx / d) * me.speed) / 60
      me.z += ((dz / d) * me.speed) / 60
      s.step(1 / 60, [me])
      assert.ok(!['dash', 'up'].includes(s.mode), 'ran from somebody walking')
      tame = s.tame(me)
    }
    assert.ok(tame)
    s.pet({ ...me, yaw: 1 })
    let petted = false
    run(s, 4, [{ ...me, speed: 0 }], () => (petted ||= s.mode === 'pet'))
    assert.ok(petted)
    run(s, 2.5, [{ ...me, speed: 0 }])
    assert.notEqual(s.mode, 'pet')
    assert.ok(!s.tame(me), 'straight away again')
  }
})
test('a runner sends it up a tree, clear of the ground, and it comes back when it is quiet', () => {
  for (let seed = 1; seed < 12; seed++) {
    const s = make(seed),
      from = { x: s.x + STARTLE.near - 1, z: s.z, speed: JOG }
    run(s, 0.1, [from])
    assert.equal(s.mode, 'dash')
    run(s, 6, [{ ...from, speed: 0 }])
    assert.equal(s.mode, 'cling')
    assert.ok(s.up > 2)
    assert.ok(Math.abs(Math.hypot(s.x - s.tree.x, s.z - s.tree.z) - trunk(s.tree.h, s.up)) < 0.01, 'on the bark')
    run(s, 40, [])
    assert.equal(s.up, 0)
    assert.ok(Math.hypot(s.x - LAWN.x, s.z - LAWN.z) < 9.5, 'never came back')
  }
})
test('someone running past far away does not bother it, and a stopped game does nothing', () => {
  const s = make(3)
  run(s, 5, [{ x: s.x + 20, z: s.z, speed: JOG }], () => assert.equal(s.tree, null))
  const { x, z, mode } = s
  s.step(0, [])
  assert.deepEqual([s.x, s.z, s.mode], [x, z, mode])
})
test('when a friend kneels down to theirs, yours goes over to them, and is let go when they get up', () => {
  for (let seed = 1; seed < 12; seed++) {
    const s = make(seed),
      friend = { x: LAWN.x - 5, z: LAWN.z + 4, speed: 0, yaw: 1, petting: true }
    run(s, 2.6, [friend])
    assert.equal(s.mode, 'pet')
    assert.ok(Math.hypot(s.x - friend.x, s.z - friend.z) < 1)
    run(s, 0.2, [{ ...friend, petting: false }])
    assert.notEqual(s.mode, 'pet')
  }
})
