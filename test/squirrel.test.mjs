import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  LAWN,
  LEAVE,
  PET,
  ROUND,
  SCARE,
  Squirrel,
  stamp,
  STARTLE,
  TICKS,
  trunk,
  WRAP,
} from '../public/walk/play/squirrel-logic.js'
import { JOG, WALK } from '../public/walk/people/pace.js'

const trees = [
    { x: LAWN.x + 13, z: LAWN.z - 8, h: 20 },
    { x: LAWN.x - 12, z: LAWN.z + 7, h: 20.7 },
  ],
  stone = (x, z, r) => Math.hypot(x - LAWN.x, z - LAWN.z) < r,
  open = (x, z) => !stone(x, z, 1.1) && trees.every(t => Math.hypot(x - t.x, z - t.z) > 0.4),
  grass = (x, z) => open(x, z) && Math.hypot(x - LAWN.x, z - LAWN.z) < 9
const START = 90_000 // a round
const make = (round = START) => {
  const s = new Squirrel({ trees, grass, open })
  s.begin(round)
  return s
}
const tick = s => {
  s.step()
  return s.tick / TICKS
}
const run = (s, secs, each) => {
  for (const end = s.tick + secs * TICKS; s.tick < end;) {
    tick(s)
    each?.()
  }
}
const treed = s => ['dash', 'up', 'cling', 'down'].includes(s.mode)

test('two browsers with the same clock have it in the same place, however fast they draw', () => {
  // Someone scares it, and later someone pets it. Both hear of it by message, at their own moment.
  const from = START * ROUND + 5
  const watch = (fps, late) => {
    const s = new Squirrel({ trees, grass, open }),
      seen = new Map(),
      told = [
        { at: from + 9, n: [SCARE, 0, LAWN.x + 3, LAWN.z, 0] },
        { at: from + 70, n: [PET, 0, LAWN.x - 4, LAWN.z + 4, 1] },
      ]
    for (let i = 0; i < 200 * fps; i++) {
      const at = from + late + i / fps
      while (told.length && told[0].at <= at) {
        const { at: when, n } = told.shift()
        n[1] = stamp(when)
        if (at - when < 1) s.told(n)
      }
      s.until(at)
      const whole = Math.round(at)
      if (Math.abs(at - whole) < 1e-6) seen.set(whole, [s.x, s.z, s.up, s.mode])
    }
    return seen
  }
  const a = watch(60, 0),
    b = watch(9, 0),
    c = watch(25, 130) // came in later, and heard nothing of what happened before
  let same = 0
  for (const [t, was] of a) {
    if (b.has(t)) assert.deepEqual(b.get(t), was, `at ${t}`)
    if (c.has(t)) {
      assert.deepEqual(c.get(t), was, `at ${t}, for someone who came later`)
      same++
    }
  }
  assert.ok(same > 50)
  assert.ok([...a.values()].some(v => v[3] === 'cling') && [...a.values()].some(v => v[3] === 'pet'))
})
test('left alone, it stays on the grass, keeps off the stone, and does a bit of everything', () => {
  const s = make(),
    seen = new Set()
  let was = { x: s.x, z: s.z }
  run(s, ROUND * 60, () => {
    seen.add(s.mode)
    assert.ok(!stone(s.x, s.z, 0.8), 'went through the stone')
    assert.ok(Math.hypot(s.x - LAWN.x, s.z - LAWN.z) < 9.5)
    assert.ok(Math.hypot(s.x - was.x, s.z - was.z) < 0.35, 'jumped to a new place')
    assert.equal(s.up, 0)
    was = { x: s.x, z: s.z }
  })
  for (const m of ['stand', 'sit', 'eat', 'hop']) assert.ok(seen.has(m), `never ${m}`)
})
test('it lets you walk right up to it, and pet it', () => {
  for (let round = START; round < START + 12; round++) {
    const s = make(round),
      me = { x: s.x + 6, z: s.z, speed: WALK, yaw: 0 }
    let tame = false
    for (let i = 0; i < 40 * TICKS && !tame; i++) {
      const dx = s.x - me.x,
        dz = s.z - me.z,
        d = Math.hypot(dx, dz)
      me.speed = d > 1 ? WALK : 0
      me.x += ((dx / d) * me.speed) / TICKS
      me.z += ((dz / d) * me.speed) / TICKS
      const does = s.minds(me)
      if (does !== null) s.told([does, s.tick % WRAP, me.x, me.z, 0])
      tick(s)
      assert.ok(!treed(s), 'ran from somebody walking')
      tame = s.tame(me)
    }
    assert.ok(tame)
    s.told([PET, s.tick % WRAP, me.x, me.z, 1])
    let petted = false
    run(s, 4, () => (petted ||= s.mode === 'pet'))
    assert.ok(petted)
    run(s, 2.5)
    assert.notEqual(s.mode, 'pet')
    assert.ok(!s.tame({ ...me, speed: 0 }), 'straight away again')
  }
})
test('it is let go when you get up', () => {
  const s = make()
  s.told([PET, s.tick % WRAP, s.x + 1, s.z, 0])
  run(s, 1.5)
  assert.equal(s.mode, 'pet')
  s.told([LEAVE, s.tick % WRAP, 0, 0, 0])
  run(s, 0.2)
  assert.notEqual(s.mode, 'pet')
})
test('a runner sends it up a tree, clear of the ground, and it comes back when it is quiet', () => {
  for (let round = START; round < START + 12; round++) {
    const s = make(round),
      from = { x: s.x + STARTLE.near - 1, z: s.z, speed: JOG }
    assert.equal(s.minds(from), SCARE)
    s.told([SCARE, s.tick % WRAP, from.x, from.z, 0])
    run(s, 0.1)
    assert.equal(s.mode, 'dash')
    run(s, 6)
    assert.equal(s.mode, 'cling')
    assert.ok(s.up > 2)
    assert.ok(Math.abs(Math.hypot(s.x - s.tree.x, s.z - s.tree.z) - trunk(s.tree.h, s.up)) < 0.01, 'on the bark')
    run(s, 45)
    assert.equal(s.up, 0)
    assert.ok(Math.hypot(s.x - LAWN.x, s.z - LAWN.z) < 9.5, 'never came back')
  }
})
test('someone running past far away does not bother it, and one runner sends few messages', () => {
  const s = make()
  assert.equal(s.minds({ x: s.x + 20, z: s.z, speed: JOG }), null)
  let sent = 0
  run(s, 20, () => {
    const me = { x: LAWN.x, z: LAWN.z, speed: JOG },
      does = s.minds(me)
    if (does === null) return
    sent++
    s.told([does, s.tick % WRAP, me.x, me.z, 0])
  })
  assert.ok(sent > 0 && sent <= 8, `${sent} messages in 20 seconds`)
})
test('a message from nowhere does nothing to it', () => {
  const s = make()
  for (const n of [
    [],
    [9, 0, 0, 0, 0],
    [PET, NaN, 0, 0, 0],
    [PET, s.tick % WRAP, 900, 900, 0],
    [SCARE, (s.tick + 2000) % WRAP, s.x, s.z, 0],
  ])
    s.told(n)
  run(s, 1)
  assert.ok(!treed(s) && s.mode !== 'come')
})
